#!/usr/bin/env bash
# GUIDE-01o, tester X's address after the burst (30 Nov): the guide list every 5 s for a minute, so the file shows this
# address was still refused while tester Y, on another network, loaded the guides. Run it right after the burst of
# guide-01o-parallel.sh. Usage: guide-01o-x-probe.sh <output-file>
U=${GUIDE_URL:-https://stag-omnicourses.lamter.cc/api/guides}
for i in $(seq 12); do
  echo "$(date -u +%H:%M:%S) $(curl -s -o /dev/null -w '%{http_code}' "$U")"
  sleep 5
done | tee "$1"
