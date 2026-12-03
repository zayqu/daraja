// Evidence-backed corrections for job titles and employer names that older
// scraper versions saved with extraction noise (owner approval, 3 Dec 2026).
//
// Rules only REMOVE text that the current, fixed extractors would also remove
// from the same source text; they never invent words. Anything that cannot be
// fixed that way (a title that is only "Deadline", description text in the
// employer field) is listed for a person to check against the original page.
// Slugs, deadlines, descriptions, application links and source fields are
// never touched.
const { cleanEmployerName, cleanPositionTitle } = require("../sources/verified-agency");
const { companyFromArticleTitle } = require("../sources/ajiraweb");

const VERIFIED_AGENCY_SOURCES = new Set([
  "empower-tanzania",
  "shugulika-tanzania",
  "career-options-africa-tanzania",
  "cvpeople-tanzania",
  "qsourcing-tanzania",
  "ekazi-exact-manpower",
]);

const CLEANUP_SOURCES = ["ajiraweb", ...VERIFIED_AGENCY_SOURCES];

function squash(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

// A correction is trusted only when it is the old value with words removed.
function isRemovalOnly(before, after) {
  const a = squash(before).toLowerCase();
  const b = squash(after).toLowerCase();
  if (!b || b.length < 2 || b === a) return false;
  // Never leave a dangling word ("Apply for Job" -> "Apply for").
  if (/\b(?:for|at|in|of|and|the|to|with)$/i.test(b)) return false;
  const words = b.split(" ");
  let index = 0;
  for (const word of a.split(" ")) {
    if (index < words.length && word.replace(/[^\p{L}\p{N}()&.]/gu, "") === words[index].replace(/[^\p{L}\p{N}()&.]/gu, "")) index += 1;
  }
  return index === words.length;
}

function needsManualCheck(job) {
  const reasons = [];
  if (/^(?:deadline|closing date|position|title)\s*:?\s*$/i.test(squash(job.title))) {
    reasons.push("Title is a form label, not a job title");
  }
  if (/^apply(?:\s+for)?(?:\s+(?:this|the|a))?(?:\s+job)?$/i.test(squash(job.title))) {
    reasons.push("Title is a button label, not a job title");
  }
  if (/:/.test(job.company) || squash(job.company).length > 70) {
    reasons.push("Employer field holds description text");
  }
  if (/^(?:al|ional|ment)\b/i.test(squash(job.company))) {
    reasons.push("Employer field starts mid-word");
  }
  return reasons;
}

function proposeCorrection(job) {
  let title = squash(job.title);
  let company = squash(job.company);
  const rules = [];

  if (VERIFIED_AGENCY_SOURCES.has(job.source)) {
    const nextCompany = cleanEmployerName(company);
    if (isRemovalOnly(company, nextCompany)) {
      company = nextCompany;
      rules.push("employer-noise");
    }
    const nextTitle = cleanPositionTitle(title);
    if (isRemovalOnly(title, nextTitle)) {
      title = nextTitle;
      rules.push("title-noise");
    }
  } else if (job.source === "ajiraweb") {
    const nextCompany = companyFromArticleTitle(company);
    if (isRemovalOnly(company, nextCompany)) {
      company = nextCompany;
      rules.push("employer-from-article-title");
    }
  }

  // Judge what is left after the safe removals.
  const manual = needsManualCheck({ title, company });
  if (manual.length) return { id: job.id, kind: "manual", reasons: manual };
  if (!rules.length) return null;
  const change = {};
  if (title !== squash(job.title)) change.title = title;
  if (company !== squash(job.company)) change.company = company;
  if (!Object.keys(change).length) return null;
  return {
    id: job.id,
    kind: "auto",
    rules,
    before: { title: job.title, company: job.company },
    after: { title: change.title ?? job.title, company: change.company ?? job.company },
    change,
  };
}

// Deadline time zone (3 Dec 2026): old scraper versions saved a date-only
// closing day as 23:59:59 UTC, which is 02:59 the next day in Tanzania. That
// exact time only comes from date-only parsing, so the employer's day is the
// UTC date and the correct value is 23:59:59 Tanzania time (3 hours earlier).
// Records an admin edited keep their date.
function proposeDeadlineCorrection(job) {
  if (!job?.deadline || job.adminEditedAt) return null;
  const deadline = new Date(job.deadline);
  if (deadline.getUTCHours() !== 23 || deadline.getUTCMinutes() !== 59 || deadline.getUTCSeconds() !== 59 || deadline.getUTCMilliseconds() !== 0) return null;
  const corrected = new Date(deadline.getTime() - 3 * 60 * 60 * 1000);
  return {
    id: job.id,
    kind: "auto",
    rules: ["deadline-tanzania-end-of-day"],
    before: { deadline: deadline.toISOString() },
    after: { deadline: corrected.toISOString() },
    change: { deadline: corrected },
  };
}

function buildDeadlinePlan(jobs) {
  return jobs
    .map((job) => {
      const proposal = proposeDeadlineCorrection(job);
      return proposal && { ...proposal, source: job.source, slug: job.slug, active: job.active, live: job.live, title: job.title };
    })
    .filter(Boolean);
}

function buildCleanupPlan(jobs) {
  const auto = [];
  const manual = [];
  for (const job of jobs) {
    const proposal = proposeCorrection(job);
    if (!proposal) continue;
    if (proposal.kind === "auto") auto.push({ ...proposal, source: job.source, slug: job.slug, active: job.active });
    else manual.push({ ...proposal, source: job.source, slug: job.slug, active: job.active, title: job.title, company: job.company, sourceUrl: job.sourceUrl });
  }
  return { auto, manual };
}

// Applies the plan one job at a time: only title/company change, each with an
// audit entry holding the before and after values. Re-running finds nothing.
async function applyCleanupPlan(prisma, plan) {
  let applied = 0;
  for (const item of plan.auto) {
    await prisma.$transaction(async (tx) => {
      const current = await tx.job.findUnique({ where: { id: item.id }, select: { title: true, company: true, deadline: true } });
      if (!current) return;
      // Skip anything changed since the dry run.
      for (const [field, value] of Object.entries(item.before)) {
        const now = field === "deadline" ? current.deadline?.toISOString() : current[field];
        if (now !== value) return;
      }
      await tx.job.update({ where: { id: item.id }, data: item.change, select: { id: true } });
      await tx.auditEvent.create({
        data: {
          actorUserId: null,
          action: "JOB_DATA_CORRECTED",
          entityType: "Job",
          entityId: item.id,
          metadata: { rules: item.rules, before: item.before, after: item.after, source: item.source },
        },
      });
      applied += 1;
    });
  }
  return applied;
}

module.exports = {
  CLEANUP_SOURCES,
  applyCleanupPlan,
  buildCleanupPlan,
  buildDeadlinePlan,
  proposeDeadlineCorrection,
  isRemovalOnly,
  proposeCorrection,
};
