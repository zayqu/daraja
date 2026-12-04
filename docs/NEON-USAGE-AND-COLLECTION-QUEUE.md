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
