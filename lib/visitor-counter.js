export const VISITOR_PERIOD_COOKIE = "daraja-visitor-period-v1";
export const VISITOR_SEEN_COOKIE = "daraja-seen-v1";
export const VISITOR_SESSION_COOKIE = "daraja-session-v1";
export const VISITOR_TIME_ZONE = "Africa/Dar_es_Salaam";

export function currentVisitorPeriod(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: VISITOR_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date);

  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  return year && month ? `${year}-${month}` : date.toISOString().slice(0, 7);
}

export function isLikelyBot(userAgent) {
  return /bot|crawler|spider|slurp|preview|facebookexternalhit|whatsapp|telegrambot|uptime|monitor|headless/i.test(
    String(userAgent || "")
  );
}

// Neon compute (Board, 10 Dec 2026): the site-wide tracker used to write one
// row update per page view and the footer read the counter on every page, so
// any visitor kept the free database awake even when every page came from the
// cache. Like job views (lib/job-views.js), visits are now counted in memory
// and written with the counter read in one short database visit at most every
// 15 minutes per server process. A restart can lose up to one window of
// visits; the numbers were always approximate aggregates.
export const VISITOR_FLUSH_MS = 15 * 60 * 1000;
export const VISITOR_METRICS = [
  "uniqueVisitors",
  "totalVisits",
  "newVisitors",
  "returningVisitors",
  "pageViews",
];

const state = globalThis.__darajaVisitorCounter || {
  pending: new Map(),
  saved: new Map(),
  syncedAt: 0,
  timer: null,
  syncing: null,
};
globalThis.__darajaVisitorCounter = state;

function emptyCounts() {
  return Object.fromEntries(VISITOR_METRICS.map((metric) => [metric, 0]));
}

function addCounts(target, counts) {
  for (const metric of VISITOR_METRICS) {
    target[metric] = (target[metric] || 0) + (counts?.[metric] || 0);
  }
  return target;
}

// Adds one visit's increments ({ pageViews: 1, ... }) to the buffer.
export function queueVisit(period, counts) {
  state.pending.set(period, addCounts(state.pending.get(period) || emptyCounts(), counts));
}

export function pendingVisitPeriods() {
  return state.pending.size;
}

// Last saved totals plus visits not yet written.
export function visitorTotals(period) {
  return addCounts(addCounts(emptyCounts(), state.saved.get(period)), state.pending.get(period));
}

export function visitorCounterStale(now = Date.now()) {
  return now - state.syncedAt >= VISITOR_FLUSH_MS;
}

// Writes the buffered visits and reads the current period back, in one
// transaction. On failure the visits go back into the buffer.
export async function syncVisitorCounter(client, period, now = Date.now()) {
  if (state.syncing) return state.syncing;
  if (state.timer) {
    clearTimeout(state.timer);
    state.timer = null;
  }
  const batch = [...state.pending.entries()];
  state.pending.clear();
  state.syncing = (async () => {
    try {
      const writes = batch.map(([batchPeriod, counts]) =>
        client.visitorCounter.upsert({
          where: { period: batchPeriod },
          create: { period: batchPeriod, ...counts },
          update: Object.fromEntries(
            VISITOR_METRICS.filter((metric) => counts[metric]).map((metric) => [
              metric,
              { increment: counts[metric] },
            ])
          ),
          select: { period: true },
        })
      );
      const read = client.visitorCounter.findUnique({
        where: { period },
        select: Object.fromEntries(VISITOR_METRICS.map((metric) => [metric, true])),
      });
      const results = await client.$transaction([...writes, read]);
      state.saved.clear();
      state.saved.set(period, addCounts(emptyCounts(), results[results.length - 1]));
      state.syncedAt = now;
      return visitorTotals(period);
    } catch (error) {
      for (const [batchPeriod, counts] of batch) queueVisit(batchPeriod, counts);
      throw error;
    } finally {
      state.syncing = null;
    }
  })();
  return state.syncing;
}

// Starts the 15-minute write window after the first buffered visit.
export function scheduleVisitorSync(client, period) {
  if (state.timer) return;
  state.timer = setTimeout(() => {
    state.timer = null;
    syncVisitorCounter(client, period).catch((error) =>
      console.error("Visitor counter sync failed:", error)
    );
  }, VISITOR_FLUSH_MS);
  state.timer.unref?.();
}
