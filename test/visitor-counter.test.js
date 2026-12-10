const test = require("node:test");
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const path = require("node:path");

async function read(relative) {
  return readFile(path.join(__dirname, "..", relative), "utf8");
}

test("visitor period follows Tanzania calendar month and filters obvious bots", async () => {
  const {
    currentVisitorPeriod,
    isLikelyBot,
  } = await import("../lib/visitor-counter.js");

  assert.equal(
    currentVisitorPeriod(new Date("2026-10-31T22:30:00.000Z")),
    "2026-11"
  );
  assert.equal(isLikelyBot("Mozilla/5.0 Googlebot/2.1"), true);
  assert.equal(isLikelyBot("Mozilla/5.0 Chrome/154 Safari/537.36"), false);
});

test("traffic endpoint counts aggregate visits without storing visitor identity", async () => {
  const route = await read("app/api/visitors/route.js");

  assert.match(route, /protectMutation/);
  assert.match(route, /scope: "visitor-counter"/);
  assert.match(route, /VISITOR_SESSION_COOKIE/);
  assert.match(route, /VISITOR_SEEN_COOKIE/);
  assert.match(route, /VISITOR_PERIOD_COOKIE/);
  assert.match(route, /totalVisits/);
  assert.match(route, /newVisitors/);
  assert.match(route, /returningVisitors/);
  assert.match(route, /pageViews/);
  assert.match(route, /httpOnly: true/);
  assert.match(route, /sameSite: "lax"/);
  assert.doesNotMatch(route, /x-daraja-consent/);
  assert.doesNotMatch(route, /fingerprint|deviceId|ipAddress/);
});

test("traffic endpoint exposes aggregate public numbers without mutation", async () => {
  const route = await read("app/api/visitors/route.js");

  assert.match(route, /export async function GET\(\)/);
  assert.match(route, /visitorCounterStale\(\)\s*\?\s*await syncVisitorCounter\(prisma, period\)\s*:\s*visitorTotals\(period\)/);
  assert.match(route, /Cache-Control": "no-store"/);
  // Neon compute: no database query per page view or footer read.
  assert.doesNotMatch(route, /prisma\.visitorCounter\./);
  assert.match(route, /queueVisit\(period, visit\);\s*scheduleVisitorSync\(prisma, period\);/);
});

test("visits are buffered and written with the counter read in one database visit", async () => {
  const counter = await import("../lib/visitor-counter.js");
  assert.equal(counter.VISITOR_FLUSH_MS, 15 * 60 * 1000);

  const calls = [];
  const stored = { "2026-12": { uniqueVisitors: 10, totalVisits: 20, newVisitors: 5, returningVisitors: 15, pageViews: 40 } };
  let fail = false;
  const client = {
    visitorCounter: {
      upsert: (args) => ({ kind: "upsert", args }),
      findUnique: (args) => ({ kind: "read", args }),
    },
    async $transaction(operations) {
      calls.push(operations.map((operation) => operation.kind));
      if (fail) throw new Error("Neon suspended");
      return operations.map((operation) => {
        const { period } = operation.args.where;
        if (operation.kind === "read") return stored[period] || null;
        const row = (stored[period] ||= { uniqueVisitors: 0, totalVisits: 0, newVisitors: 0, returningVisitors: 0, pageViews: 0 });
        for (const [metric, change] of Object.entries(operation.args.update)) row[metric] += change.increment;
        return { period };
      });
    },
  };

  counter.queueVisit("2026-12", { pageViews: 1, totalVisits: 1, returningVisitors: 1 });
  counter.queueVisit("2026-12", { pageViews: 1 });
  assert.equal(calls.length, 0, "queueing never touches the database");
  assert.equal(counter.visitorTotals("2026-12").pageViews, 2);

  fail = true;
  await assert.rejects(counter.syncVisitorCounter(client, "2026-12", 1_000));
  assert.equal(counter.visitorTotals("2026-12").pageViews, 2, "a failed write keeps the visits");
  assert.equal(counter.visitorCounterStale(1_000 + counter.VISITOR_FLUSH_MS), true);

  fail = false;
  const totals = await counter.syncVisitorCounter(client, "2026-12", 2_000);
  assert.deepEqual(calls.at(-1), ["upsert", "read"], "one transaction: write then read");
  assert.equal(totals.pageViews, 42);
  assert.equal(totals.totalVisits, 21);
  assert.equal(totals.returningVisitors, 16);
  assert.equal(counter.pendingVisitPeriods(), 0);
  assert.equal(counter.visitorCounterStale(2_000 + 60_000), false, "served from memory inside the window");
  assert.equal(counter.visitorCounterStale(2_000 + counter.VISITOR_FLUSH_MS), true);
});

test("global tracker records route views across the site", async () => {
  const tracker = await read("components/TrafficTracker.js");
  const layout = await read("app/layout.js");

  assert.match(tracker, /usePathname/);
  assert.match(tracker, /useSearchParams/);
  assert.match(tracker, /fetch\("\/api\/visitors"/);
  assert.match(tracker, /keepalive: true/);
  assert.match(layout, /<TrafficTracker \/>/);
  assert.match(layout, /<Suspense fallback=\{null\}>[\s\S]*<TrafficTracker/);
});

test("traffic metrics are stored as monthly aggregate counts only", async () => {
  const schema = await read("prisma/schema.prisma");
  const migration = await read(
    "prisma/migrations/20261004163000_expand_visitor_counter/migration.sql"
  );
  const footer = await read("components/SiteFooter.js");
  const numbers = await read("components/TrafficNumbers.js");

  assert.match(schema, /model VisitorCounter[\s\S]*period\s+String\s+@id/);
  assert.match(schema, /totalVisits\s+Int\s+@default\(0\)/);
  assert.match(schema, /newVisitors\s+Int\s+@default\(0\)/);
  assert.match(schema, /returningVisitors\s+Int\s+@default\(0\)/);
  assert.match(schema, /pageViews\s+Int\s+@default\(0\)/);
  assert.match(migration, /ADD COLUMN "totalVisits"/);
  assert.match(footer, /TrafficNumbers/);
  assert.match(numbers, /totalVisits/);
  assert.match(numbers, /newVisitors/);
  assert.match(numbers, /returningVisitors/);
  assert.match(numbers, /pageViews/);
});
