const test = require("node:test");
const assert = require("node:assert/strict");
const { saveJobs, sameVacancy, findCrossSourceDuplicate } = require("../scraper/lib/store");
const { sourcePolicy } = require("../scraper/lib/job-policy");

// The case found on 11 Dec 2026: the employer's own advert (Greenhouse) and
// a job-board lead (Fursa) for the same vacancy were saved twice.
const DEADLINE = new Date("2027-02-14T20:59:59.000Z");
const official = {
  source: "one-acre-fund-careers",
  sourceId: "one-acre-fund-greenhouse-8392351",
  title: "Tanzania Human Resource Senior Coordinator",
  company: "One Acre Fund Tanzania",
  description: "Lead recruitment and staff relations for field teams across the region.",
  deadline: DEADLINE,
  active: true,
};
const boardRow = {
  id: "fursa-row",
  source: "fursa-tanzania",
  title: "Human Resource Senior Coordinator",
  company: "One Acre Fund",
  moderationStatus: "PENDING_REVIEW",
  moderatedById: null,
  adminEditedAt: null,
};

function fakePrisma({ existing = null, others = [] } = {}) {
  const creates = [];
  const updates = [];
  const queries = [];
  return {
    creates,
    updates,
    queries,
    job: {
      findFirst: async ({ where }) => (where.slug ? null : existing),
      findMany: async ({ where }) => {
        queries.push(where);
        return where.source?.not ? others : [];
      },
      create: async (payload) => creates.push(payload),
      update: async (payload) => updates.push(payload),
      updateMany: async () => ({ count: 0 }),
    },
  };
}

test("the same vacancy is recognised across country words, company endings and 'at <employer>'", () => {
  assert.ok(sourcePolicy("one-acre-fund-careers").precedence < sourcePolicy("fursa-tanzania").precedence);
  assert.ok(sameVacancy(official, boardRow), "the original failure");
  assert.ok(sameVacancy({ title: "Accountant at CRDB Bank Plc", company: "CRDB Bank" }, { title: "Accountant", company: "CRDB Bank PLC" }));
  assert.ok(sameVacancy({ title: "Driver (Dar es Salaam)", company: "World Vision Tanzania" }, { title: "Driver – Dar es Salaam", company: "World Vision" }));
  // Different position, different employer, another country or no employer: not the same.
  assert.equal(sameVacancy(official, { ...boardRow, title: "Human Resource Coordinator" }), false);
  assert.equal(sameVacancy(official, { ...boardRow, company: "One Acre Bank" }), false);
  assert.equal(sameVacancy({ title: "Kenya HR Coordinator", company: "Acme" }, { title: "HR Coordinator", company: "Acme" }), false);
  assert.equal(sameVacancy({ title: "Driver", company: "" }, { title: "Driver", company: "" }), false);
});

test("the employer's own advert takes over the job-board lead instead of being saved twice", async () => {
  const prisma = fakePrisma({ others: [boardRow] });
  const summary = await saveJobs(prisma, [official], "one-acre-fund-careers");
  assert.equal(prisma.creates.length, 0, "no second copy");
  assert.equal(prisma.updates[0].where.id, "fursa-row");
  assert.equal(prisma.updates[0].data.source, "one-acre-fund-careers");
  assert.equal(summary.crossSourceDuplicates, 1);
});

test("a copy saved before the authoritative advert existed is archived by its own source's next run", async () => {
  const lead = { ...official, source: "fursa-tanzania", sourceId: "fursa-hr-senior-coordinator", title: boardRow.title, company: boardRow.company };
  const officialRow = { id: "official-row", source: "one-acre-fund-careers", title: official.title, company: official.company, moderationStatus: "PENDING_REVIEW" };
  const prisma = fakePrisma({ existing: boardRow, others: [officialRow] });
  const summary = await saveJobs(prisma, [lead], "fursa-tanzania");
  assert.deepEqual(prisma.updates[0], { where: { id: "fursa-row" }, data: { active: false }, select: { id: true } });
  assert.equal(prisma.updates.length, 1, "the lead is not refreshed as well");
  assert.equal(summary.supersededArchived, 1);
  assert.equal(summary.crossSourceDuplicates, 1);
});

test("copies an administrator edited, decided on or published are never archived this way", async () => {
  const lead = { ...official, source: "fursa-tanzania", sourceId: "fursa-hr-senior-coordinator", title: boardRow.title, company: boardRow.company };
  const officialRow = { id: "official-row", source: "one-acre-fund-careers", title: official.title, company: official.company, moderationStatus: "PENDING_REVIEW" };
  for (const kept of [
    { ...boardRow, adminEditedAt: new Date("2026-12-10") },
    { ...boardRow, moderatedById: "admin-1" },
    { ...boardRow, moderationStatus: "PUBLISHED" },
  ]) {
    const prisma = fakePrisma({ existing: kept, others: [officialRow] });
    const summary = await saveJobs(prisma, [lead], "fursa-tanzania");
    assert.equal(summary.supersededArchived, 0);
    assert.equal(prisma.updates.some((update) => update.data?.active === false), false);
    assert.equal(prisma.queries.filter((where) => where.source?.not).length, 0, "no duplicate lookup for copies that are kept anyway");
  }
});

test("a more authoritative source's own copy is not archived by a weaker duplicate", async () => {
  const prisma = fakePrisma({ existing: { id: "official-row", source: "one-acre-fund-careers", moderationStatus: "PENDING_REVIEW" }, others: [boardRow] });
  const summary = await saveJobs(prisma, [official], "one-acre-fund-careers");
  assert.equal(summary.supersededArchived, 0);
  assert.notDeepEqual(prisma.updates[0]?.data, { active: false });
});

test("without a closing day, only an exact title and employer match counts (unchanged)", async () => {
  const prisma = fakePrisma({ others: [] });
  await findCrossSourceDuplicate(prisma, { ...official, deadline: null }, "one-acre-fund-careers");
  assert.deepEqual(prisma.queries[0].title, { equals: official.title, mode: "insensitive" });
  assert.equal(prisma.queries[0].deadline, null);
});
