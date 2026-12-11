const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");
const { createJobWithPositionSlug } = require("../../lib/job-slug");
const { decidePublication, sourceCollection, sourcePolicy } = require("./job-policy");
const { closedListingWhere } = require("../../lib/listing-expiry");


function createPrismaClient() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required unless --dry-run is used.");
  }

  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL,
  });
  return new PrismaClient({ adapter });
}

function normalizeTitle(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function isGenericJobTitle(value, { company, source } = {}) {
  const title = normalizeTitle(value);
  const isRetiredInstitutionHomepage =
    source === "tanzania-financial-institutions" &&
    title.length > 0 &&
    title.toLocaleLowerCase("en") ===
      normalizeTitle(company).toLocaleLowerCase("en");

  return (
    !title ||
    title.length < 4 ||
    /^(?:email|physical|postal|online|manual|website|portal|walk[ -]?in)\s+application(?:\s+method)?$/i.test(title) ||
    /^(?:how to apply|application method|apply now|view|view details|details|vacancies?|jobs?|home|read more|reset|swahili|english)$/i.test(title) ||
    /^(?:vacancies?|jobs?)\s+(?:and|&)\s+(?:tenders?|opportunities)$/i.test(title) ||
    /^(?:working at|why join)\b/i.test(title) ||
    /^(?:careers?|vacancies?|jobs?)\s+(?:overview|page|portal)$/i.test(title) ||
    /^(?:\d+\s+)?(?:new\s+)?jobs?\s+(?:at|from|with)\b/i.test(title) ||
    /^(?:latest\s+)?(?:job|vacancy)\s+opportunities?\s+(?:at|from|with)\b/i.test(title) ||
    /^vacancies?\s+(?:at|from|with)\b/i.test(title) ||
    /\bmultiple\s+(?:job\s+)?positions?\b/i.test(title) ||
    isRetiredInstitutionHomepage
  );
}

async function archiveGenericJobTitles(prisma) {
  if (typeof prisma?.job?.findMany !== "function") return 0;
  const activeJobs = await prisma.job.findMany({
    where: { active: true },
    select: { id: true, title: true, company: true, source: true },
  });
  const invalidIds = activeJobs
    .filter((job) => isGenericJobTitle(job.title, job))
    .map((job) => job.id);

  if (!invalidIds.length) return 0;
  const result = await prisma.job.updateMany({
    where: { id: { in: invalidIds } },
    data: { active: false },
  });
  return result.count;
}

async function archiveExpiredJobs(prisma, now = new Date()) {
  const result = await prisma.job.updateMany({
    // Official deadline passed, or (no official deadline) the internal
    // listing expiry passed. Archived jobs keep their public URL as "closed".
    where: { active: true, ...closedListingWhere(now) },
    data: { active: false },
  });
  return result.count;
}

// Paid Featured placements end automatically at their featuredUntil time.
async function expireFeaturedJobs(prisma, now = new Date()) {
  const result = await prisma.job.updateMany({
    where: { featured: true, featuredUntil: { lt: now } },
    data: { featured: false },
  });
  return result.count;
}

async function archiveMissingSourceJobs(
  prisma,
  jobs,
  source,
  { archiveEmptySnapshot = false } = {}
) {
  if (!sourceCollection(source).authoritativeSnapshot) return 0;
  if (!Array.isArray(jobs)) return 0;

  const currentSourceIds = [...new Set(
    jobs
      .map((job) => String(job?.sourceId || "").trim())
      .filter(Boolean)
  )];

  if (!currentSourceIds.length) {
    if (!archiveEmptySnapshot) return 0;
    const result = await prisma.job.updateMany({
      where: {
        source,
        active: true,
      },
      data: { active: false },
    });
    return result.count;
  }

  const result = await prisma.job.updateMany({
    where: {
      source,
      active: true,
      sourceId: { notIn: currentSourceIds },
    },
    data: { active: false },
  });
  return result.count;
}

const EXISTING_SELECT = {
  id: true,
  source: true,
  moderationStatus: true,
  moderatedById: true,
  moderatedAt: true,
  moderationNote: true,
  adminEditedAt: true,
};
const POSSIBLE_SELECT = { ...EXISTING_SELECT, title: true, company: true, location: true, sourceUrl: true, applicationUrl: true };

// The same vacancy is often named slightly differently by each source:
// "Tanzania Human Resource Senior Coordinator" at "One Acre Fund - Tanzania"
// on the employer's board, "Human Resource Senior Coordinator" at "One Acre
// Fund" on a job board. Country words, company-type endings, punctuation and
// a trailing "at <employer>" are not part of the position or the employer.
const COUNTRY_WORDS = /\b(?:the\s+)?united\s+republic\s+of\s+tanzania\b|\btanzania\b/g;
const COMPANY_ENDINGS = /\b(?:ltd|limited|plc|inc|llc|co)\b/g;
function comparable(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(COUNTRY_WORDS, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
function comparableCompany(value) {
  return comparable(value).replace(COMPANY_ENDINGS, " ").replace(/\s+/g, " ").trim();
}
function comparableTitle(title, company) {
  let text = comparable(title);
  const employer = comparableCompany(company);
  if (employer) text = text.replace(new RegExp(`\\s+at\\s+${employer}(?:\\s+(?:ltd|limited|plc|inc|llc|co))?$`), "");
  return text;
}

// Same position and employer (comparable forms): only a POSSIBLE duplicate.
function possibleSameVacancy(a, b) {
  const companyA = comparableCompany(a.company);
  const companyB = comparableCompany(b.company);
  return Boolean(companyA) && companyA === companyB &&
    Boolean(comparableTitle(a.title, a.company)) &&
    comparableTitle(a.title, a.company) === comparableTitle(b.title, b.company);
}

// Locations conflict when both name a place and neither contains the other
// ("Iringa" and "Iringa, Tanzania" agree; "Iringa" and "Arusha" conflict).
function locationWords(value) {
  return comparable(value).split(" ").filter((word) => word && word !== "office" && word !== "region");
}
function locationsConflict(a, b) {
  const left = locationWords(a);
  const right = locationWords(b);
  if (!left.length || !right.length) return false;
  const inside = (small, big) => small.every((word) => big.includes(word));
  return !inside(left, right) && !inside(right, left);
}

// Employer-issued references stated in the advert ("Ref: HR/2026/14",
// "Job ID: 2304117", "Requisition JR54412"). Only values with a digit count.
const REFERENCE = /\b(?:ref(?:erence)?\.?(?:\s*(?:no|number|#))?|job\s*(?:id|ref(?:erence)?|code|no)|vacancy\s*(?:no|number|ref(?:erence)?)|requisition(?:\s*(?:id|no))?|req\.?\s*id)\s*[:.#-]?\s*([A-Za-z0-9][A-Za-z0-9/-]{2,30})/gi;
function references(job) {
  const text = [job.title, job.description].filter(Boolean).join("\n");
  const found = new Set();
  for (const match of text.matchAll(REFERENCE)) {
    const value = match[1].toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (/\d/.test(value) && value.length >= 3) found.add(value);
  }
  return found;
}

// Links that identify one vacancy: not a login, sign-in or generic careers
// page and not an email address (one inbox or portal serves many vacancies).
const TRACKING = /^(?:utm_.*|gh_src|gh_jid_src|source|src|ref|oga|lever-source)$/i;
const GENERIC_PATH = /\/(?:auth|login|signin|sign-in|register|careers?|jobs?|vacancies|apply|home)?\/?$/i;
function specificLink(value) {
  try {
    const url = new URL(String(value || ""));
    if (!/^https?:$/.test(url.protocol)) return null;
    for (const key of [...url.searchParams.keys()]) if (TRACKING.test(key)) url.searchParams.delete(key);
    const path = url.pathname.replace(/\/+$/, "").toLowerCase();
    const query = url.searchParams.toString().toLowerCase();
    const last = path.split("/").pop() || "";
    const identifies = /^\d+$/.test(last) || /\d{3,}/.test(path) || /\d{3,}/.test(query) || last.split("-").length >= 3;
    if (!identifies || (GENERIC_PATH.test(`${path}/`) && !/\d/.test(last) && !/\d{3,}/.test(query))) return null;
    return `${url.hostname.toLowerCase().replace(/^www\./, "")}${path}${query ? `?${query}` : ""}`;
  } catch {
    return null;
  }
}
function links(job) {
  return new Set([job.sourceUrl, job.applicationUrl].map(specificLink).filter(Boolean));
}
const shares = (a, b) => [...a].some((value) => b.has(value));

// "same": a possible duplicate with corroborating evidence (a shared
// vacancy-specific link or a shared employer reference) and no conflict.
// "different": not a possible duplicate, or locations or references conflict.
// "unknown": possible, but nothing proves it; the records are kept apart.
function compareVacancies(a, b) {
  if (!possibleSameVacancy(a, b)) return "different";
  if (locationsConflict(a.location, b.location)) return "different";
  const refsA = references(a);
  const refsB = references(b);
  if (refsA.size && refsB.size && !shares(refsA, refsB)) return "different";
  if (shares(links(a), links(b)) || shares(refsA, refsB)) return "same";
  return "unknown";
}

function getCandidateSources(source) {
  const aliases = sourceCollection(source).sourceIdAliases;
  return aliases.length ? { in: [source, ...aliases] } : source;
}

async function findExistingJob(prisma, job, source) {
  const exact = await prisma.job.findFirst({
    where: {
      source,
      sourceId: job.sourceId,
    },
    select: EXISTING_SELECT,
  });
  if (exact) return exact;

  return prisma.job.findFirst({
    where: {
      source: getCandidateSources(source),
      title: job.title,
      company: job.company,
      deadline: job.deadline,
    },
    select: EXISTING_SELECT,
  });
}

function sameDayRange(value) {
  const date = value instanceof Date ? value : value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return null;
  const start = new Date(Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate()
  ));
  return { gte: start, lt: new Date(start.getTime() + 86400000) };
}

// The same vacancy published by another source. Candidates closing the
// same day (or, without a deadline, with the exact same title and employer)
// are possible duplicates; only one with corroborating evidence is returned
// (compareVacancies). Descriptions are read only for possible candidates.
async function findCrossSourceDuplicate(prisma, job, source) {
  if (typeof prisma?.job?.findMany !== "function") return null;
  const day = sameDayRange(job.deadline);
  const found = await prisma.job.findMany({
    where: {
      source: { not: source },
      active: true,
      moderationStatus: { not: "REJECTED" },
      ...(day
        ? { deadline: day }
        : {
            title: { equals: job.title, mode: "insensitive" },
            company: { equals: job.company, mode: "insensitive" },
            deadline: null,
          }),
    },
    select: POSSIBLE_SELECT,
    take: day ? 200 : 5,
  });
  const possible = Array.isArray(found) ? found.filter((candidate) => possibleSameVacancy(candidate, job)) : [];
  if (!possible.length) return null;
  const texts = await prisma.job.findMany({
    where: { id: { in: possible.map((candidate) => candidate.id) } },
    select: { id: true, description: true },
  });
  const descriptions = new Map((Array.isArray(texts) ? texts : []).map((row) => [row.id, row.description]));
  const candidates = possible.filter((candidate) =>
    compareVacancies({ ...candidate, description: descriptions.get(candidate.id) ?? candidate.description }, job) === "same");
  if (!candidates.length) return null;
  return candidates.reduce((best, candidate) =>
    sourcePolicy(candidate.source).precedence < sourcePolicy(best.source).precedence
      ? candidate
      : best
  );
}

// Moderation fields for a write. New records take the policy decision.
// Existing records keep an administrator's decision; an automatically
// managed record follows the latest decision: it moves to review or
// rejection when a refresh finds a problem (a broken employer link, a fee
// request) and returns to published once the problem is gone.
function moderationData(decision, existing) {
  if (!existing) {
    return {
      moderationStatus: decision.status,
      moderationNote: decision.note,
    };
  }
  // A person's decision (admin action, owner vacancy or audited fix) always
  // records moderatedAt; the scraper never does. Those records are not
  // re-decided by a later scrape.
  const automatic =
    !existing.moderatedById &&
    !existing.moderatedAt &&
    (existing.moderationStatus === "PUBLISHED" ||
      existing.moderationStatus === "PENDING_REVIEW");
  if (!automatic) return {};
  if (decision.status !== existing.moderationStatus) {
    return {
      moderationStatus: decision.status,
      moderationNote: decision.note,
    };
  }
  // Same status, new reasons: keep the review note current so admins see why
  // a vacancy is still held (not a reason from an older source setting).
  if ((decision.note || null) !== (existing.moderationNote || null)) {
    return { moderationNote: decision.note };
  }
  return {};
}

async function saveJobs(
  prisma,
  jobs,
  source,
  { archiveEmptySnapshot = false, replay = false, snapshotComplete = true } = {}
) {
  const now = new Date();
  const counts = {
    created: 0,
    updated: 0,
    heldForReview: 0,
    preservedPublished: 0,
    blocked: 0,
    supersededArchived: 0,
    crossSourceDuplicates: 0,
  };
  const ownPrecedence = sourcePolicy(source).precedence;

  const write = async (existing, job, decision) => {
    // Initial strict rollout is additive. Existing published records must
    // not be silently demoted or rewritten as unapproved machine drafts.
    // Hold the *new* candidate for review while keeping the historical job
    // unchanged until a separate, audited legacy transition is authorized.
    if (existing.moderationStatus === "PUBLISHED" &&
        decision.status === "PENDING_REVIEW") {
      counts.preservedPublished += 1;
      return;
    }
    // An administrator's corrections to a vacancy are never overwritten by a
    // later scrape of the same source page.
    if (existing.adminEditedAt) {
      counts.updated += 1;
      return;
    }
    const data = { ...job, ...moderationData(decision, existing) };
    await prisma.job.update({
      where: { id: existing.id },
      data,
      select: { id: true },
    });
    counts.updated += 1;
    if (data.moderationStatus === "REJECTED") counts.blocked += 1;
  };

  for (const candidate of jobs) {
    const decision = decidePublication(candidate, source);
    // Review reasons inform the decision only; they are not Job columns.
    // The internal listing dates belong to the admin review (lib/listing-expiry.js):
    // a repeated scrape never sets or resets them.
    const {
      reviewReasons: _reviewReasons,
      originalEvidence: _originalEvidence,
      listingStartedAt: _listingStartedAt,
      listingExpiresAt: _listingExpiresAt,
      ...job
    } = candidate;
    const existing = await findExistingJob(prisma, job, source);

    if (existing) {
      // A copy saved before a more authoritative source listed the same
      // vacancy (for example a job-board lead, once the employer's own advert
      // is collected). The authoritative listing stays; this automatically
      // managed, unpublished, unedited copy is archived. Copies an
      // administrator edited, decided on or published are left as they are.
      // (Only such copies are looked up, to keep database work small.)
      const replaceable = !existing.adminEditedAt && !existing.moderatedById &&
        !existing.moderatedAt && existing.moderationStatus !== "PUBLISHED";
      const better = replaceable ? await findCrossSourceDuplicate(prisma, job, source) : null;
      if (better && sourcePolicy(better.source).precedence < ownPrecedence) {
        await prisma.job.update({
          where: { id: existing.id },
          data: { active: false },
          select: { id: true },
        });
        counts.crossSourceDuplicates += 1;
        counts.supersededArchived += 1;
        continue;
      }
      await write(existing, job, decision);
      continue;
    }

    const duplicate = await findCrossSourceDuplicate(prisma, job, source);
    if (duplicate) {
      if (sourcePolicy(duplicate.source).precedence <= ownPrecedence) {
        // A more authoritative source already lists this vacancy.
        counts.crossSourceDuplicates += 1;
        continue;
      }
      // This source outranks the current listing: it becomes canonical.
      await write(duplicate, job, decision);
      counts.crossSourceDuplicates += 1;
      continue;
    }

    try {
      await createJobWithPositionSlug(
        prisma,
        { ...job, ...moderationData(decision, null) },
        `${source}:${job.sourceId}`
      );
      counts.created += 1;
      if (decision.status === "PENDING_REVIEW") counts.heldForReview += 1;
      if (decision.status === "REJECTED") counts.blocked += 1;
    } catch (error) {
      if (error?.code !== "P2002") throw error;

      const concurrent = await findExistingJob(prisma, job, source);
      if (!concurrent) throw error;
      await write(concurrent, job, decision);
    }
  }

  const expired = await prisma.job.updateMany({
    where: { source, active: true, ...closedListingWhere(now) },
    data: { active: false },
  });
  // Incomplete or editorially held source snapshots are not authoritative.
  // Do not use a partial verification run to archive jobs absent from it.
  // A replayed snapshot from the collection queue is older than what may be
  // live now, so it never archives jobs that are missing from it. Nor does a
  // run whose reader reports it skipped postings it could not read
  // (snapshotComplete false): a skipped posting is not a closed one.
  const sourceSnapshotVerified = !replay && snapshotComplete && jobs.length > 0 &&
    jobs.every((job) => !(job.reviewReasons || []).length) &&
    jobs.every((job) => job.originalEvidence?.verified === true);
  const missingFromSourceArchived = sourceSnapshotVerified
    ? await archiveMissingSourceJobs(
        prisma, jobs, source, { archiveEmptySnapshot }
      )
    : 0;
  const invalidTitlesArchived = await archiveGenericJobTitles(prisma);

  return {
    source,
    found: jobs.length,
    ...counts,
    archived:
      expired.count + missingFromSourceArchived + invalidTitlesArchived,
    missingFromSourceArchived,
    invalidTitlesArchived,
  };
}

module.exports = {
  archiveExpiredJobs,
  expireFeaturedJobs,
  archiveGenericJobTitles,
  archiveMissingSourceJobs,
  createPrismaClient,
  findCrossSourceDuplicate,
  findExistingJob,
  getCandidateSources,
  isGenericJobTitle,
  compareVacancies,
  saveJobs,
};
