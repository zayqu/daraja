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
      return proposal && { ...proposal, source: job.source, slug: job.slug, active: job.active, live: job.live, title: job.title, sourceUrl: job.sourceUrl };
    })
    .filter(Boolean);
}

function buildCleanupPlan(jobs) {
  const auto = [];
  const manual = [];
  for (const job of jobs) {
    const proposal = proposeCorrection(job);
    if (!proposal) continue;
    if (proposal.kind === "auto") auto.push({ ...proposal, source: job.source, slug: job.slug, active: job.active, title: job.title, sourceUrl: job.sourceUrl });
    else manual.push({ ...proposal, source: job.source, slug: job.slug, active: job.active, title: job.title, company: job.company, sourceUrl: job.sourceUrl });
  }
  return { auto, manual };
}

// Owner-approved exceptions (data/job-cleanup-overrides.json). Data only, never
// code: exclusions drop a rule's proposal for one record, renames replace a
// removal-only result with an official full name, and records set verified
// values (employer name, or an explicit closing time with its timezone).
// Every entry needs a reason; records also need evidence.
const OVERRIDE_FIELDS = new Set(["title", "company", "deadline"]);

function validateOverrides(overrides = {}) {
  const errors = [];
  const ids = /^[a-z0-9]{20,40}$/;
  for (const item of overrides.exclude || []) {
    if (!ids.test(item?.id || "")) errors.push(`exclude: bad id ${item?.id}`);
    if (!Array.isArray(item?.fields) || !item.fields.length || item.fields.some((f) => !OVERRIDE_FIELDS.has(f))) errors.push(`exclude ${item?.id}: fields must be title, company or deadline`);
    if (!squash(item?.reason)) errors.push(`exclude ${item?.id}: reason required`);
  }
  for (const item of overrides.records || []) {
    if (!ids.test(item?.id || "")) errors.push(`records: bad id ${item?.id}`);
    const set = item?.set || {};
    const keys = Object.keys(set);
    if (!keys.length || keys.some((f) => !OVERRIDE_FIELDS.has(f))) errors.push(`records ${item?.id}: set only title, company or deadline`);
    for (const f of ["title", "company"]) {
      if (f in set && (!squash(set[f]) || squash(set[f]).length > 120 || /[<>]/.test(set[f]))) errors.push(`records ${item?.id}: invalid ${f}`);
    }
    // An explicit closing time must carry its timezone; never guess one.
    if ("deadline" in set && (!/(?:Z|[+-]\d{2}:\d{2})$/.test(String(set.deadline)) || Number.isNaN(new Date(set.deadline).getTime()))) {
      errors.push(`records ${item?.id}: deadline needs an ISO time with a timezone`);
    }
    if (!/^https:\/\//.test(item?.evidence || "")) errors.push(`records ${item?.id}: https evidence link required`);
    if (!squash(item?.reason)) errors.push(`records ${item?.id}: reason required`);
  }
  for (const item of overrides.renames || []) {
    if (!["title", "company"].includes(item?.field)) errors.push("renames: field must be title or company");
    if (!squash(item?.from) || !squash(item?.to) || squash(item.to).length > 120) errors.push(`renames: from/to required (${item?.from})`);
    if (!squash(item?.reason)) errors.push(`renames ${item?.from}: reason required`);
  }
  if (errors.length) throw new Error(`Invalid cleanup overrides:\n${errors.join("\n")}`);
  return overrides;
}

// current: Map id -> { id, source, slug, active, title, company, deadline } for
// every record the overrides name (the script loads them separately).
function applyOverrides(plan, overrides, current = new Map()) {
  validateOverrides(overrides);
  const excluded = new Map((overrides.exclude || []).map((item) => [item.id, new Set(item.fields)]));
  const recordIds = new Set((overrides.records || []).map((item) => item.id));
  // A verified record replaces the rule's proposal for the fields it sets.
  const recordFields = new Map((overrides.records || []).map((item) => [item.id, Object.keys(item.set)]));
  const auto = [];
  for (const item of plan.auto) {
    const skip = [...(excluded.get(item.id) || []), ...(recordFields.get(item.id) || [])];
    const change = { ...item.change };
    for (const field of skip) delete change[field];
    const rename = (overrides.renames || []).find((r) => r.field in change && squash(item.before[r.field]) === squash(r.from));
    if (rename) change[rename.field] = squash(rename.to);
    if (!Object.keys(change).length) continue;
    const before = {};
    const after = {};
    for (const field of Object.keys(change)) {
      before[field] = item.before[field];
      after[field] = field === "deadline" ? new Date(change[field]).toISOString() : change[field];
    }
    auto.push({ ...item, change, before, after, rules: rename ? [...item.rules, "verified-canonical-name"] : item.rules });
  }
  const manual = plan.manual.filter((item) => !recordIds.has(item.id));
  for (const record of overrides.records || []) {
    const job = current.get(record.id);
    if (!job) continue; // gone since the overrides were written: nothing to do
    const change = {};
    const before = {};
    const after = {};
    for (const [field, value] of Object.entries(record.set)) {
      const next = field === "deadline" ? new Date(value) : squash(value);
      const now = field === "deadline" ? (job.deadline ? new Date(job.deadline).toISOString() : null) : job[field];
      if ((field === "deadline" ? next.toISOString() : next) === now) continue;
      change[field] = next;
      before[field] = now;
      after[field] = field === "deadline" ? next.toISOString() : next;
    }
    if (!Object.keys(change).length) continue;
    auto.push({ id: record.id, kind: "auto", rules: ["verified-override"], evidence: record.evidence, reason: record.reason, source: job.source, slug: job.slug, active: job.active, title: job.title, change, before, after });
  }
  return { auto, manual };
}

// The approved change set (owner rule, 4 Dec 2026): the owner approves the
// exact list of record/field/old/new values, identified by this fingerprint,
// not just a count. Apply recomputes the plan and refuses if it differs.
function changeSetEntries(plan) {
  const entries = [];
  for (const item of plan.auto) {
    for (const field of Object.keys(item.change)) {
      entries.push([item.id, field, item.before[field] ?? null, item.after[field] ?? null]);
    }
  }
  return entries.sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1]));
}

