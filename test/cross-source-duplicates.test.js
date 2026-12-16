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
  assert.deepEqual(prisma.updates[0].where, { id: "fursa-row" });
  assert.equal(prisma.updates[0].data.active, false);
  assert.equal(prisma.updates[0].data.moderationStatus, "ARCHIVED", "it leaves the review queue");
  assert.match(prisma.updates[0].data.moderationNote, /listed by one-acre-fund-careers/);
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
  }
});

test("a more authoritative source's own copy is never archived by a weaker duplicate", async () => {
  const prisma = fakePrisma({ existing: { id: "official-row", source: "one-acre-fund-careers", moderationStatus: "PENDING_REVIEW" }, others: [boardRow] });
  await saveJobs(prisma, [official], "one-acre-fund-careers");
  assert.equal(prisma.updates.some((update) => update.where.id === "official-row" && update.data?.active === false), false);
});

test("without a closing day only an exact title and employer are possible duplicates, still needing evidence", async () => {
  const prisma = fakePrisma({ others: [] });
  await findCrossSourceDuplicate(prisma, { ...official, deadline: null }, "one-acre-fund-careers");
  assert.deepEqual(prisma.lookups[0].title, { equals: official.title, mode: "insensitive" });
  assert.equal(prisma.lookups[0].deadline, null);
});

// Owner review (11 Dec 2026): general pages whose parameters contain numbers
// were accepted as vacancy identity.
const { compareVacancies } = require("../scraper/lib/store");
const similar = (link) => ({ title: "Field Officer", company: "Example NGO", location: "Mwanza", description: "Field work.", sourceUrl: null, applicationUrl: link });
const GENERAL_LINKS = [
  "https://careers.example.com/auth/login?tenant=123",
  "https://careers.example.com/careers?year=2026",
  "https://careers.example.com/register?campaign=2026001",
  "https://careers.example.com/signin?org=55501&page=2",
  "https://careers.example.com/jobs?page=12",
  "https://careers.example.com/vacancies/2026",
  "https://careers.example.com/jobs/page/123",
  "https://careers.example.com/careers?utm_campaign=8812&org_id=9921",
];

test("regression: general pages with numbers in their parameters never prove a vacancy", () => {
  for (const link of GENERAL_LINKS) {
    assert.equal(compareVacancies(similar(link), similar(link)), "unknown", link);
  }
});

test("regression: such a link does not make a distinct vacancy skipped, overwritten or archived", async () => {
  for (const link of GENERAL_LINKS) {
    const incoming = { ...official, ...similar(link), source: "one-acre-fund-careers", sourceId: "x-1", deadline: DEADLINE, active: true };
    const listed = { ...boardRow, ...similar(link), id: "listed-row" };
    const prisma = fakePrisma({ others: [listed] });
    const summary = await saveJobs(prisma, [incoming], "one-acre-fund-careers");
    assert.equal(prisma.creates.length, 1, `saved separately: ${link}`);
    assert.equal(prisma.updates.length, 0, `not overwritten: ${link}`);
    assert.equal(summary.crossSourceDuplicates, 0);

    const weaker = { ...incoming, source: "fursa-tanzania", sourceId: "lead-1" };
    const authoritative = { ...listed, id: "official-row", source: "one-acre-fund-careers" };
    const second = fakePrisma({ existing: { ...boardRow, ...similar(link) }, others: [authoritative] });
    const archive = await saveJobs(second, [weaker], "fursa-tanzania");
    assert.equal(archived(second), false, `not archived: ${link}`);
    assert.equal(archive.supersededArchived, 0);
  }
});

