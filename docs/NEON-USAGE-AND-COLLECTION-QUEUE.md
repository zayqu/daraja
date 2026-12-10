# Neon usage and collection continuity (Batch B, 3 December 2026)

## What is using the free compute

Measured in the Neon console (project "daraja", branch production, 0.25 CU compute, free plan): **8.57 CU-hours from 1 December to 3 December midday**, about 3.5 CU-hours a day, roughly 105 a month. The free plan allows 100 CU-hours per project per month (Neon free-plan limits page), so at this rate the database runs out in the last days of each month, as it did on 27 November.

At 0.25 CU, 3.5 CU-hours is about 14 hours a day with the database awake. Neon sleeps after 5 idle minutes, so anything that queries more often than every 5 minutes keeps it awake. Sources of wake-ups found in the code:

| Cause | Before | Change in this batch |
|---|---|---|
| Public job list and job pages re-read the database after 30 seconds of cache | Every visitor or crawler after 30 s could wake it | Cache is 5 minutes (`PUBLIC_JOBS_CACHE_SECONDS = 300`). Admin publish/edit still refreshes at once. |
| Job view counter: 2 queries per human page view | Each view woke it | Views are counted in memory and written in one batch at most every 15 minutes |
| Root layout reloaded site settings every 30 seconds on every page | Almost every page view queried the database | Every 10 minutes; admin changes still apply at once |
| Production watchdog opens the home page at :07 and :37 every hour | Up to 48 wake-ups a day (~1 CU-hour/day) | App checks stay every 30 min on `/api/health/release` (reads a file); database-backed pages checked hourly |
| Scrapers, 7 runs a day | ~7 wake-ups of 10-15 min | Unchanged |

Expected effect (to be measured after deployment, not assumed): fewer wake-ups from visitors and crawlers. Re-measure in Neon "Usage" after 7 days; the target is under 2.5 CU-hours a day (about 75 a month) to keep a safety margin.

Backup note: the free plan keeps 6 hours of history (point-in-time restore). For a release with a migration, take a Neon branch (snapshot) right before merging; it is free within the branch limit.

## Collection continuity (implemented)

`scraper/lib/collection-queue.js`, wired into `scraper/run.js` and `.github/workflows/job-source-scrapers.yml`:

- Each run first checks the database with `SELECT 1` (15 s timeout).
- Database down at the start, or lost mid-run (P1001, quota exceeded, timeouts): each source's vacancies are written to a small JSON batch instead of failing. No lifecycle changes, no alert emails while offline.
- Next run that reaches the database replays the batches oldest first through the normal `saveJobs` path, before scraping, so every vacancy gets the same review/publication rules as a live run (held jobs stay in review). A replayed snapshot never archives jobs missing from it. A batch is deleted only after it is saved.
- Bounds: one batch per source per day (newest wins), at most 60 batches / 15 MB, batches older than 5 days dropped.
- Between GitHub Actions runs the folder is kept with `actions/cache` (restore latest, save each run). If vacancies wait more than 24 hours, the run fails so GitHub emails the owner.

## Database options (no change made; for decision later)

| Option | Cost | Effort and risk |
|---|---|---|
| Stay on Neon free with the changes above | Free | None. Re-measure after a week. |
| Neon paid plan | Paid, usage-based | No migration. Needs owner approval for spending. |
| cPanel MySQL (already paid hosting) | No new cost | Prisma provider change PostgreSQL to MySQL, data copy, test every query; a production migration. Shares server resources with MZH. |
| Another free Postgres host | Free tiers have their own sleep/size limits | Data migration and new credentials; same class of risk as Neon free. |

Recommendation: keep Neon free with these changes and the watchdog change; revisit only if usage stays above 2.5 CU-hours a day.

## Update, 10 December 2026 (Board P1: Neon continuity)

**Measured.** Neon project API (read in the console session, which does not wake the database): 32.62 CU-hours from 1 December to 10 December 11:50 UTC. That is 3.44 CU-hours a day, with the database awake about 13.6 hours a day. The month is on course for **about 106 CU-hours**, above the 100 allowance; at this rate the database would be suspended around 29 December. Batch B (3 December) did not change the daily rate much, so the largest remaining sources had to be found.

