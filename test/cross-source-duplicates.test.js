const test = require("node:test");
const assert = require("node:assert/strict");
const { saveJobs, findCrossSourceDuplicate } = require("../scraper/lib/store");
const { sourcePolicy } = require("../scraper/lib/job-policy");

// Similar title, employer and closing day make two adverts POSSIBLE
// duplicates. They are treated as the same vacancy only with corroborating
// evidence (the same vacancy-specific official link or employer reference),
// and never when locations or references conflict.

const DEADLINE = new Date("2027-02-14T20:59:59.000Z");
const GREENHOUSE = "https://job-boards.greenhouse.io/oneacrefundtanzania/jobs/8392351";

// The real pair (11 Dec 2026): the employer's advert and the Fursa lead,
// whose application link is the same Greenhouse job page.
const official = {
  source: "one-acre-fund-careers",
  sourceId: "one-acre-fund-greenhouse-8392351",
  title: "Tanzania Human Resource Senior Coordinator",
  company: "One Acre Fund Tanzania",
  location: "Iringa, Tanzania",
  description: "Lead recruitment and staff relations for field teams across the region.",
  sourceUrl: GREENHOUSE,
  applicationUrl: GREENHOUSE,
  deadline: DEADLINE,
  active: true,
};
const boardRow = {
  id: "fursa-row",
  source: "fursa-tanzania",
  title: "Human Resource Senior Coordinator",
  company: "One Acre Fund",
  location: "Iringa",
  sourceUrl: "https://fursa.co.tz/job/human-resource-senior-coordinator-job-vacancy-at-one-acre-fund-iringa-tanzania-november-2026/",
  applicationUrl: `${GREENHOUSE}?gh_src=fursa`,
  description: "Discovery lead: Human Resource Senior Coordinator at One Acre Fund in Iringa.",
  moderationStatus: "PENDING_REVIEW",
  moderatedById: null,
  moderatedAt: null,
  adminEditedAt: null,
};

function fakePrisma({ existing = null, others = [] } = {}) {
  const creates = [];
  const updates = [];
  const lookups = [];
  return {
    creates,
    updates,
    lookups,
    job: {
      findFirst: async ({ where }) => (where.slug ? null : existing),
      findMany: async ({ where }) => {
        if (where.source?.not) {
          lookups.push(where);
          return others;
        }
        if (where.id?.in) return others.filter((row) => where.id.in.includes(row.id)).map(({ id, description }) => ({ id, description }));
        return [];
      },
      create: async (payload) => creates.push(payload),
      update: async (payload) => updates.push(payload),
      updateMany: async () => ({ count: 0 }),
    },
  };
}
const archived = (prisma) => prisma.updates.some((update) => update.data?.active === false);

test("the original pair is one vacancy: the same official job link corroborates it", async () => {
  assert.ok(sourcePolicy("one-acre-fund-careers").precedence < sourcePolicy("fursa-tanzania").precedence);
  const prisma = fakePrisma({ others: [boardRow] });
  const summary = await saveJobs(prisma, [official], "one-acre-fund-careers");
  assert.equal(prisma.creates.length, 0, "no second copy");
  assert.equal(prisma.updates[0].where.id, "fursa-row", "the employer's advert takes over the lead");
  assert.equal(summary.crossSourceDuplicates, 1);
});

test("regression: two Driver vacancies, same employer and day, Iringa and Arusha, stay separate", async () => {
  const arusha = { ...boardRow, id: "arusha-row", title: "Driver", company: "World Vision", location: "Arusha", applicationUrl: null, sourceUrl: null, description: "Driver based in Arusha." };
  const iringa = { ...official, sourceId: "wv-JR1", source: "world-vision-careers", title: "Driver", company: "World Vision Tanzania", location: "Iringa, Tanzania", sourceUrl: null, applicationUrl: null };
  const prisma = fakePrisma({ others: [arusha] });
  const summary = await saveJobs(prisma, [iringa], "world-vision-careers");
  assert.equal(prisma.creates.length, 1, "the Iringa vacancy is saved");
  assert.equal(prisma.updates.length, 0, "the Arusha vacancy is untouched");
  assert.equal(summary.crossSourceDuplicates, 0);
});

test("conflicting employer references keep vacancies apart, even with the same link", async () => {
  const portal = "https://careers.example.org/vacancies/2026-field-officer";
  const first = { ...official, title: "Field Officer", company: "Example NGO", location: "", applicationUrl: portal, sourceUrl: portal, description: "Ref: EX/2026/041. Field work." };
  const other = { ...boardRow, title: "Field Officer", company: "Example NGO", location: "", applicationUrl: portal, sourceUrl: null, description: "Ref: EX/2026/052. Field work." };
  const prisma = fakePrisma({ others: [other] });
  await saveJobs(prisma, [first], "one-acre-fund-careers");
  assert.equal(prisma.creates.length, 1);
  assert.equal(prisma.updates.length, 0);
});

