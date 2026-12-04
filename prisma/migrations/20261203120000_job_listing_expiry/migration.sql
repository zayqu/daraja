-- Owner decision 3 December 2026 (option B): vacancies verified without an
-- official deadline get an internal listing expiry. Additive only: new
-- nullable columns, one new table, indexes. No existing data is changed.

ALTER TABLE "Job" ADD COLUMN "deadlineWording" TEXT;
ALTER TABLE "Job" ADD COLUMN "listingStartedAt" TIMESTAMP(3);
ALTER TABLE "Job" ADD COLUMN "listingExpiresAt" TIMESTAMP(3);

CREATE INDEX "Job_active_listingExpiresAt_idx" ON "Job"("active", "listingExpiresAt");

CREATE TABLE "JobListingExtension" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "actorUserId" TEXT,
    "previousExpiresAt" TIMESTAMP(3) NOT NULL,
    "newExpiresAt" TIMESTAMP(3) NOT NULL,
    "evidenceUrl" TEXT NOT NULL,
    "evidenceNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobListingExtension_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "JobListingExtension_jobId_createdAt_idx" ON "JobListingExtension"("jobId", "createdAt");

ALTER TABLE "JobListingExtension" ADD CONSTRAINT "JobListingExtension_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "JobListingExtension" ADD CONSTRAINT "JobListingExtension_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
