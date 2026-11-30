#!/usr/bin/env bash
# Runs inside the disposable node:22-bookworm container of the ops-01c pod.
# /src = the worktree (read-only, backend already built), /harness = this folder (read-only).
set -uo pipefail
say() { echo; echo "### $*"; }

say "2.0 install the script under test unmodified, plus stubs"
install -m 755 /src/deploy/server/omnicourse-deploy /usr/local/bin/omnicourse-deploy
cmp /src/deploy/server/omnicourse-deploy /usr/local/bin/omnicourse-deploy && echo "omnicourse-deploy identical to repo copy"
sha256sum /src/deploy/server/omnicourse-deploy /usr/local/bin/omnicourse-deploy
install -m 755 /harness/stubs/omnicourse-root /usr/local/sbin/omnicourse-root
install -m 755 /harness/stubs/sudo /usr/bin/sudo
mkdir -p /opt/omnicourse/node/bin /opt/omnicourse/stag/releases /etc/omnicourse
ln -s "$(command -v node)" /opt/omnicourse/node/bin/node
cat >/etc/omnicourse/stag.env <<'ENV'
NODE_ENV=production
PORT=3102
LISTEN_HOST=127.0.0.1
TRUST_PROXY=loopback
CORS_ORIGIN=https://staging.example.invalid
DATABASE_URL=postgres://omnicourse_stag:synthetic-local-only@127.0.0.1:5432/omnicourse_stag
API_DOCS=true
ENV

say "2.1 synthetic git source: a staging branch with two commits, bare clone at /opt/omnicourse/repo.git"
export GIT_AUTHOR_NAME=harness GIT_AUTHOR_EMAIL=harness@example.invalid GIT_COMMITTER_NAME=harness GIT_COMMITTER_EMAIL=harness@example.invalid
git init -q -b staging /work/origin
echo "previous release" >/work/origin/RELEASE && git -C /work/origin add RELEASE && git -C /work/origin commit -qm "previous healthy release"
PREV=$(git -C /work/origin rev-parse HEAD)
echo "new release" >/work/origin/RELEASE && git -C /work/origin commit -qam "new release with failing health"
NEW=$(git -C /work/origin rev-parse HEAD)
git clone -q --bare /work/origin /opt/omnicourse/repo.git
echo "PREV=$PREV"; echo "NEW=$NEW"

say "2.2 pre-built releases (the script's own .built reuse path): same built backend; NEW gets a health defect"
make_release() {
  local rel=/opt/omnicourse/stag/releases/$1
  mkdir -p "$rel/src"
  cp /src/package.json "$rel/"
  cp -a /src/src/backend "$rel/src/backend"
  ln -s /src/node_modules "$rel/node_modules"
  touch "$rel/.built"
}
make_release "$PREV"; make_release "$NEW"
HC=/opt/omnicourse/stag/releases/$NEW/src/backend/dist/health/health.controller.js
sed -i "s/'SELECT 1'/'SELECT 1 FROM no_such_table'/" "$HC"
grep -n "SELECT 1" "$HC"

say "2.3 control run: deploy PREV with the real script (expect live, exit 0)"
/usr/local/bin/omnicourse-deploy stag "$PREV"; echo "exit=$?"
echo "current -> $(readlink -f /opt/omnicourse/stag/current)"
curl -i -sS --max-time 10 http://127.0.0.1:3102/api/health; echo

say "2.4 failing run: deploy NEW (trace in /work/trace.txt)"
before=$(readlink -f /opt/omnicourse/stag/current); echo "before: current -> $before"
start=$(date +%s)
bash -x /usr/local/bin/omnicourse-deploy stag "$NEW" 2>/work/trace.txt; rc=$?
echo "exit=$rc after $(( $(date +%s) - start ))s"
after=$(readlink -f /opt/omnicourse/stag/current); echo "after:  current -> $after"
[[ "$after" == "$before" ]] && echo "current is back on PREV"
ls -l /opt/omnicourse/stag/ | grep -E 'current'

say "2.5 trace lines of step 4 (switch, restart, rollback)"
grep -nE '^\+ (ln -sfn|mv -T|sudo -n|log |exit |basename)' /work/trace.txt
grep -c "curl -fsS http://127.0.0.1:3102/api/health" /work/trace.txt | sed 's/^/health probes made: /'

say "2.6 restart stub log"
cat /var/log/omnicourse-root-stub.log

say "2.6b what the NEW release answered during the probe loop (curl stderr in the trace)"
grep -oE "curl: \([0-9]+\).*" /work/trace.txt | sort | uniq -c

say "2.7 previous release answers after rollback (script exits right after restart, so wait for boot)"
for i in $(seq 60); do curl -s -o /dev/null --max-time 2 http://127.0.0.1:3102/api/health && break; sleep 0.5; done
echo "first answer after ~$(( i / 2 ))s"
curl -i -sS --max-time 10 http://127.0.0.1:3102/api/health; echo
echo "current -> $(readlink -f /opt/omnicourse/stag/current)"
kill "$(cat /run/omnicourse-stag.pid)" 2>/dev/null || true
exit 0
