import prisma from "@/lib/prisma";

const DAY_MS = 24 * 60 * 60 * 1000;
const EAST_AFRICA_OFFSET_MS = 3 * 60 * 60 * 1000;

// Today's calendar day in Tanzania as a UTC-midnight Date (stored as DATE).
export function tanzaniaDay(date = new Date(), offsetDays = 0) {
  const local = new Date(date.getTime() + EAST_AFRICA_OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) + offsetDays * DAY_MS);
}

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|headless|lighthouse/i;

export function isLikelyBot(userAgent) {
  return !userAgent || BOT.test(userAgent);
}

// Batch B (Neon compute): views are counted in memory and written in one
// batch at most every 15 minutes (or at 500 job-days), instead of two
// database queries per view that kept the free database awake. A server
// restart can lose up to one window of views; counts were always approximate.
export const VIEW_FLUSH_MS = 15 * 60 * 1000;
export const VIEW_FLUSH_SIZE = 500;
const pendingViews = new Map();
let flushTimer = null;

export function pendingViewCount() {
  return pendingViews.size;
}

export function queueJobView(jobId, now = new Date()) {
  const id = String(jobId || "");
  if (!/^[a-z0-9]{8,40}$/i.test(id)) return false;
  const key = `${id}|${tanzaniaDay(now).toISOString()}`;
  pendingViews.set(key, (pendingViews.get(key) || 0) + 1);
  if (pendingViews.size >= VIEW_FLUSH_SIZE) {
    flushJobViews().catch((error) => console.error("Job view flush failed:", error));
  } else if (!flushTimer) {
    flushTimer = setTimeout(() => {
      flushTimer = null;
      flushJobViews().catch((error) => console.error("Job view flush failed:", error));
    }, VIEW_FLUSH_MS);
    flushTimer.unref?.();
  }
  return true;
}

// Writes the buffered views: only for jobs that exist and are published, in
// one transaction. On failure the counts go back into the buffer.
export async function flushJobViews(client = prisma) {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (!pendingViews.size) return 0;
  const batch = [...pendingViews.entries()];
  pendingViews.clear();
  try {
    const ids = [...new Set(batch.map(([key]) => key.split("|")[0]))];
    const published = new Set(
      (await client.job.findMany({ where: { id: { in: ids }, moderationStatus: "PUBLISHED" }, select: { id: true } })).map((job) => job.id)
    );
    const writes = batch
      .map(([key, views]) => {
        const [jobId, dayIso] = key.split("|");
        return { jobId, day: new Date(dayIso), views };
      })
      .filter((item) => published.has(item.jobId))
      .map(({ jobId, day, views }) =>
        client.jobViewDay.upsert({
          where: { jobId_day: { jobId, day } },
          create: { jobId, day, views },
          update: { views: { increment: views } },
        })
      );
    if (writes.length) await client.$transaction(writes);
    return writes.length;
  } catch (error) {
    for (const [key, views] of batch) pendingViews.set(key, (pendingViews.get(key) || 0) + views);
    throw error;
  }
}

// One more view of a published job today (direct write; kept for scripts).
export async function recordJobView(jobId, now = new Date()) {
  const day = tanzaniaDay(now);
  await prisma.jobViewDay.upsert({
    where: { jobId_day: { jobId, day } },
    create: { jobId, day, views: 1 },
    update: { views: { increment: 1 } },
  });
}

// Total views per job id (all time).
export async function viewTotalsByJob(jobIds) {
  if (!jobIds.length) return {};
  const rows = await prisma.jobViewDay.groupBy({
    by: ["jobId"],
    where: { jobId: { in: jobIds } },
    _sum: { views: true },
  });
  return Object.fromEntries(rows.map((row) => [row.jobId, row._sum.views || 0]));
}

// Views this week (last 7 days including today) and the 7 days before.
export async function weeklyViews(jobWhere, now = new Date()) {
  const thisWeek = tanzaniaDay(now, -6);
  const lastWeek = tanzaniaDay(now, -13);
  const [current, previous] = await Promise.all([
    prisma.jobViewDay.aggregate({ where: { job: jobWhere, day: { gte: thisWeek } }, _sum: { views: true } }),
    prisma.jobViewDay.aggregate({ where: { job: jobWhere, day: { gte: lastWeek, lt: thisWeek } }, _sum: { views: true } }),
  ]);
  return { thisWeek: current._sum.views || 0, lastWeek: previous._sum.views || 0 };
}

// "+18% on last week", or a plain note when there is nothing to compare.
export function weeklyChangeLabel({ thisWeek, lastWeek }) {
  if (!lastWeek) return thisWeek ? "First week with views" : "No views yet";
  const change = Math.round(((thisWeek - lastWeek) / lastWeek) * 100);
  if (change === 0) return "Same as last week";
  return `${change > 0 ? "+" : ""}${change}% on last week`;
}
