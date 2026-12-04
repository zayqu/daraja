// Durable, bounded collection queue (Batch B, 3 December 2026).
//
// When the database cannot be reached (Neon suspended, out of free compute,
// network trouble), a scraper run keeps the vacancies it collected in small
// JSON files instead of losing them. The next run that reaches the database
// replays them, oldest first, through the normal saveJobs path, so every job
// still goes through the same publication policy: nothing is published that
// would not have been published from a live run.
//
// Bounds: at most MAX_BATCHES files and MAX_BYTES on disk; batches older than
// MAX_AGE_DAYS are dropped (vacancies that old are stale); per source only the
// newest batch for the same day is kept. In GitHub Actions the folder is
// carried between runs with actions/cache (see job-source-scrapers.yml).
const fs = require("node:fs");
const path = require("node:path");

const DEFAULT_DIR = process.env.SCRAPER_QUEUE_DIR || path.join(process.cwd(), ".scraper-queue");
const MAX_BATCHES = 60;
const MAX_BYTES = 15 * 1024 * 1024;
const MAX_AGE_DAYS = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

const UNAVAILABLE = /\b(?:P1001|P1002|P1008|P1017|P2024)\b|ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|compute time quota|endpoint (?:is )?disabled|Connection terminated|Can't reach database|too many connections|terminating connection/i;

function isDatabaseUnavailable(error) {
  if (!error) return false;
  const text = [error.code, error.message, error.meta?.driverAdapterError?.cause?.message, error.cause?.message]
    .filter(Boolean)
    .join(" ");
  return UNAVAILABLE.test(text);
}

// A cheap probe with a short timeout, so an unreachable database is known
// before any source is scraped.
async function probeDatabase(prisma, timeoutMs = 15000) {
  if (!prisma) return { ok: false, reason: "no client" };
  let timer;
  try {
    await Promise.race([
      prisma.$queryRawUnsafe("SELECT 1"),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Object.assign(new Error("Database probe timed out"), { code: "ETIMEDOUT" })), timeoutMs);
      }),
    ]);
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: String(error?.message || error).slice(0, 200), unavailable: isDatabaseUnavailable(error) };
  } finally {
    clearTimeout(timer);
  }
}

function serialize(jobs) {
  return jobs.map((job) => ({
    ...job,
    deadline: job.deadline instanceof Date ? job.deadline.toISOString() : job.deadline ?? null,
  }));
}

function revive(jobs) {
  return jobs.map((job) => ({ ...job, deadline: job.deadline ? new Date(job.deadline) : null }));
}

function listBatches(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => /^batch-\d+-[a-z0-9-]+\.json$/.test(name))
    .map((name) => {
      const file = path.join(dir, name);
      return { name, file, size: fs.statSync(file).size, at: Number(name.split("-")[1]) };
    })
    .sort((a, b) => a.at - b.at || a.name.localeCompare(b.name));
}

function safeSourceId(source) {
  return String(source || "unknown").toLowerCase().replace(/[^a-z0-9-]+/g, "-").slice(0, 60);
}

