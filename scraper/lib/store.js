const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");
const { createJobWithPositionSlug } = require("../../lib/job-slug");
const { decidePublication, sourceCollection, sourcePolicy } = require("./job-policy");
const { closedListingWhere, reviewClosedWhere } = require("../../lib/listing-expiry");

// Open jobs whose time is up: a published listing past its deadline or
// listing expiry, or a vacancy in review past its deadline or its 14-day
// listing window (it can no longer be published without a deadline).
function expiredWhere(now) {
  return {
    active: true,
    OR: [
      ...closedListingWhere(now).OR,
      { moderationStatus: "PENDING_REVIEW", ...reviewClosedWhere(now) },
    ],
  };
}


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

// Closes the matching active jobs. A closed job that is still awaiting review
// and that no administrator has touched is archived with a note, so it leaves
// the "Needs review" queue (which lists pending jobs whether active or not).
// Jobs an administrator edited or decided only become inactive: their
// moderation status stays the administrator's.
async function closeJobs(prisma, where, note) {
  const untouchedPending = await prisma.job.updateMany({
    where: {
      ...where,
      active: true,
      moderationStatus: "PENDING_REVIEW",
      adminEditedAt: null,
      moderatedById: null,
      moderatedAt: null,
    },
    data: { active: false, moderationStatus: "ARCHIVED", moderationNote: note },
  });
  const rest = await prisma.job.updateMany({
    where: { ...where, active: true },
    data: { active: false },
  });
  return untouchedPending.count + rest.count;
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
  return closeJobs(
    prisma,
    { id: { in: invalidIds } },
    "Archived automatically: the title is a generic vacancy heading, not one job."
  );
}