test("supported job-link structures still identify one vacancy", () => {
  for (const [a, b] of [
    ["https://job-boards.greenhouse.io/oneacrefundtanzania/jobs/8392351", "https://job-boards.greenhouse.io/oneacrefundtanzania/jobs/8392351?gh_src=fursa"],
    ["https://boards.greenhouse.io/acme/jobs/4002607009", "https://boards.greenhouse.io/acme/jobs/4002607009"],
    ["https://acme.org/careers?gh_jid=4069740009", "https://acme.org/careers/?gh_jid=4069740009&utm_source=x"],
    ["https://worldvision.wd1.myworkdayjobs.com/WorldVisionInternational/job/Arusha-Tanzania/Wash-Finance---Project-Manager_JR54483", "https://worldvision.wd1.myworkdayjobs.com/WorldVisionInternational/job/Arusha-Tanzania/Wash-Finance---Project-Manager_JR54483"],
    ["https://jobs.smartrecruiters.com/StandardBankGroup/744000098765432", "https://jobs.smartrecruiters.com/StandardBankGroup/744000098765432?oga=true"],
    ["https://jobs.lever.co/acme/1f2e3d4c-aaaa-bbbb-cccc-1234567890ab", "https://jobs.lever.co/acme/1f2e3d4c-aaaa-bbbb-cccc-1234567890ab/apply"],
    ["https://krb-xjobs.brassring.com/TGnewUI/Search/home/HomeWithPreLoad?partnerid=30025&siteid=5750&PageType=JobDetails&jobid=2304117", "https://krb-xjobs.brassring.com/TGnewUI/Search/home/HomeWithPreLoad?PageType=JobDetails&jobid=2304117"],
    ["https://careers.crdbbank.co.tz/api/v1/requisitions/job-posts/2645", "https://careers.crdbbank.co.tz/api/v1/requisitions/job-posts/2645"],
    ["https://careers.example.org/vacancies/2026-field-officer-mwanza", "https://careers.example.org/vacancies/2026-field-officer-mwanza/"],
    ["https://careers.example.co.tz/jobs/7", "https://careers.example.co.tz/jobs/7"],
  ]) {
    assert.equal(compareVacancies(similar(a), similar(b)), "same", a);
  }
  // Different vacancies on the same structure are not the same.
  assert.equal(compareVacancies(similar("https://careers.example.co.tz/jobs/7"), similar("https://careers.example.co.tz/jobs/8")), "unknown");
  // Employer references still corroborate without any link.
  assert.equal(compareVacancies({ ...similar(null), description: "Job ID: 2304117" }, { ...similar(null), description: "Vacancy no. 2304117" }), "same");
});

// Reconciliation from the authoritative side (16 Dec 2026): the employer's
// job is refreshed, but the job board no longer lists its earlier lead, so
// the weaker-side check never runs. The authoritative refresh retires it.
const liveOfficial = { id: "official-row", source: "one-acre-fund-careers", moderationStatus: "PUBLISHED", adminEditedAt: new Date("2026-12-14"), moderatedById: "admin-1" };

test("regression: refreshing the employer's own job retires a weaker copy with evidence", async () => {
  const prisma = fakePrisma({ existing: liveOfficial, others: [boardRow] });
  const summary = await saveJobs(prisma, [official], "one-acre-fund-careers");
  const retired = prisma.updates.find((update) => update.where.id === "fursa-row");
  assert.equal(retired.data.active, false);
  assert.equal(retired.data.moderationStatus, "ARCHIVED", "it leaves the review queue");
  assert.equal(retired.data.moderatedById, undefined, "no administrator decision is recorded");
  assert.equal(prisma.updates.some((update) => update.where.id === "official-row"), false, "the published, edited job is left as it is");
  assert.equal(summary.supersededArchived, 1);
});

test("authoritative-side reconciliation keeps every protection", async () => {
  for (const [label, other] of [
    ["no evidence", { ...boardRow, applicationUrl: null, sourceUrl: null }],
    ["general page only", { ...boardRow, applicationUrl: "https://careers.example.com/auth/login?tenant=123", sourceUrl: null }],
    ["location conflict", { ...boardRow, location: "Arusha" }],
    ["edited copy", { ...boardRow, adminEditedAt: new Date("2026-12-10") }],
    ["decided copy", { ...boardRow, moderatedById: "admin-2" }],
    ["decision time only", { ...boardRow, moderatedAt: new Date("2026-12-10"), moderatedById: null }],
    ["published copy", { ...boardRow, moderationStatus: "PUBLISHED" }],
  ]) {
    const prisma = fakePrisma({ existing: liveOfficial, others: [other] });
    const summary = await saveJobs(prisma, [official], "one-acre-fund-careers");
    assert.equal(archived(prisma), false, label);
    assert.equal(summary.supersededArchived, 0, label);
  }
});

