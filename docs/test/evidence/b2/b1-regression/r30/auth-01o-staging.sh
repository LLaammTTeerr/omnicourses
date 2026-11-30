#!/usr/bin/env bash
# AUTH-01o on staging, tester X's half of DEP-01e (30 Nov): 11 wrong-password sign-ins one at a time for $ACCOUNT;
# request 11 should answer 429 (too_many_requests, or too_many_sign_in_attempts from the per-email-and-address limit).
# Then this address tries again every 5 s for a minute, so the file shows it was still refused while tester Y, on
# another network with his own account, signed in. Usage: ACCOUNT=<email> auth-01o-staging.sh <output-file>
set -u
: "${ACCOUNT:?set ACCOUNT to a staging test account}"
S=${SIGN_IN_URL:-https://stag-omnicourses.lamter.cc/api/auth/sign-in}
attempt() {
  local body code
  body=$(curl -s -w '\n%{http_code}' -H 'content-type: application/json' -d "{\"email\":\"$ACCOUNT\",\"password\":\"not the password\"}" "$S")
  code=$(printf '%s' "$body" | tail -n1)
  printf '%s %s %s %s\n' "$1" "$(date -u +%H:%M:%S.%3N)" "$code" "$(printf '%s' "$body" | head -n1 | grep -o '"code":"[a-z_]*"' || true)"
}
{
  for i in $(seq 11); do attempt "$i"; done
  for i in $(seq 12); do sleep 5; attempt "probe-$i"; done
} | tee "$1"
