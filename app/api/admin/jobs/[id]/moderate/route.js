import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActor, isAdmin, safeAuditMetadata } from "@/lib/employer-access";
import { PUBLIC_JOBS_CACHE_TAG } from "@/lib/public-jobs";
import { readProtectedJson } from "@/lib/request-security";
import { hasInternalReviewText } from "@/lib/job-text";
import listingExpiry from "@/lib/listing-expiry";
import sourceSettingsModule from "@/scraper/lib/source-settings";

const {
  OPEN_UNTIL_FILLED,
  aggregatorHostsFromCatalog,
  computeListingExpiry,
  isIndependentEvidenceUrl,
  listingStart,
} = listingExpiry;
const AGGREGATOR_HOSTS = aggregatorHostsFromCatalog(sourceSettingsModule.getSourceCatalog());

function parseDay(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  // Midday in Tanzania keeps the calendar day whatever the server time zone.
  const date = new Date(`${value}T12:00:00+03:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

const ALLOWED = new Set(["PUBLISHED", "REJECTED", "ARCHIVED"]);

export async function PATCH(request, { params }) {
  const actor = await getActor();
  if (!isAdmin(actor)) return NextResponse.json({ error: "Admin access required" }, { status: actor ? 403 : 401 });
  const { body, error } = await readProtectedJson(request, {
    scope: "admin-job-moderation",
    limit: 20,
    maxBytes: 4_096,
    requireOrigin: true,
    rateIdentity: actor.id,
  });
  if (error) return error;
  const { id } = await params;
  const status = typeof body.status === "string" ? body.status : "";
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 1000) : "";
  if (!ALLOWED.has(status)) return NextResponse.json({ error: "Invalid moderation status" }, { status: 400 });
  if (status === "REJECTED" && !note) return NextResponse.json({ error: "A rejection reason is required" }, { status: 400 });
  let listing = {};
  let evidence = {};
  if (status === "PUBLISHED") {
    // Explicit editorial confirmation is required server-side, not just in
    // the client. A source lookup or a generated summary is not approval.
    if (body.sourceReviewed !== true) {
      return NextResponse.json({ error: "Check the original vacancy, deadline, application link and content before publishing." }, { status: 409 });
    }
    const pending = await prisma.job.findUnique({
      where: { id },
      select: {
        source: true, sourceUrl: true, applicationUrl: true,
        description: true, title: true, company: true, deadline: true,
        createdAt: true, listingStartedAt: true, listingExpiresAt: true,
        employer: { select: { verificationStatus: true } },
      },
    });
    if (!pending) return NextResponse.json({ error: "Job not found" }, { status: 404 });
    const now = new Date();
    if (pending.deadline) {
      // An official deadline always wins.
      if (pending.deadline < now) {
        return NextResponse.json({ error: "A valid future application deadline is required before publishing." }, { status: 409 });
      }
    } else {
      // No official deadline (owner decision, 3 Dec 2026): only with
      // independent evidence that the advert states no closing date.
      if (body.noDeadlineConfirmed !== true) {
        return NextResponse.json({ error: "A valid future application deadline is required before publishing." }, { status: 409 });
      }
      const evidenceUrl = typeof body.evidenceUrl === "string" ? body.evidenceUrl.trim().slice(0, 500) : "";
      if (!isIndependentEvidenceUrl(evidenceUrl, AGGREGATOR_HOSTS)) {
        return NextResponse.json({ error: "Add the employer's own advert link (https). Job boards and social media are not evidence." }, { status: 409 });
      }
      const publishedOn = body.publishedOn ? parseDay(body.publishedOn) : null;
      if (body.publishedOn && (!publishedOn || publishedOn > now)) {
        return NextResponse.json({ error: "The advert date must be a real date, not in the future." }, { status: 400 });
      }
      // Never reset: a listing that already started keeps its dates.
      const startedAt = pending.listingStartedAt || listingStart({ publishedOn, discoveredAt: pending.createdAt }, now);
      const expiresAt = pending.listingExpiresAt || computeListingExpiry(startedAt);
      if (expiresAt < now) {
        return NextResponse.json({ error: "This advert is more than 14 days old, so it would close at once. Publish it only if the employer gives a deadline." }, { status: 409 });
      }
      listing = {
        listingStartedAt: startedAt,
        listingExpiresAt: expiresAt,
        deadlineWording: body.openUntilFilled === true ? OPEN_UNTIL_FILLED : null,
      };
      evidence = { evidenceUrl, publishedOn: body.publishedOn || null, listingExpiresAt: expiresAt.toISOString(), openUntilFilled: body.openUntilFilled === true };
    }
    if (hasInternalReviewText(pending.description)) {
      return NextResponse.json({ error: "Replace the discovery note with the employer's job description before publishing." }, { status: 409 });
    }
    if (!pending.title?.trim() || !pending.company?.trim() ||
        !pending.description || pending.description.trim().length < 80) {
      return NextResponse.json({ error: "A substantial job description and named employer are required." }, { status: 409 });
    }
    if (pending.source !== "daraja" &&
        (!pending.sourceUrl?.startsWith("https://") || !pending.applicationUrl)) {
      return NextResponse.json({ error: "An official original notice and application destination must be checked before publishing." }, { status: 409 });
    }
    // Employer-submitted vacancies go live only for verified employers.
    if (pending?.employer && pending.employer.verificationStatus !== "VERIFIED") {
      return NextResponse.json({ error: "Verify this employer before publishing their vacancy" }, { status: 409 });
    }
  }
  const job = await prisma.$transaction(async (tx) => {
    const updated = await tx.job.update({
      where: { id },
      data: {
        moderationStatus: status,
        moderationNote: note || null,
        moderatedById: actor.id,
        moderatedAt: new Date(),
        active: status === "PUBLISHED",
        ...listing,
      },
    });
    await tx.auditEvent.create({
      data: {
        actorUserId: actor.id,
        employerId: updated.employerId,
        action: `JOB_${status}`,
        entityType: "Job",
        entityId: id,
        metadata: safeAuditMetadata({ note, ...evidence }),
      },
    });
    return updated;
  });
  revalidateTag(PUBLIC_JOBS_CACHE_TAG, "seconds");
  return NextResponse.json({ job });
}