function writeAtomic(file, body) {
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.tmp`);
  fs.writeFileSync(tmp, body);
  fs.renameSync(tmp, file);
}

// Before any whole batch is dropped, remove what is no longer worth keeping:
// vacancies past their deadline and older copies of the same vacancy
// (same source + sourceId, newest wins). Returns counts per source.
function compact(dir, now = Date.now()) {
  const removed = { expired: 0, duplicates: 0, bySource: {} };
  const seen = new Set();
  const note = (source, kind) => {
    removed[kind] += 1;
    removed.bySource[source] = (removed.bySource[source] || 0) + 1;
  };
  for (const batch of listBatches(dir).reverse()) {
    let payload;
    try {
      payload = JSON.parse(fs.readFileSync(batch.file, "utf8"));
    } catch {
      continue; // drainQueue removes unreadable batches
    }
    const kept = [];
    for (const job of payload.jobs || []) {
      const key = `${payload.source}:${job.sourceId || job.sourceUrl || job.title}`;
      if (job.deadline && new Date(job.deadline).getTime() < now) {
        note(payload.source, "expired");
      } else if (seen.has(key)) {
        note(payload.source, "duplicates");
      } else {
        seen.add(key);
        kept.push(job);
      }
    }
    if (kept.length === (payload.jobs || []).length) continue;
    if (!kept.length) fs.rmSync(batch.file, { force: true });
    else writeAtomic(batch.file, JSON.stringify({ ...payload, jobs: kept }));
  }
  return removed;
}

// Compact first, then drop what is too old, then the oldest batches until
// within bounds. Every drop is returned so the run reports it.
function prune(dir, now = Date.now()) {
  const dropped = [];
  // A run killed mid-write leaves only a hidden .tmp file: never replayed, cleaned here.
  if (fs.existsSync(dir)) {
    for (const name of fs.readdirSync(dir)) {
      if (name.endsWith(".tmp")) fs.rmSync(path.join(dir, name), { force: true });
    }
  }
  let batches = listBatches(dir);
  for (const batch of batches) {
    if (now - batch.at > MAX_AGE_DAYS * DAY_MS) {
      fs.rmSync(batch.file, { force: true });
      dropped.push(batch.name);
    }
  }
  batches = listBatches(dir);
  if (batches.length > MAX_BATCHES || batches.reduce((sum, batch) => sum + batch.size, 0) > MAX_BYTES) {
    compact(dir, now);
    batches = listBatches(dir);
  }
  let total = batches.reduce((sum, batch) => sum + batch.size, 0);
  while (batches.length && (batches.length > MAX_BATCHES || total > MAX_BYTES)) {
    const oldest = batches.shift();
    fs.rmSync(oldest.file, { force: true });
    total -= oldest.size;
    dropped.push(oldest.name);
  }
  return dropped;
}

function enqueueBatch(source, jobs, { dir = DEFAULT_DIR, now = Date.now(), reason = "" } = {}) {
  if (!Array.isArray(jobs) || !jobs.length) return null;
  fs.mkdirSync(dir, { recursive: true });
  const id = safeSourceId(source);
  // Same source, same day: the newer snapshot replaces the older one.
  const day = Math.floor(now / DAY_MS);
  for (const batch of listBatches(dir)) {
    if (batch.name.endsWith(`-${id}.json`) && Math.floor(batch.at / DAY_MS) === day) {
      fs.rmSync(batch.file, { force: true });
    }
  }
  const name = `batch-${now}-${id}.json`;
  const body = JSON.stringify({ version: 1, source, collectedAt: new Date(now).toISOString(), reason: String(reason).slice(0, 200), jobs: serialize(jobs) });
  const tmp = path.join(dir, `.${name}.tmp`);
  fs.writeFileSync(tmp, body);
  fs.renameSync(tmp, path.join(dir, name)); // atomic: a half-written batch is never replayed
  const compacted = compact(dir, now);
  const dropped = prune(dir, now);
  return { name, jobs: jobs.length, dropped, compacted };
}

// Replays queued batches oldest first. A batch is removed only after it was
// saved; if the database drops again, the rest stay queued for the next run.
async function drainQueue(prisma, saveJobs, { dir = DEFAULT_DIR, now = Date.now(), log = console } = {}) {
  const result = { replayed: [], failed: null, dropped: prune(dir, now) };
  for (const batch of listBatches(dir)) {
    let payload;
    try {
      payload = JSON.parse(fs.readFileSync(batch.file, "utf8"));
    } catch {
      fs.rmSync(batch.file, { force: true });
      result.dropped.push(batch.name);
      continue;
    }
    try {
      const summary = await saveJobs(prisma, revive(payload.jobs || []), payload.source, { replay: true });
      fs.rmSync(batch.file, { force: true });
      result.replayed.push({ batch: batch.name, source: payload.source, collectedAt: payload.collectedAt, ...summary });
    } catch (error) {
      result.failed = { batch: batch.name, error: String(error?.message || error).slice(0, 200) };
      log.error?.(`Queue replay stopped at ${batch.name}:`, error?.message || error);
      break;
    }
  }
  return result;
}

function queueStatus(dir = DEFAULT_DIR) {
  const batches = listBatches(dir);
  return { batches: batches.length, bytes: batches.reduce((sum, batch) => sum + batch.size, 0), oldest: batches[0]?.name || null };
}

module.exports = {
  DEFAULT_DIR,
  MAX_AGE_DAYS,
  MAX_BATCHES,
  MAX_BYTES,
  drainQueue,
  enqueueBatch,
  isDatabaseUnavailable,
  probeDatabase,
  compact,
  prune,
  queueStatus,
};
