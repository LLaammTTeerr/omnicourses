#!/usr/bin/env bash
set -u
: "${ACCOUNT:?usage: ACCOUNT=<new synthetic email> PASSWORD=<its password> auth-01o-lock-staging.sh <output-file>}"
: "${PASSWORD:?set PASSWORD; it is sent, never printed}"
: "${1:?give the output file}"
: "${STAGING_COMMIT:?set STAGING_COMMIT to the commit staging runs (the last Deploy run on the staging branch)}"
export ACCOUNT PASSWORD
API=${API_URL:-https://stag-omnicourses.lamter.cc/api}
ADDRESS_LIMIT_WAIT_S=65
LOCK_S=$((15 * 60))
UNLOCK_MARGIN_S=5
WRONG_PASSWORD='not the password'

post() {
  local step=$1 path=$2 body=$3 reply code
  reply=$(printf '%s' "$body" | curl -s -w '\n%{http_code}' -H 'content-type: application/json' --data-binary @- "$API$path")
  code=$(printf '%s' "$reply" | tail -n1)
  printf '%s %s %s %s\n' "$step" "$(date -u +%H:%M:%S.%3N)" "$code" "$(printf '%s' "$reply" | head -n1 | grep -o '"code":"[a-z_]*"' || true)"
}
sign_up_body() { node -e 'process.stdout.write(JSON.stringify({ email: process.env.ACCOUNT, password: process.env.PASSWORD, displayName: "AUTH-01o synthetic", acceptedTerms: true }))'; }
credentials() { SIGN_IN_PASSWORD=$1 node -e 'process.stdout.write(JSON.stringify({ email: process.env.ACCOUNT, password: process.env.SIGN_IN_PASSWORD }))'; }

{
  echo "staging commit $STAGING_COMMIT, account $ACCOUNT, started $(date -u +%FT%TZ)"
  post sign-up /auth/sign-up "$(sign_up_body)"
  sleep "$ADDRESS_LIMIT_WAIT_S"
  wrong=$(credentials "$WRONG_PASSWORD")
  for i in $(seq 11); do
    post "wrong-$i" /auth/sign-in "$wrong"
    [ "$i" -eq 10 ] && tenth_failure=$(date +%s)
  done
  sleep "$ADDRESS_LIMIT_WAIT_S"
  post "right-after-${ADDRESS_LIMIT_WAIT_S}-s" /auth/sign-in "$(credentials "$PASSWORD")"
  sleep $((tenth_failure + LOCK_S + UNLOCK_MARGIN_S - $(date +%s)))
  post right-after-15-min /auth/sign-in "$(credentials "$PASSWORD")"
} | tee "$1"
