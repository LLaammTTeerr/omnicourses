#!/usr/bin/env bash
# TC-B2-OPS-01c, disposable local harness. Usage: a-ops-01c.sh <worktree with built backend>
# Writes everything to a-ops-01c-output.txt beside this script.
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
W="${1:?worktree path}"
TAG="ops01c-$(date +%s)-$$"
P1_DB="$TAG-p1-pg"; POD="$TAG-pod"; P2_DB="$TAG-p2-pg"; P2_H="$TAG-p2-harness"
free_port() { local p; while :; do p=$(( 40000 + RANDOM % 20000 )); ss -ltn | grep -q ":$p " || { echo $p; return; }; done; }
PG_PORT=$(free_port); API_PORT=$(free_port)
API_PID=""
VOLS_BEFORE="$(podman volume ls -q | sort)"
cleanup() {
  [[ -n "$API_PID" ]] && kill "$API_PID" 2>/dev/null
  podman rm -f -v "$P1_DB" "$P2_H" "$P2_DB" >/dev/null 2>&1
  podman pod rm -f "$POD" >/dev/null 2>&1
  rm -rf "$TMPD"
}
TMPD="$(mktemp -d "$HERE/tmp.XXXX")"
trap cleanup EXIT
exec > >(tee "$HERE/a-ops-01c-output.txt") 2>&1
say() { echo; echo "### $*"; }
echo "TC-B2-OPS-01c local harness, $(date -u +%FT%TZ), commit $(git -C "$W" rev-parse HEAD)"

say "1.0 throwaway PostgreSQL 18.6 on 127.0.0.1:<free port>, API on another free port"
podman run -d --name "$P1_DB" -p "127.0.0.1:$PG_PORT:5432" -e POSTGRES_USER=omnicourse -e POSTGRES_PASSWORD=synthetic-local-only -e POSTGRES_DB=omnicourse docker.io/library/postgres:18.6 >/dev/null
for _ in $(seq 60); do podman exec "$P1_DB" pg_isready -U omnicourse -q 2>/dev/null && break; sleep 1; done
podman exec "$P1_DB" postgres --version
export DATABASE_URL="postgres://omnicourse:synthetic-local-only@127.0.0.1:$PG_PORT/omnicourse" NODE_ENV=production PORT=$API_PORT LISTEN_HOST=127.0.0.1
(cd "$W/src/backend" && node dist/database/migrate.js | tail -n 1)
(cd "$W/src/backend" && exec node dist/main.js >"$TMPD/api.log" 2>&1) & API_PID=$!
for _ in $(seq 60); do curl -s -o /dev/null "http://127.0.0.1:$API_PORT/api/health" && break; sleep 0.5; done

say "1.1 database up: curl -i /api/health"
curl -i -sS --max-time 10 "http://127.0.0.1:$API_PORT/api/health"; echo
curl -fsS --max-time 10 -o /dev/null "http://127.0.0.1:$API_PORT/api/health"; echo "curl -fsS exit=$?"

say "1.2 stop the database container"
podman stop -t 2 "$P1_DB" >/dev/null && echo "stopped"
sleep 1
kill -0 "$API_PID" && echo "API process still alive (pid check)"
curl -i -sS --max-time 15 "http://127.0.0.1:$API_PORT/api/health" | tee "$TMPD/down.txt"; echo
curl -fsS --max-time 15 -o /dev/null "http://127.0.0.1:$API_PORT/api/health"; echo "curl -fsS exit=$?"
if grep -qiE 'postgres|18\.[0-9]' "$TMPD/down.txt"; then echo "version string FOUND in 503 response"; else echo "no PostgreSQL name or version in the 503 response"; fi
kill "$API_PID"; wait "$API_PID" 2>/dev/null; API_PID=""

say "2 deploy rollback rehearsal in a disposable pod (PostgreSQL 18.6 + node:22-bookworm, no published ports)"
podman pod create --name "$POD" >/dev/null
podman run -d --pod "$POD" --name "$P2_DB" -e POSTGRES_USER=omnicourse_stag -e POSTGRES_PASSWORD=synthetic-local-only -e POSTGRES_DB=omnicourse_stag docker.io/library/postgres:18.6 >/dev/null
for _ in $(seq 60); do podman exec "$P2_DB" pg_isready -U omnicourse_stag -q 2>/dev/null && break; sleep 1; done
podman run --rm --pod "$POD" --name "$P2_H" -v "$W:/src:ro" -v "$HERE:/harness:ro" docker.io/library/node:22-bookworm bash /harness/inside-ops-01c.sh

say "3 cleanup"
cleanup; trap - EXIT
echo "containers left: $(podman ps -a --format '{{.Names}}' | grep -c "$TAG")  pods left: $(podman pod ls --format '{{.Name}}' | grep -c "$TAG")  new volumes left: $(comm -13 <(echo "$VOLS_BEFORE") <(podman volume ls -q | sort) | grep -c .)  temp dirs left: $(ls -d "$HERE"/tmp.* 2>/dev/null | wc -l)"
echo "worktree status: $(git -C "$W" status --porcelain | wc -l) changed files"
