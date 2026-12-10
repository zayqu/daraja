// Decides whether the production watchdog should start one catch-up scraper
// run (Board, 10 Dec 2026). GitHub delays or drops scheduled runs; the
// watchdog checks every 30 minutes without touching the database.
//
// Normal collection times are Tanzania times in the repository variable
// SCRAPER_RUN_TIMES (default 06:30,12:30,19:30 = the cron in
// job-source-scrapers.yml). At most 3 times a day are accepted; anything else
// falls back to the default. A slot is caught up once: when no scraper run
// (of any kind) started since the slot, 45 minutes after it. A slot that is
// already followed by the next one is never caught up, so missed runs never
// pile up.
//
//   node scripts/scraper-catch-up.js "<last run createdAt ISO or empty>"
//   prints "start <slot ISO>" or "wait <reason>".

const DEFAULT_TIMES = "06:30,12:30,19:30";
const MAX_RUNS_PER_DAY = 3;
const TANZANIA_OFFSET_MS = 3 * 60 * 60 * 1000;
const GRACE_MS = 45 * 60 * 1000;
const EARLY_MS = 10 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function parseRunTimes(value) {
  const text = String(value || "").trim();
  if (!/^([01]\d|2[0-3]):[0-5]\d(,([01]\d|2[0-3]):[0-5]\d)*$/.test(text)) {
    return { times: parseRunTimes(DEFAULT_TIMES).times, fallback: Boolean(text) };
  }
  const times = [...new Set(text.split(","))].sort();
  if (times.length > MAX_RUNS_PER_DAY) {
    return { times: parseRunTimes(DEFAULT_TIMES).times, fallback: true };
  }
  return { times, fallback: false };
}

// Collection slots (UTC milliseconds) for the Tanzania day of `now`, the day
// before and the day after.
function slotsAround(times, now) {
  const local = new Date(now + TANZANIA_OFFSET_MS);
  const midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - TANZANIA_OFFSET_MS;
  const slots = [];
  for (const dayOffset of [-1, 0, 1]) {
    for (const time of times) {
      const [hours, minutes] = time.split(":").map(Number);
      slots.push(midnight + dayOffset * DAY_MS + (hours * 60 + minutes) * 60 * 1000);
    }
  }
  return slots.sort((a, b) => a - b);
}

function catchUpDecision({ times, now = Date.now(), lastRunAt = null }) {
  const slots = slotsAround(times, now);
  const due = slots.filter((slot) => slot <= now).pop();
  if (due === undefined) return { start: false, reason: "no collection time has passed" };
  if (now - due < GRACE_MS) return { start: false, reason: "the scheduled run may still start", slot: due };
  const last = lastRunAt ? Date.parse(lastRunAt) : NaN;
  if (Number.isFinite(last) && last >= due - EARLY_MS) {
    return { start: false, reason: "a run already started for this collection time", slot: due };
  }
  return { start: true, reason: "no run started for this collection time", slot: due };
}

if (require.main === module) {
  const { times, fallback } = parseRunTimes(process.env.SCRAPER_RUN_TIMES || DEFAULT_TIMES);
  if (fallback) console.log(`::warning::SCRAPER_RUN_TIMES is invalid or above ${MAX_RUNS_PER_DAY} a day; using ${DEFAULT_TIMES}.`);
  const decision = catchUpDecision({ times, lastRunAt: process.argv[2] || null });
  const slot = decision.slot ? new Date(decision.slot).toISOString() : "";
  console.log(decision.start ? `start ${slot}` : `wait ${decision.reason}${slot ? ` (${slot})` : ""}`);
}

module.exports = { DEFAULT_TIMES, MAX_RUNS_PER_DAY, parseRunTimes, slotsAround, catchUpDecision };