async function archiveExpiredJobs(prisma, now = new Date()) {
  const result = await prisma.job.updateMany({
    // Official deadline passed, or (no official deadline) the internal
    // listing expiry passed. Archived jobs keep their public URL as "closed".
    where: expiredWhere(now),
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

  const note = "Archived automatically: the employer no longer lists this vacancy.";
  if (!currentSourceIds.length) {
    if (!archiveEmptySnapshot) return 0;
    return closeJobs(prisma, { source }, note);
  }

  return closeJobs(prisma, { source, sourceId: { notIn: currentSourceIds } }, note);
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
const POSSIBLE_SELECT = { ...EXISTING_SELECT, title: true, company: true, location: true, sourceUrl: true, applicationUrl: true, active: true };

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

// Links that identify one vacancy. Identity is accepted only where a
// supported job-link structure gives a value its meaning; numbers elsewhere
// (organisation IDs, years, page or campaign numbers, tenants) are ignored.
// Sign-in, authentication and registration pages never identify a vacancy,
// and an email address never does (one inbox serves many vacancies).
//   Greenhouse   <board host>/<board>/jobs/<id>, or ?gh_jid=<id> on any host
//   Workday      <tenant>.wdN.myworkdayjobs.com/.../job/.../<slug>_<req>
//   SmartRecruiters jobs.smartrecruiters.com/<company>/<id>
//   Lever        jobs.lever.co/<company>/<uuid>
//   BrassRing    *.brassring.com ... ?jobid=<id>
//   Generic      a job segment (job, jobs, vacancy, vacancies, job-posts,
//                posting(s), position(s), opening(s), requisition(s), advert(s))
//                followed by an identifier: a non-year number, a code with
//                digits (JR54412, 5103BR) or a slug of 3+ words.
const ACCESS_SEGMENT = /^(?:auth|oauth|sso|login|log-in|logon|signin|sign-in|signup|sign-up|register|registration|account|accounts|session|sessions)$/i;
const JOB_SEGMENT = /^(?:job|jobs|vacancy|vacancies|job-posts?|job-postings?|postings?|positions?|openings?|requisitions?|adverts?)$/i;
const YEAR = /^(?:19|20)\d{2}$/;
function identifier(segment) {
  const value = String(segment || "").toLowerCase();
  if (/^\d+$/.test(value)) return YEAR.test(value) ? null : value;
  if (/^[a-z0-9]+$/.test(value) && /\d/.test(value) && /[a-z]/.test(value) && value.length >= 4) return value;
  if (value.split("-").filter((word) => /[a-z]/.test(word)).length >= 3) return value;
  return null;
}
function specificLink(value) {
  let url;
  try {
    url = new URL(String(value || ""));
  } catch {
    return null;
  }
  if (!/^https?:$/.test(url.protocol)) return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const segments = url.pathname.split("/").filter(Boolean).map((part) => decodeURIComponent(part));
  if (segments.some((part) => ACCESS_SEGMENT.test(part))) return null;
  const param = (name) => {
    for (const [key, val] of url.searchParams) if (key.toLowerCase() === name) return val;
    return null;
  };

  const ghJid = param("gh_jid");
  if (ghJid && /^\d+$/.test(ghJid)) return `greenhouse:${ghJid}`;
  if (/^(?:job-boards|boards)\.greenhouse\.io$/.test(host)) {
    const index = segments.findIndex((part) => part.toLowerCase() === "jobs");
    const id = index > 0 ? segments[index + 1] : null;
    return id && /^\d+$/.test(id) ? `greenhouse:${id}` : null;
  }
  if (/^[a-z0-9-]+\.wd\d{1,3}\.myworkdayjobs\.com$/.test(host)) {
    const index = segments.findIndex((part) => part.toLowerCase() === "job");
    const slug = index >= 0 ? segments[segments.length - 1] : null;
    const req = slug && slug.match(/_([A-Za-z0-9-]*\d[A-Za-z0-9-]*)$/);
    return req ? `workday:${host}:${req[1].toUpperCase()}` : null;
  }
  if (host === "jobs.smartrecruiters.com") {
    return segments.length >= 2 && /^\d{6,}$/.test(segments[1]) ? `smartrecruiters:${segments[1]}` : null;
  }
  if (host === "jobs.lever.co") {
    return segments.length >= 2 && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(segments[1])
      ? `lever:${segments[1].toLowerCase()}` : null;
  }
  if (host.endsWith(".brassring.com")) {
    const jobId = param("jobid");
    return jobId && /^\d+$/.test(jobId) ? `brassring:${host}:${jobId}` : null;
  }
  for (let index = 0; index < segments.length - 1; index += 1) {
    if (!JOB_SEGMENT.test(segments[index])) continue;
    const next = segments[index + 1];
    if (/^(?:page|p|search|list|category|categories|tag|tags)$/i.test(next)) return null;
    const id = identifier(next);
    if (id) return `${host}/${segments.slice(0, index + 1).join("/").toLowerCase()}/${id}`;
  }
  return null;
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
// includeRetired: also return copies an earlier run made inactive while they
// still wait for review, so they can be moved out of the review queue.
async function findSameVacancyListings(prisma, job, source, { includeRetired = false } = {}) {
  if (typeof prisma?.job?.findMany !== "function") return [];
  const day = sameDayRange(job.deadline);
  const found = await prisma.job.findMany({
    where: {
      source: { not: source },
      ...(includeRetired
        ? { OR: [{ active: true }, { active: false, moderationStatus: "PENDING_REVIEW" }] }
        : { active: true }),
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
  if (!possible.length) return [];
  const texts = await prisma.job.findMany({
    where: { id: { in: possible.map((candidate) => candidate.id) } },
    select: { id: true, description: true },
  });
  const descriptions = new Map((Array.isArray(texts) ? texts : []).map((row) => [row.id, row.description]));
  return possible.filter((candidate) =>
    compareVacancies({ ...candidate, description: descriptions.get(candidate.id) ?? candidate.description }, job) === "same");
}

// The most authoritative listing of the same vacancy, or null.
async function findCrossSourceDuplicate(prisma, job, source) {
  const candidates = await findSameVacancyListings(prisma, job, source);
  if (!candidates.length) return null;
  return candidates.reduce((best, candidate) =>
    sourcePolicy(candidate.source).precedence < sourcePolicy(best.source).precedence
      ? candidate
      : best
  );
}

// A retired copy leaves the site and the review queue: it is archived with
// a note saying which source lists the vacancy. No administrator decision is
// recorded (moderatedById and moderatedAt stay empty).
function retiredData(byListing) {
  return {
    active: false,
    moderationStatus: "ARCHIVED",
    moderationNote: `Archived automatically: the same vacancy is listed by ${byListing} (same official link or employer reference).`,
  };
}

// A copy may be archived automatically only if no administrator has edited
// it, decided on it (moderatedById or moderatedAt) or published it.
function automaticallyReplaceable(record) {
  return Boolean(record) && !record.adminEditedAt && !record.moderatedById &&
    !record.moderatedAt && record.moderationStatus !== "PUBLISHED";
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
  {
    archiveEmptySnapshot = false,
    replay = false,
    snapshotComplete = true,
    completeSnapshot = false,
  } = {}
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

  const retireWeakerCopies = async (listings, keepId) => {
    for (const listing of listings) {
      if (listing.id === keepId) continue;
      if (sourcePolicy(listing.source).precedence <= ownPrecedence) continue;
      if (!automaticallyReplaceable(listing)) continue;
      await prisma.job.update({
        where: { id: listing.id },
        data: retiredData(source),
        select: { id: true },
      });
      counts.supersededArchived += 1;
    }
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
      const replaceable = automaticallyReplaceable(existing);
      const listings = await findSameVacancyListings(prisma, job, source, { includeRetired: true });
      const better = replaceable
        ? listings.find((listing) => listing.active !== false && sourcePolicy(listing.source).precedence < ownPrecedence)
        : null;
      if (better) {
        await prisma.job.update({
          where: { id: existing.id },
          data: retiredData(better.source),
          select: { id: true },
        });
        counts.crossSourceDuplicates += 1;
        counts.supersededArchived += 1;
        continue;
      }
      await write(existing, job, decision);
      // Reconciliation from the authoritative side: weaker copies of the same
      // vacancy (with evidence) are retired when this source refreshes its
      // own job, even if the weaker source no longer lists them.
      await retireWeakerCopies(listings, existing.id);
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
      await retireWeakerCopies(await findSameVacancyListings(prisma, job, source, { includeRetired: true }), duplicate.id);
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
    where: { source, ...expiredWhere(now) },
    data: { active: false },
  });
  // Incomplete or editorially held source snapshots are not authoritative.
  // Do not use a partial verification run to archive jobs absent from it.
  // A replayed snapshot from the collection queue is older than what may be
  // live now, so it never archives jobs that are missing from it. Nor does a
  // run whose reader reports it skipped postings it could not read
  // (snapshotComplete false): a skipped posting is not a closed one.
  // A platform reader that read every advert on the employer's own board
  // (completeSnapshot true) is authoritative even when some adverts are held
  // for review: a held advert is still listed, so it is not closed, and an
  // advert the employer removed is closed. Other readers (ordinary websites,
  // which may be capped) still need every job verified and unheld.
  // A complete list with no advert means the employer lists none now (a
  // reader that cannot read the board throws instead), so its jobs close.
  const sourceSnapshotVerified = !replay && snapshotComplete && (
    completeSnapshot === true || (
      jobs.length > 0 &&
      jobs.every((job) => !(job.reviewReasons || []).length) &&
      jobs.every((job) => job.originalEvidence?.verified === true)
    )
  );
  const missingFromSourceArchived = sourceSnapshotVerified
    ? await archiveMissingSourceJobs(
        prisma, jobs, source, { archiveEmptySnapshot: archiveEmptySnapshot || completeSnapshot === true }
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
  closeJobs,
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