function changeSetFingerprint(plan) {
  return require("node:crypto").createHash("sha256").update(JSON.stringify(changeSetEntries(plan))).digest("hex");
}

function currentValue(job, field) {
  if (field === "deadline") return job.deadline ? new Date(job.deadline).toISOString() : null;
  return job[field] ?? null;
}

// Applies the approved plan in ONE transaction: if any record or original
// value changed since the dry run, nothing is written. Each change gets an
// audit record holding before/after and the change-set fingerprint, which is
// what rollbackCleanupRun() uses to restore the original values.
async function applyCleanupPlan(prisma, plan, { fingerprint = changeSetFingerprint(plan) } = {}) {
  return prisma.$transaction(async (tx) => {
    for (const item of plan.auto) {
      const current = await tx.job.findUnique({ where: { id: item.id }, select: { title: true, company: true, deadline: true } });
      if (!current) throw new Error(`Refusing to apply: job ${item.id} no longer exists. Re-run the dry run.`);
      for (const field of Object.keys(item.before)) {
        if (currentValue(current, field) !== (item.before[field] ?? null)) {
          throw new Error(`Refusing to apply: ${item.id} ${field} changed since the dry run. Re-run the dry run.`);
        }
      }
    }
    let applied = 0;
    for (const item of plan.auto) {
      await tx.job.update({ where: { id: item.id }, data: item.change, select: { id: true } });
      await tx.auditEvent.create({
        data: {
          actorUserId: null,
          action: "JOB_DATA_CORRECTED",
          entityType: "Job",
          entityId: item.id,
          metadata: {
            changeSet: fingerprint,
            rules: item.rules,
            before: item.before,
            after: item.after,
            source: item.source,
            ...(item.evidence ? { evidence: item.evidence, reason: item.reason } : {}),
          },
        },
      });
      applied += 1;
    }
    return applied;
  }, { timeout: 120000, maxWait: 20000 });
}

// Rollback: restores the original values of one applied change set. A field
// is restored only if it still holds the corrected value (a later edit wins
// and is reported). Audited as JOB_DATA_CORRECTION_REVERTED.
async function rollbackCleanupRun(prisma, fingerprint) {
  if (!/^[a-f0-9]{64}$/.test(String(fingerprint))) throw new Error("Rollback needs the 64-character change-set fingerprint.");
  const events = await prisma.auditEvent.findMany({
    where: { action: "JOB_DATA_CORRECTED", metadata: { path: ["changeSet"], equals: fingerprint } },
    select: { entityId: true, metadata: true },
  });
  const result = { restored: 0, skipped: [] };
  await prisma.$transaction(async (tx) => {
    for (const event of events) {
      const { before = {}, after = {} } = event.metadata || {};
      const current = await tx.job.findUnique({ where: { id: event.entityId }, select: { title: true, company: true, deadline: true } });
      if (!current) { result.skipped.push(`${event.entityId}: job missing`); continue; }
      const data = {};
      for (const field of Object.keys(after)) {
        if (currentValue(current, field) !== after[field]) { result.skipped.push(`${event.entityId} ${field}: edited after the cleanup`); continue; }
        data[field] = field === "deadline" ? (before[field] ? new Date(before[field]) : null) : before[field];
      }
      if (!Object.keys(data).length) continue;
      await tx.job.update({ where: { id: event.entityId }, data, select: { id: true } });
      await tx.auditEvent.create({
        data: { actorUserId: null, action: "JOB_DATA_CORRECTION_REVERTED", entityType: "Job", entityId: event.entityId, metadata: { changeSet: fingerprint, restored: data } },
      });
      result.restored += 1;
    }
  }, { timeout: 120000, maxWait: 20000 });
  return result;
}

module.exports = {
  CLEANUP_SOURCES,
  applyCleanupPlan,
  applyOverrides,
  changeSetEntries,
  changeSetFingerprint,
  rollbackCleanupRun,
  validateOverrides,
  buildCleanupPlan,
  buildDeadlinePlan,
  proposeDeadlineCorrection,
  isRemovalOnly,
  proposeCorrection,
};