test("a weaker source refreshing its own job never retires a more authoritative copy", async () => {
  const lead = { ...official, source: "fursa-tanzania", sourceId: "fursa-x", title: boardRow.title, company: boardRow.company, location: boardRow.location, sourceUrl: boardRow.sourceUrl, applicationUrl: boardRow.applicationUrl };
  const officialPending = { ...officialRow, moderationStatus: "PENDING_REVIEW" };
  const prisma = fakePrisma({ existing: { ...boardRow, moderatedById: "admin-1" }, others: [officialPending] });
  await saveJobs(prisma, [lead], "fursa-tanzania");
  assert.equal(prisma.updates.some((update) => update.where.id === "official-row" && update.data?.active === false), false);
});

test("a takeover also retires any further weaker copies of the same vacancy", async () => {
  const second = { ...boardRow, id: "second-lead", source: "ajiraweb", sourceUrl: "https://ajiraweb.com/jobs/hr-senior-coordinator-one-acre-fund" };
  const prisma = fakePrisma({ others: [boardRow, second] });
  const summary = await saveJobs(prisma, [official], "one-acre-fund-careers");
  assert.equal(prisma.creates.length, 0);
  const takenOver = prisma.updates.find((update) => update.data?.source === "one-acre-fund-careers")?.where.id;
  const retired = prisma.updates.filter((update) => update.data?.active === false).map((update) => update.where.id);
  assert.ok(takenOver);
  assert.deepEqual(retired, [takenOver === "fursa-row" ? "second-lead" : "fursa-row"]);
  assert.equal(summary.supersededArchived, 1);
});


// 16 Dec 2026 production check: a retired copy was only made inactive, and
// the admin review queue (selected by review status) still listed it.
test("regression: a copy retired earlier but still waiting for review is archived on the next refresh", async () => {
  const retiredEarlier = { ...boardRow, active: false, moderationStatus: "PENDING_REVIEW" };
  const prisma = fakePrisma({ existing: liveOfficial, others: [retiredEarlier] });
  const summary = await saveJobs(prisma, [official], "one-acre-fund-careers");
  const update = prisma.updates.find((entry) => entry.where.id === "fursa-row");
  assert.equal(update.data.moderationStatus, "ARCHIVED");
  assert.equal(summary.supersededArchived, 1);
  assert.ok(prisma.lookups[0].OR, "the lookup includes inactive copies still waiting for review");
});

test("an inactive copy never counts as the better listing", async () => {
  const lead = { ...official, source: "fursa-tanzania", sourceId: "fursa-x", title: boardRow.title, company: boardRow.company, location: boardRow.location, sourceUrl: boardRow.sourceUrl, applicationUrl: boardRow.applicationUrl };
  const inactiveOfficial = { ...officialRow, active: false, moderationStatus: "PENDING_REVIEW" };
  const prisma = fakePrisma({ existing: boardRow, others: [inactiveOfficial] });
  const summary = await saveJobs(prisma, [lead], "fursa-tanzania");
  assert.equal(prisma.updates.some((entry) => entry.where.id === "fursa-row" && entry.data?.moderationStatus === "ARCHIVED"), false);
  assert.equal(summary.supersededArchived, 0);
});

test("employer-submitted vacancies waiting for review are never archived by a scraper", async () => {
  const submitted = { ...boardRow, id: "employer-row", source: "daraja", active: false, moderationStatus: "PENDING_REVIEW" };
  const prisma = fakePrisma({ existing: liveOfficial, others: [submitted] });
  await saveJobs(prisma, [official], "one-acre-fund-careers");
  assert.equal(prisma.updates.some((entry) => entry.where.id === "employer-row"), false);
});
