#!/bin/bash
# Daraja Ajira availability check that runs from the cPanel cron (P4,
# approved by the Board 10 Dec 2026; install steps in
# ops/cpanel/README-health-check.md).
#
# - Opens only pages that never query Neon: the Ajira release file endpoint and
#   daraja.co.tz (a separate Laravel site on its own MySQL database). It does
#   not prove the database is healthy; the GitHub watchdog checks that.
# - Needs no GitHub token and costs nothing.
# - Emails once when the site goes down (after 2 failed checks in a row) and
#   once when it recovers; nothing while the state stays the same.
# - Writes only inside /home/darajaco/.daraja-monitor. Never touches crontab.
set -u

DIR=/home/darajaco/.daraja-monitor
STATE="$DIR/state"
LOG="$DIR/health.log"
CONF="$DIR/health.conf"
URLS=(
  "https://ajira.daraja.co.tz/api/health/release"
  "https://daraja.co.tz/"
)
FAILS_BEFORE_ALERT=2

umask 077
mkdir -p "$DIR"
# Never two checks at once (a slow check must not overlap the next one).
exec 9>"$DIR/.lock"
flock -n 9 || exit 0
# health.conf lines (read, never executed): ALERT_TO=owner@example.com and
# optionally ALERT_FROM=sender@daraja.co.tz. The sender must be on a domain
# whose SPF covers this server: Gmail rejects mail from the server host name
# (10 Dec 2026: "SPF authentication didn't pass" for c8.my-control-panel.com).
alert_to="$(sed -n 's/^ALERT_TO=\([^[:space:]]*@[^[:space:]]*\)$/\1/p' "$CONF" 2>/dev/null | head -n 1)"
alert_from="$(sed -n 's/^ALERT_FROM=\([^[:space:]]*@[^[:space:]]*\)$/\1/p' "$CONF" 2>/dev/null | head -n 1)"
alert_from="${alert_from:-noreply@daraja.co.tz}"

failed=""
for url in "${URLS[@]}"; do
  code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 --retry 1 --retry-delay 5 "$url" 2>/dev/null)"
  if [[ "$code" != "200" ]]; then failed="$failed $url (HTTP ${code:-none})"; fi
done

status=ok; fails=0
if [[ -f "$STATE" ]]; then read -r status fails < "$STATE" || true; fi
[[ "$fails" =~ ^[0-9]+$ ]] || fails=0
now="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

notify() {
  local subject="$1" body="$2"
  echo "$now $subject:$body" >> "$LOG"
  if [[ -n "$alert_to" && -x /usr/sbin/sendmail ]]; then
    printf 'From: Daraja Monitor <%s>\nTo: %s\nSubject: %s\n\n%s\n\nChecked from the cPanel server at %s.\n' \
      "$alert_from" "$alert_to" "$subject" "$body" "$now" | /usr/sbin/sendmail -f "$alert_from" -t
  fi
}

if [[ -n "$failed" ]]; then
  fails=$((fails + 1))
  if [[ "$status" == "ok" && "$fails" -ge "$FAILS_BEFORE_ALERT" ]]; then
    status=down
    notify "Daraja Ajira is DOWN" " not responding:$failed"
  fi
else
  if [[ "$status" == "down" ]]; then
    notify "Daraja Ajira has RECOVERED" " all checks answer again after $fails failed checks."
  fi
  status=ok; fails=0
fi

printf '%s %s\n' "$status" "$fails" > "$STATE"
# Keep the logs small: last 200 lines each.
for file in "$LOG" "$DIR/cron.log"; do
  if [[ -f "$file" ]] && [[ "$(wc -l < "$file")" -gt 200 ]]; then
    tail -n 200 "$file" > "$file.tmp" && mv "$file.tmp" "$file"
  fi
done
exit 0
