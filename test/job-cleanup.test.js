const test = require("node:test");
const assert = require("node:assert/strict");
const { buildCleanupPlan, isRemovalOnly, proposeCorrection, applyCleanupPlan } = require("../scraper/lib/job-cleanup.js");
const { companyFromArticleTitle } = require("../scraper/sources/ajiraweb.js");

const job = (source, title, company, extra = {}) => ({ id: `${source}-${title}`, source, title, company, ...extra });

test("Production examples get removal-only corrections", () => {
  const cases = [
    [job("career-options-africa-tanzania", "Legal Officer", "SimplePay Capital Limited November"), { company: "SimplePay Capital Limited" }],
    [job("career-options-africa-tanzania", "Community Feedback Assistant", "WFP November 2026 at World Food Programme (WFP)"), { company: "World Food Programme (WFP)" }],
    [job("career-options-africa-tanzania", "Retail Branch Manager", "Trident Retail Operations Ltd at Trident Retail Operations Limited"), { company: "Trident Retail Operations Ltd" }],
    [job("career-options-africa-tanzania", "Inventory and Store Manager job in Finance", "Ako Group Limited –"), { title: "Inventory and Store Manager", company: "Ako Group Limited" }],
    [job("ajiraweb", "Mechanic Helper – 7 Posts", "AKSHAR Mining Services Limited x11Vacancies August 2026"), { company: "AKSHAR Mining Services Limited" }],
    [job("ajiraweb", "ICT Officer – 3 Positions", "NCAA Volunteer Opportunities 2026: 36 Positions for Graduates and Young Tanzanians"), { company: "NCAA" }],
    [job("ajiraweb", "Pilot", "Precision Air 20 Pilot"), { company: "Precision Air" }],
  ];
  for (const [input, change] of cases) {
    const proposal = proposeCorrection(input);
    assert.equal(proposal?.kind, "auto", input.company);
    assert.deepEqual(proposal.change, change);
    assert.deepEqual(proposal.before, { title: input.title, company: input.company });
  }
});

test("Unfixable records are listed for a person, never guessed", () => {
  const manual = [
    job("ajiraweb", "Deadline", "Precision Air 20 Pilot"),
    job("career-options-africa-tanzania", "Chief Executive Officer", "al culture: Foster a culture of accountability, teamwork"),
    job("career-options-africa-tanzania", "Prequalification of Suppliers", "profile describing core business, years of operation, staffing, facilities, equipment"),
    job("career-options-africa-tanzania", "Apply for Job", "Career Options Africa Group"),
  ];
  for (const input of manual) assert.equal(proposeCorrection(input)?.kind, "manual", input.title);
});

test("Clean records, other sources and dangling words are left alone", () => {
  assert.equal(proposeCorrection(job("career-options-africa-tanzania", "Driver", "CRDB Bank Plc")), null);
  assert.equal(proposeCorrection(job("fursa-tanzania", "Driver", "SimplePay Capital Limited November")), null);
  assert.equal(proposeCorrection(job("career-options-africa-tanzania", "Sous Chef and Butler Job in Rwanda", "Career Options Africa Group")), null);
  assert.equal(isRemovalOnly("Apply for Job", "Apply for"), false);
  assert.equal(isRemovalOnly("Acme Ltd", "Acme Limited"), false);
  assert.equal(isRemovalOnly("Acme Ltd November", "Acme Ltd"), true);
});

test("Corrections are idempotent", () => {
  const first = proposeCorrection(job("ajiraweb", "Driver", "AKSHAR Mining Services Limited x11Vacancies August 2026"));
  assert.equal(proposeCorrection(job("ajiraweb", "Driver", first.after.company)), null);
  assert.equal(companyFromArticleTitle("CRDB Bank Vacancies October 2026"), "CRDB Bank");
});

test("Applying touches only title/company, audits each change and skips records that changed", async () => {
  const rows = {
    a: { title: "Legal Officer", company: "SimplePay Capital Limited November" },
    b: { title: "Driver", company: "Precision Air 20 Pilot" },
  };
  const plan = buildCleanupPlan([
    { id: "a", source: "career-options-africa-tanzania", slug: "legal-officer", active: true, ...rows.a },
    { id: "b", source: "ajiraweb", slug: "driver", active: false, ...rows.b },
  ]);
  rows.b = { title: "Driver", company: "Precision Air Limited" }; // edited since the dry run
  const updates = [];
  const audits = [];
  const tx = {
    job: {
      findUnique: async ({ where }) => rows[where.id],
      update: async ({ where, data }) => { updates.push({ id: where.id, data }); return {}; },
    },
    auditEvent: { create: async ({ data }) => { audits.push(data); } },
  };
  const applied = await applyCleanupPlan({ $transaction: (fn) => fn(tx) }, plan);
  assert.equal(applied, 1);
  assert.deepEqual(updates, [{ id: "a", data: { company: "SimplePay Capital Limited" } }]);
  assert.equal(audits[0].action, "JOB_DATA_CORRECTED");
  assert.deepEqual(audits[0].metadata.before, { title: "Legal Officer", company: "SimplePay Capital Limited November" });
});

test("Date-only deadlines saved as 23:59:59 UTC move to 23:59:59 Tanzania time; stated times and admin edits stay", () => {
  const { proposeDeadlineCorrection } = require("../scraper/lib/job-cleanup.js");
  const fixed = proposeDeadlineCorrection({ id: "a", deadline: new Date("2026-12-04T23:59:59.000Z") });
  assert.equal(fixed.after.deadline, "2026-12-04T20:59:59.000Z");
  assert.deepEqual(fixed.before, { deadline: "2026-12-04T23:59:59.000Z" });
  assert.equal(proposeDeadlineCorrection({ id: "b", deadline: new Date("2026-12-04T14:00:00.000Z") }), null, "stated time kept");
  assert.equal(proposeDeadlineCorrection({ id: "c", deadline: new Date("2026-12-04T20:59:59.000Z") }), null, "already right: idempotent");
  assert.equal(proposeDeadlineCorrection({ id: "d", deadline: new Date("2026-12-04T23:59:59.000Z"), adminEditedAt: new Date() }), null, "admin edit kept");
});

test("Applying a deadline correction skips a record whose deadline changed since the dry run", async () => {
  const { applyCleanupPlan, buildDeadlinePlan } = require("../scraper/lib/job-cleanup.js");
  const plan = { auto: buildDeadlinePlan([
    { id: "a", source: "fursa-tanzania", deadline: new Date("2026-12-04T23:59:59.000Z") },
    { id: "b", source: "fursa-tanzania", deadline: new Date("2026-12-07T23:59:59.000Z") },
  ]) };
  const rows = { a: { title: "x", company: "y", deadline: new Date("2026-12-04T23:59:59.000Z") }, b: { title: "x", company: "y", deadline: new Date("2026-12-09T20:59:59.000Z") } };
  const updates = [];
  const tx = {
    job: { findUnique: async ({ where }) => rows[where.id], update: async ({ where, data }) => { updates.push({ id: where.id, data }); } },
    auditEvent: { create: async () => {} },
  };
  assert.equal(await applyCleanupPlan({ $transaction: (fn) => fn(tx) }, plan), 1);
  assert.equal(updates[0].id, "a");
  assert.equal(updates[0].data.deadline.toISOString(), "2026-12-04T20:59:59.000Z");
});