**Wake-up sources, largest first (from the code and the run history).**

| Source | How it wakes the database | Size | Change |
|---|---|---|---|
| Site-wide visitor tracker (`TrafficTracker`) and footer numbers (`TrafficNumbers`) | Every human page view wrote the visitor counter, and the footer read it, with no cache. Public pages themselves come from 5-minute caches, so this was often the only query keeping the database awake. | Largest: every visitor, all day | Buffered like job views: visits counted in memory and written together with the counter read in one database visit at most every 15 minutes per server process. A restart can lose up to one window of visits. |
| Watchdog database pages | Home page and career guides every hour, 24 times a day; at night each is a separate wake-up of at least 5 minutes | Up to about 2 hours awake a day (0.5 CU-hours) | Every 3 hours, on the :37 run of hours 00, 03 ... 21 UTC, 20 minutes after the scraper's scheduled start so it usually finds the database awake. App availability (`/api/health/release`, daraja.co.tz, ads.txt) stays every 30 minutes and never touches the database. |
| Scraper | 7 scheduled runs of 4-5 minutes, plus one per merge to master | About 10 minutes awake per run, about 1.2 hours a day | Unchanged (see below) |
| Settings, sessions, public pages | Settings reload every 10 minutes; logged-in sessions are checked in the database; job lists, job pages and home statistics cached 5 minutes | Follows real traffic | Unchanged: these serve real users and already use the existing caches |

**Scraper runs (Board decision, 10 December 2026).** Normal collection is now 3 runs a day at 06:30, 12:30 and 19:30 Tanzania time (`job-source-scrapers.yml`, cron `30 3,9,16 * * *`). These are initial defaults, not fixed business rules. The measured saving from fewer runs is small (each run keeps the database awake about 10 minutes), so the reduction alone does not solve the allowance problem; it is measured together with the other changes.

- Run titles show why a run happened: `schedule`, `push`, `manual` or `catch-up`.
- One run at a time: a run that starts while another is running waits (`cancel-in-progress: false`); at most one waits.
- The watchdog's catch-up (`scripts/scraper-catch-up.js`, no database access) starts **one** run for a collection time when no scraper run started within 45 minutes of it. A missed time is not caught up after the next time has passed, so missed runs never pile up. The times come from the repository variable `SCRAPER_RUN_TIMES` (default `06:30,12:30,19:30`, at most 3 a day; anything else falls back to the default). Keep it on the same times as the cron.
- Manual runs (Run workflow) and the database-outage queue are unchanged.

**Alerts (80 / 90 CU-hours).** `.github/workflows/neon-usage.yml` runs daily at 04:23 UTC (07:23 Tanzania). It reads `compute_time_seconds` from the Neon project API (works on the free plan; the consumption-history API does not) and fails, so GitHub emails the owner, when use reaches 80 (ALERT), 90 (URGENT) or is on course to pass 100. It does not connect to the database. To switch it on, the owner creates a Neon API key (Neon console > Account settings > API keys; free) and adds it as the repository secret `NEON_API_KEY`, and adds the repository variable `NEON_PROJECT_ID` = the project id shown in the Neon console. Until then the workflow only prints that it is skipped.

**Emergency fallback (needs separate approval; nothing bought).** If the urgent alert fires, or the database is suspended (error 53000, "exceeded the compute time quota"):

1. The scraper keeps collecting into its offline queue (above) and replays when the database is back; the public site shows errors for database pages until then.
2. Cheapest immediate restore: upgrade the Neon organisation to the Launch plan in the Neon console (Billing). No migration, no new connection string. Compute is billed per use at $0.106 per CU-hour; at this month's rate (about 105 CU-hours) the compute is about $11 for a full month, plus storage. Check the current Launch price and any minimum on Neon's pricing page before approving. Downgrade to Free again at the start of the next month if usage is back under target.
3. After the month, compare the daily rate with the 2.6 CU-hours a day target (80 a month).

Target: about 80 CU-hours a month, i.e. under 2.6 CU-hours or about 10.3 hours awake a day.
