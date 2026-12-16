import { cache } from "react";
import prisma from "@/lib/prisma";
import listingExpiry from "@/lib/listing-expiry";

const { reviewOpenWhere, reviewClosedWhere } = listingExpiry;

// What is waiting for an administrator: vacancies in review and employers to
// verify. The admin sidebar, the admin overview and the admin's phone dock
// show these counts; `cache` runs the two queries once per request.
// The review queue holds vacancies an admin can still act on. A vacancy in
// review whose official closing date has passed leaves the queue (its record
// and history stay; it is listed under "Closed"). A vacancy without an
// official deadline stays while it can still be published inside its 14-day
// listing window (D-045); after that the publish step refuses it, so it is
// closed the same way (lib/listing-expiry.js).
export function reviewQueueWhere(now = new Date()) {
  return { moderationStatus: "PENDING_REVIEW", ...reviewOpenWhere(now) };
}

export function closedJobsWhere(now = new Date()) {
  return {
    OR: [
      { moderationStatus: "PUBLISHED", active: false },
      { moderationStatus: "PENDING_REVIEW", ...reviewClosedWhere(now) },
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