test("a matching employer reference corroborates a possible duplicate", async () => {
  const first = { ...official, title: "Field Officer", company: "Example NGO", location: "Mwanza", sourceUrl: null, applicationUrl: null, description: "Job ID: 2304117. Field work." };
  const other = { ...boardRow, title: "Field Officer", company: "Example NGO Ltd", location: "Mwanza", sourceUrl: null, applicationUrl: null, description: "Vacancy no. 2304117" };
  const prisma = fakePrisma({ others: [other] });
  await saveJobs(prisma, [first], "one-acre-fund-careers");
  assert.equal(prisma.creates.length, 0);
  assert.equal(prisma.updates[0].where.id, other.id);
});

test("similar title, employer and day without evidence: records are preserved, not merged", async () => {
  for (const unproven of [
    { ...boardRow, applicationUrl: null, sourceUrl: null },
    { ...boardRow, applicationUrl: "https://careers.crdbbank.co.tz/auth/login", sourceUrl: null },
    { ...boardRow, applicationUrl: "mailto:jobs@oneacrefund.org", sourceUrl: null },
    { ...boardRow, applicationUrl: "https://oneacrefund.org/careers", sourceUrl: null },
  ]) {
    const prisma = fakePrisma({ others: [unproven] });
    const summary = await saveJobs(prisma, [{ ...official, sourceUrl: null, applicationUrl: null }], "one-acre-fund-careers");
    assert.equal(prisma.creates.length, 1, `kept apart: ${unproven.applicationUrl}`);
    assert.equal(prisma.updates.length, 0);
    assert.equal(summary.crossSourceDuplicates, 0);
  }
});

const lead = { ...official, source: "fursa-tanzania", sourceId: "fursa-hr-senior-coordinator", title: boardRow.title, company: boardRow.company, location: boardRow.location, sourceUrl: boardRow.sourceUrl, applicationUrl: boardRow.applicationUrl };
const officialRow = { id: "official-row", source: "one-acre-fund-careers", title: official.title, company: official.company, location: official.location, sourceUrl: GREENHOUSE, applicationUrl: GREENHOUSE, description: official.description, moderationStatus: "PENDING_REVIEW" };

test("a weaker copy with evidence is archived by its own source's next run", async () => {
  const prisma = fakePrisma({ existing: boardRow, others: [officialRow] });
  const summary = await saveJobs(prisma, [lead], "fursa-tanzania");
  assert.deepEqual(prisma.updates[0], { where: { id: "fursa-row" }, data: { active: false }, select: { id: true } });
  assert.equal(prisma.updates.length, 1);
  assert.equal(summary.supersededArchived, 1);
});

test("a weaker copy without evidence is not archived", async () => {
  const prisma = fakePrisma({ existing: boardRow, others: [{ ...officialRow, sourceUrl: null, applicationUrl: null }] });
  const summary = await saveJobs(prisma, [{ ...lead, applicationUrl: null, sourceUrl: null }], "fursa-tanzania");
  assert.equal(archived(prisma), false);
  assert.equal(summary.supersededArchived, 0);
});

test("regression: every recorded administrator decision protects a copy, including moderatedAt alone", async () => {
  for (const kept of [
    { ...boardRow, adminEditedAt: new Date("2026-12-10") },
    { ...boardRow, moderatedById: "admin-1" },
    { ...boardRow, moderatedAt: new Date("2026-12-10"), moderatedById: null },
    { ...boardRow, moderationStatus: "PUBLISHED" },
  ]) {
    const prisma = fakePrisma({ existing: kept, others: [officialRow] });
    const summary = await saveJobs(prisma, [lead], "fursa-tanzania");
    assert.equal(archived(prisma), false);
    assert.equal(summary.supersededArchived, 0);
    assert.equal(prisma.lookups.length, 0, "not even looked up");
  }
});

test("a more authoritative source's own copy is never archived by a weaker duplicate", async () => {
  const prisma = fakePrisma({ existing: { id: "official-row", source: "one-acre-fund-careers", moderationStatus: "PENDING_REVIEW" }, others: [boardRow] });
  const summary = await saveJobs(prisma, [official], "one-acre-fund-careers");
  assert.equal(summary.supersededArchived, 0);
  assert.equal(archived(prisma), false);
});

test("without a closing day only an exact title and employer are possible duplicates, still needing evidence", async () => {
  const prisma = fakePrisma({ others: [] });
  await findCrossSourceDuplicate(prisma, { ...official, deadline: null }, "one-acre-fund-careers");
  assert.deepEqual(prisma.lookups[0].title, { equals: official.title, mode: "insensitive" });
  assert.equal(prisma.lookups[0].deadline, null);
});
