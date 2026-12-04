import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActor, isAdmin, safeAuditMetadata } from "@/lib/employer-access";
import { PUBLIC_JOBS_CACHE_TAG } from "@/lib/public-jobs";
import { readProtectedJson } from "@/lib/request-security";
import listingExpiry from "@/lib/listing-expiry";
import sourceSettingsModule from "@/scraper/lib/source-settings";

const { aggregatorHostsFromCatalog, computeExtension, isIndependentEvidenceUrl } = listingExpiry;
const AGGREGATOR_HOSTS = aggregatorHostsFromCatalog(sourceSettingsModule.getSourceCatalog());

// Extend a listing that has no official deadline by 14 days from today.
// Needs fresh evidence (the employer's advert is still up) and records who
// extended it, from when to when, in JobListingExtension and the audit log.
export async function POST(request, { params }) {
  const actor = await getActor();
  if (!isAdmin(actor)) return NextResponse.json({ error: "Admin access required" }, { status: actor ? 403 : 401 });
  const { body, error } = await readProtectedJson(request, {
    scope: "admin-job-extend",
    limit: 20,
    maxBytes: 4_096,
    requireOrigin: true,
    rateIdentity: actor.id,
  });
  if (error) return error;
  const { id } = await params;
  const evidenceUrl = typeof body.evidenceUrl === "string" ? body.evidenceUrl.trim().slice(0, 500) : "";
  const evidenceNote = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
  if (!isIndependentEvidenceUrl(evidenceUrl, AGGREGATOR_HOSTS)) {
    return NextResponse.json({ error: "Add the employer's own advert link (https) showing the vacancy is still open." }, { status: 409 });
  }
  if (body.stillOpenConfirmed !== true) {
    return NextResponse.json({ error: "Confirm that you checked the advert today and it is still open." }, { status: 409 });
  }

  const job = await prisma.job.findUnique({
    where: { id },
    select: { id: true, deadline: true, listingExpiresAt: true, moderationStatus: true, employerId: true },
  });
  if (!job) return NextResponse.json({ error: "Job not found" }, { status: 404 });
  if (job.moderationStatus !== "PUBLISHED") {
    return NextResponse.json({ error: "Only published vacancies can be extended." }, { status: 409 });
  }
  const now = new Date();
  const next = computeExtension(job, now);
  if (next.error) return NextResponse.json({ error: next.error }, { status: 409 });

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.job.update({
      where: { id },
      data: { listingExpiresAt: next.listingExpiresAt, active: true },
      select: { id: true, listingExpiresAt: true },
    });
    await tx.jobListingExtension.create({
      data: {
        jobId: id,
        actorUserId: actor.id,
        previousExpiresAt: job.listingExpiresAt,
        newExpiresAt: next.listingExpiresAt,
        evidenceUrl,
        evidenceNote: evidenceNote || null,
      },
    });
    await tx.auditEvent.create({
      data: {
        actorUserId: actor.id,
        employerId: job.employerId,
        action: "JOB_LISTING_EXTENDED",
        entityType: "Job",
        entityId: id,
        metadata: safeAuditMetadata({
          evidenceUrl,
          note: evidenceNote,
          previousExpiresAt: job.listingExpiresAt.toISOString(),
          newExpiresAt: next.listingExpiresAt.toISOString(),
        }),
      },
    });
    return saved;
  });
  revalidateTag(PUBLIC_JOBS_CACHE_TAG, "seconds");
  return NextResponse.json({ job: updated });
}
