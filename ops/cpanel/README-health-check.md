# cPanel availability check (installed 10 December 2026)

A second availability check that runs on the cPanel server itself and needs nothing from GitHub. It adds to the GitHub watchdog (`production-watchdog.yml`); it doesn't replace it. If the whole server is down, this check can't run, so the GitHub watchdog stays the outside view.

| Requirement | How it is met |
|---|---|
| Never wakes Neon | Opens only `ajira.daraja.co.tz/api/health/release` (reads the release file) and `daraja.co.tz/` |
| No GitHub token, no cost | Plain `curl` and the server's own `sendmail` |
| No overlapping checks | `flock` on `~/.daraja-monitor/.lock`; 20-second request timeouts |
| Bounded logs | `health.log` and `cron.log` keep the last 200 lines |
| No duplicate failure alerts | One email when 2 checks in a row fail; nothing more while it stays down |
| Reports recovery | One email when every check answers again |
| MZH and its cron lines untouched | Adds one new cron line; files only in `/home/darajaco/.daraja-monitor` |

## Install (done 10 December 2026; repeat only to reinstall)

1. Back up the crontab first (AGENTS.md rule):
   `crontab -l > /home/darajaco/.daraja-deploy/crontab.manual-backup-$(date -u +%Y%m%dT%H%M%SZ)`
2. Copy `ops/cpanel/health-check.sh` to `/home/darajaco/.daraja-monitor/health-check.sh`, then `chmod 0700` it (folder mode 0700).
3. Create `/home/darajaco/.daraja-monitor/health.conf` (mode 0600) with one line: `ALERT_TO=<owner email>`. Installed with the address already used as the cPanel cron email (owner's choice). Optional `ALERT_FROM=` sets the sender; the default `noreply@daraja.co.tz` passes Gmail's SPF check. Mail sent from the server host name (`c8.my-control-panel.com`, the cron default) is rejected by Gmail, so cron `MAILTO` emails do not arrive either.
4. In cPanel > Cron Jobs, add this **one** line (never write a whole crontab):

   ```cron
   */10 * * * * /bin/bash /home/darajaco/.daraja-monitor/health-check.sh >> /home/darajaco/.daraja-monitor/cron.log 2>&1
   ```

   All output goes to the log, so cron itself sends no emails.
5. Run `crontab -l` and confirm that the two MZH lines are unchanged and the new line is present.

To remove it, delete that one line in cPanel > Cron Jobs.
