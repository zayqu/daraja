import { cache } from "react";
import prisma from "@/lib/prisma";

// What is waiting for an administrator: vacancies in review and employers to
// verify. The admin sidebar, the admin overview and the admin's phone dock
// show these counts; `cache` runs the two queries once per request.
// The review queue holds vacancies an admin can still act on. A vacancy in
// review whose official closing date has passed leaves the queue (its record
// and history stay; it is listed under "Closed (past deadline)"). Vacancies
// without an official deadline stay: they are published with the 14-day
// listing expiry (D-045).
export function reviewQueueWhere(now = new Date()) {
  return {
    moderationStatus: "PENDING_REVIEW",
    OR: [{ deadline: null }, { deadline: { gte: now } }],
  };
}

export function closedJobsWhere(now = new Date()) {
  return {
    OR: [
      { moderationStatus: "PUBLISHED", active: false },
      { moderationStatus: "PENDING_REVIEW", deadline: { lt: now } },
    ],
  };
}

export const getAdminQueueCounts = cache(async () => {
  const [pendingJobs, pendingEmployers] = await Promise.all([
    prisma.job.count({ where: reviewQueueWhere() }),
    prisma.employer.count({ where: { verificationStatus: "PENDING" } }),
  ]);
  return { pendingJobs, pendingEmployers };
});
