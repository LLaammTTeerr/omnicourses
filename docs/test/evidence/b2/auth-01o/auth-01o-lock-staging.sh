#!/usr/bin/env bash
set -u
: "${ACCOUNT:?usage: ACCOUNT=<new synthetic email> PASSWORD=<its password> auth-01o-lock-staging.sh <output-file>}"
: "${PASSWORD:?set PASSWORD; it is sent, never printed}"
: "${1:?give the output file}"
: "${STAGING_COMMIT:?set STAGING_COMMIT to the commit staging runs (the last Deploy run on the staging branch)}"
API=${API_URL:-https://stag-omnicourses.lamter.cc/api}
ADDRESS_LIMIT_WINDOW_S=60
LOCK_S=$((15 * 60))
UNLOCK_MARGIN_S=5
WRONG_PASSWORD='not the password'

post() {
  local step=$1 path=$2 body=$3 reply code
  reply=$(curl -s -w '\n%{http_code}' -H 'content-type: application/json' -d "$body" "$API$path")
  code=$(printf '%s' "$reply" | tail -n1)
  printf '%s %s %s %s\n' "$step" "$(date -u +%H:%M:%S.%3N)" "$code" "$(printf '%s' "$reply" | head -n1 | grep -o '"code":"[a-z_]*"' || true)"
}
credentials() { printf '{"email":"%s","password":"%s"}' "$ACCOUNT" "$1"; }

{
  echo "staging commit $STAGING_COMMIT, account $ACCOUNT, started $(date -u +%FT%TZ)"
  post sign-up /auth/sign-up "{\"email\":\"$ACCOUNT\",\"password\":\"$PASSWORD\",\"displayName\":\"AUTH-01o synthetic\",\"acceptedTerms\":true}"
  sleep "$ADDRESS_LIMIT_WINDOW_S"
  for i in $(seq 11); do
    post "wrong-$i" /auth/sign-in "$(credentials "$WRONG_PASSWORD")"
    [ "$i" -eq 10 ] && tenth_failure=$(date +%s)
  done
  sleep "$ADDRESS_LIMIT_WINDOW_S"
  post right-after-1-min /auth/sign-in "$(credentials "$PASSWORD")"
  sleep $((tenth_failure + LOCK_S + UNLOCK_MARGIN_S - $(date +%s)))
  post right-after-15-min /auth/sign-in "$(credentials "$PASSWORD")"
} | tee "$1"
