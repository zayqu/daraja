const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const queue = require("../scraper/lib/collection-queue.js");

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "daraja-queue-"));
const DAY = 24 * 60 * 60 * 1000;
const job = (n) => ({ sourceId: `s${n}`, title: `Officer ${n}`, company: "Example Ltd", deadline: new Date("2026-12-20T20:59:59Z") });

test("Database outages are recognised; ordinary errors are not", () => {
  assert.equal(queue.isDatabaseUnavailable({ code: "P1001", message: "Can't reach database server" }), true);
  assert.equal(queue.isDatabaseUnavailable(new Error("Your project has exceeded the compute time quota")), true);
  assert.equal(queue.isDatabaseUnavailable(new Error("connect ETIMEDOUT 1.2.3.4:5432")), true);
  assert.equal(queue.isDatabaseUnavailable({ code: "P2002", message: "Unique constraint failed" }), false);
  assert.equal(queue.isDatabaseUnavailable(new Error("TypeError: x is undefined")), false);
});

test("Queued vacancies replay oldest first through saveJobs and leave nothing behind", async () => {
  const dir = tmp();
  const now = Date.UTC(2026, 11, 3, 9);
  queue.enqueueBatch("ajira", [job(1), job(2)], { dir, now: now - DAY });
  queue.enqueueBatch("crdb-bank-careers", [job(3)], { dir, now });
  const calls = [];
  const result = await queue.drainQueue({}, async (_prisma, jobs, source, options) => {
    calls.push({ source, jobs, options });
    return { created: jobs.length };
  }, { dir, now, log: {} });
  assert.deepEqual(calls.map((call) => call.source), ["ajira", "crdb-bank-careers"]);
  assert.equal(calls[0].options.replay, true);
  assert.ok(calls[0].jobs[0].deadline instanceof Date, "deadline revived as a Date");
  assert.equal(result.replayed.length, 2);
  assert.equal(queue.queueStatus(dir).batches, 0);
});

test("A failed replay keeps the batch and stops, so nothing is lost", async () => {
  const dir = tmp();
  const now = Date.UTC(2026, 11, 3, 9);
  queue.enqueueBatch("ajira", [job(1)], { dir, now: now - 2 * 3600 * 1000 });
  queue.enqueueBatch("reliefweb", [job(2)], { dir, now });
  const result = await queue.drainQueue({}, async () => {
    throw Object.assign(new Error("Can't reach database server"), { code: "P1001" });
  }, { dir, now, log: {} });
  assert.equal(result.replayed.length, 0);
  assert.match(result.failed.error, /reach database/);
  assert.equal(queue.queueStatus(dir).batches, 2);
});

test("The queue is bounded: one batch per source per day, old and excess batches dropped", () => {
  const dir = tmp();
  const now = Date.UTC(2026, 11, 3, 9);
  queue.enqueueBatch("ajira", [job(1)], { dir, now: now - 3600 * 1000 });
  queue.enqueueBatch("ajira", [job(1), job(2)], { dir, now });
  assert.equal(queue.queueStatus(dir).batches, 1, "same source, same day replaced");
  queue.enqueueBatch("reliefweb", [job(3)], { dir, now: now - (queue.MAX_AGE_DAYS + 1) * DAY });
  const dropped = queue.prune(dir, now);
  assert.equal(dropped.length, 1, "too old dropped");
  for (let i = 0; i < queue.MAX_BATCHES + 5; i += 1) {
    queue.enqueueBatch(`source-${i}`, [job(i)], { dir, now: now + i });
  }
  assert.equal(queue.queueStatus(dir).batches, queue.MAX_BATCHES);
  assert.equal(queue.enqueueBatch("ajira", [], { dir, now }), null, "empty runs are not queued");
});

test("Probe reports an unreachable database without throwing", async () => {
  const down = await queue.probeDatabase({ $queryRawUnsafe: async () => { throw Object.assign(new Error("Can't reach database server"), { code: "P1001" }); } });
  assert.equal(down.ok, false);
  assert.equal(down.unavailable, true);
  const slow = await queue.probeDatabase({ $queryRawUnsafe: () => new Promise(() => {}) }, 20);
  assert.equal(slow.ok, false);
  assert.equal((await queue.probeDatabase({ $queryRawUnsafe: async () => 1 })).ok, true);
});

test("Runner wiring: probe first, replay before scraping, queue on outage, never publish from the queue directly", () => {
  const run = fs.readFileSync(path.join(__dirname, "..", "scraper/run.js"), "utf8");
  const store = fs.readFileSync(path.join(__dirname, "..", "scraper/lib/store.js"), "utf8");
  assert.match(run, /await probeDatabase\(client\)/);
  assert.match(run, /queue\.replay = await drainQueue\(prisma, saveJobs\)/);
  assert.match(run, /if \(!isDatabaseUnavailable\(error\)\) throw error;/);
  assert.match(run, /if \(!dryRun && !offline && summaries\.length\)/, "no alert emails while offline");
  assert.match(store, /const sourceSnapshotVerified = !replay && snapshotComplete && jobs\.length > 0/);
  const workflow = fs.readFileSync(path.join(__dirname, "..", ".github/workflows/job-source-scrapers.yml"), "utf8");
  assert.match(workflow, /actions\/cache\/restore@v4/);
  assert.match(workflow, /actions\/cache\/save@v4/);
});

test("A run killed mid-write leaves no batch to replay, and the leftover is cleaned", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, ".batch-1-ajira.json.tmp"), "{\"half\":");
  assert.equal(queue.queueStatus(dir).batches, 0);
  queue.prune(dir, Date.now());
  assert.deepEqual(fs.readdirSync(dir), []);
});

test("Retrying the same batch is safe: replay goes through saveJobs, which updates by source and sourceId", async () => {
  const dir = tmp();
  const now = Date.UTC(2026, 11, 3, 9);
  queue.enqueueBatch("ajira", [job(1)], { dir, now });
  const saved = new Map();
  let attempts = 0;
  const flakySave = async (_p, jobs, source) => {
    attempts += 1;
    for (const item of jobs) saved.set(`${source}:${item.sourceId}`, item);
    if (attempts === 1) throw Object.assign(new Error("Connection terminated unexpectedly"), { code: "P1017" });
    return { updated: jobs.length };
  };
  await queue.drainQueue({}, flakySave, { dir, now, log: {} });
  assert.equal(queue.queueStatus(dir).batches, 1, "kept after the partial failure");
  await queue.drainQueue({}, flakySave, { dir, now, log: {} });
  assert.equal(queue.queueStatus(dir).batches, 0);
  assert.equal(saved.size, 1, "no duplicate records from the retry");
});

test("Source failures report the underlying network cause", () => {
  const run = fs.readFileSync(path.join(__dirname, "..", "scraper/run.js"), "utf8");
  assert.match(run, /error\.cause\.code, error\.cause\.message/);
});

test("Capacity: expired and duplicate vacancies are removed before any valid batch is dropped", () => {
  const dir = tmp();
  const now = Date.UTC(2026, 11, 3, 9);
  const expired = { ...job(9), deadline: new Date(now - DAY) };
  queue.enqueueBatch("ajira", [job(1), expired], { dir, now: now - 2 * DAY });
  const result = queue.enqueueBatch("ajira", [job(1), job(2)], { dir, now });
  assert.equal(result.compacted.expired, 1);
  assert.equal(result.compacted.duplicates, 1);
  assert.deepEqual(result.compacted.bySource, { ajira: 2 });
  assert.equal(queue.queueStatus(dir).batches, 1, "the older batch held only removed records");
  assert.deepEqual(result.dropped, []);
});
