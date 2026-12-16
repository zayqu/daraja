const test = require("node:test");
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const path = require("node:path");

const {
  decidePublication,
  feeSignal,
  sourcePolicy,
} = require("../scraper/lib/job-policy");
const { saveJobs } = require("../scraper/lib/store");

test("fee requests are detected in English and Swahili", () => {
  for (const text of [
    "Successful candidates will pay a medical fee of Tsh 50,000",
    "Applicants must pay registration fee before interview",
    "Application fee: Tsh 10,000",
    "Tuma Tsh 20,000 kwa M-Pesa namba 0712",
    "Ada ya maombi ni shilingi 10,000",
    "Tuma pesa kiasi cha 20,000",
  ]) {
    assert.ok(feeSignal(text), text);
  }
});

test("fee disclaimers and job duties about fees are not blocked", () => {
  for (const text of [
    "We do not charge any application fee",
    "NOTE: No application fee is required at any stage",
    "Applicants are not required to pay application fee",
    "Hakuna ada ya maombi",
    "Salary: TZS 1,200,000 per month",
    "Ensure collection of loan processing fees",
    "Manage processing of customer payments via M-Pesa",
    "Process customer transfers of 1,000,000 daily",
  ]) {
    assert.equal(feeSignal(text), null, text);
  }
});

test("only approved sources publish automatically", () => {
  assert.equal(sourcePolicy("ajira").autoPublish, true);
  assert.equal(sourcePolicy("zoom-tanzania-jobs").autoPublish, false);
  assert.equal(sourcePolicy("unknown-blog").autoPublish, false);

  assert.equal(decidePublication({ title: "Accountant" }, "ajira").status, "PUBLISHED");
  assert.equal(
    decidePublication({ title: "Accountant" }, "zoom-tanzania-jobs").status,
    "PENDING_REVIEW"
  );
  assert.equal(
    decidePublication(
      { title: "Driver", applicationUrl: "https://wa.me/255700000000" },
      "ajira"
    ).status,
    "PENDING_REVIEW"
  );
  const blocked = decidePublication(
    { title: "Cashier", description: "Applicants must pay registration fee." },
    "ajira"
  );
  assert.equal(blocked.status, "REJECTED");
  assert.match(blocked.note, /asks candidates to pay/);
});

test("source precedence follows the job source policy order", () => {
  assert.ok(sourcePolicy("daraja").precedence < sourcePolicy("ajira").precedence);
  assert.ok(sourcePolicy("ajira").precedence < sourcePolicy("nmb-bank-careers").precedence);
  assert.ok(
    sourcePolicy("nmb-bank-careers").precedence < sourcePolicy("empower-tanzania").precedence
  );
  assert.ok(sourcePolicy("empower-tanzania").precedence < sourcePolicy("ajiraweb").precedence);
});

function fakePrisma({ existing = null, duplicates = [] } = {}) {
  const creates = [];
  const updates = [];
  return {
    creates,
    updates,
    job: {
      findFirst: async ({ where }) => (where.slug ? null : existing),
      findMany: async ({ where }) => (where.source?.not ? duplicates : []),
      create: async (payload) => creates.push(payload),
      update: async (payload) => updates.push(payload),
      updateMany: async () => ({ count: 0 }),
    },
  };
}

const vacancy = {
  source: "ajiraweb",
  sourceId: "credit-analyst-1",
  title: "Credit Analyst",
  company: "Akiba Commercial Bank",
  applicationUrl: "https://careers.akibabank.co.tz/vacancies/4512",
  description: "Assess credit applications.",
  deadline: new Date("2099-07-31T23:59:59.000Z"),
  active: true,
};

test("new vacancies are stored with the publication decision", async () => {
  const prisma = fakePrisma();
  const summary = await saveJobs(
    prisma,
    [vacancy, { ...vacancy, sourceId: "fee-1", title: "Teller", description: "Application fee: Tsh 10,000" }],
    "ajiraweb"
  );
  assert.equal(prisma.creates[0].data.moderationStatus, "PUBLISHED");
  assert.equal(prisma.creates[1].data.moderationStatus, "REJECTED");
  assert.equal(summary.blocked, 1);
});

test("a less authoritative copy of a listed vacancy is not duplicated", async () => {
  const prisma = fakePrisma({
    duplicates: [{ id: "nmb-row", source: "nmb-bank-careers", moderationStatus: "PUBLISHED", title: vacancy.title, company: vacancy.company, applicationUrl: vacancy.applicationUrl }],
  });
  const summary = await saveJobs(prisma, [vacancy], "ajiraweb");
  assert.equal(prisma.creates.length, 0);
  assert.equal(prisma.updates.length, 0);
  assert.equal(summary.crossSourceDuplicates, 1);
});

test("a more authoritative source takes over an existing listing", async () => {
  const prisma = fakePrisma({
    duplicates: [{ id: "board-row", source: "ajiraweb", moderationStatus: "PUBLISHED", title: vacancy.title, company: vacancy.company, applicationUrl: vacancy.applicationUrl }],
  });
  const official = { ...vacancy, source: "nmb-bank-careers", sourceId: "nmb-credit-analyst" };
  const summary = await saveJobs(prisma, [official], "nmb-bank-careers");
  assert.equal(prisma.creates.length, 0);
  assert.equal(prisma.updates[0].where.id, "board-row");
  assert.equal(prisma.updates[0].data.source, "nmb-bank-careers");
  assert.equal(summary.crossSourceDuplicates, 1);
});

test("administrator decisions are never overwritten by a scraper refresh", async () => {
  const prisma = fakePrisma({
    existing: { id: "row", source: "ajiraweb", moderationStatus: "PUBLISHED", moderatedById: "admin" },
  });
  await saveJobs(
    prisma,
    [{ ...vacancy, description: "Applicants must pay registration fee." }],
    "ajiraweb"
  );
  assert.equal(Object.hasOwn(prisma.updates[0].data, "moderationStatus"), false);

  const auto = fakePrisma({
    existing: { id: "row", source: "ajiraweb", moderationStatus: "PUBLISHED", moderatedById: null },
  });
  await saveJobs(
    auto,
    [{ ...vacancy, description: "Applicants must pay registration fee." }],
    "ajiraweb"
  );
  assert.equal(auto.updates[0].data.moderationStatus, "REJECTED");
});

test("administrators see the vacancy review queue", async () => {
  const page = await readFile(path.join(__dirname, "..", "app", "admin", "page.js"), "utf8");
  const queue = await readFile(
    path.join(__dirname, "..", "components", "AdminJobReviewQueue.js"),
    "utf8"
  );
  assert.match(page, /where: reviewQueueWhere\(\)/);
  assert.match(page, /<AdminJobReviewQueue/);
  assert.match(queue, /\/api\/admin\/jobs\/\$\{job\.id\}\/moderate/);
  assert.match(queue, /!reason\.trim\(\)/);
});

test("review reasons from ingestion hold a vacancy and are never written as columns", async () => {
  const prisma = fakePrisma();
  const summary = await saveJobs(
    prisma,
    [{ ...vacancy, reviewReasons: ["the employer application link did not show this vacancy"] }],
    "ajiraweb"
  );
  const created = prisma.creates[0].data;
  assert.equal(created.moderationStatus, "PENDING_REVIEW");
  assert.match(created.moderationNote, /employer application link/);
  assert.equal(Object.hasOwn(created, "reviewReasons"), false);
  assert.equal(summary.heldForReview, 1);
});

test("existing published jobs are preserved while new strict drafts wait for review", async () => {
  const broken = fakePrisma({
    existing: { id: "row", source: "ajiraweb", moderationStatus: "PUBLISHED", moderatedById: null },
  });
  const held = await saveJobs(
    broken,
    [{ ...vacancy, reviewReasons: ["the employer application link did not show this vacancy"] }],
    "ajiraweb"
  );
  assert.equal(broken.updates.length, 0);
  assert.equal(held.preservedPublished, 1);
  assert.equal(held.heldForReview, 0);

  const fixed = fakePrisma({
    existing: { id: "row", source: "ajiraweb", moderationStatus: "PENDING_REVIEW", moderatedById: null },
  });
  await saveJobs(fixed, [vacancy], "ajiraweb");
  assert.equal(fixed.updates[0].data.moderationStatus, "PUBLISHED");

  const decided = fakePrisma({
    existing: { id: "row", source: "ajiraweb", moderationStatus: "PENDING_REVIEW", moderatedById: "admin" },
  });
  await saveJobs(decided, [vacancy], "ajiraweb");
  assert.equal(Object.hasOwn(decided.updates[0].data, "moderationStatus"), false);
});

test("partial verification never archives unmatched published source jobs", async () => {
  const prisma = fakePrisma();
  const attempted = [];
  prisma.job.updateMany = async (payload) => {
    attempted.push(payload);
    return { count: 0 };
  };
  const summary = await saveJobs(
    prisma,
    [{ ...vacancy, reviewReasons: ["editorial draft requires approval"] }],
    "ajiraweb"
  );
  assert.equal(summary.missingFromSourceArchived, 0);
  assert.equal(attempted.some((payload) =>
    payload.where?.source === "ajiraweb" &&
    payload.where?.sourceId?.notIn
  ), false);
});

test("field-label titles are blocked before publication", () => {
  const { decidePublication, isFieldLabelTitle } = require("../scraper/lib/job-policy");
  assert.equal(isFieldLabelTitle("Employer"), true);
  assert.equal(isFieldLabelTitle("Deadline:"), true);
  assert.equal(isFieldLabelTitle("Sales Executive"), false);
  const decision = decidePublication({ title: "Employer", description: "" }, "ajiraweb");
  assert.equal(decision.status, "REJECTED");
  assert.match(decision.note, /field label/);
  for (const title of ["Application Email", "Employment Type", "Industry", "Job Location", "Total", "Deadline"]) {
    assert.equal(isFieldLabelTitle(title), true, title);
    assert.equal(decidePublication({ title }, "ajiraweb").status, "REJECTED", title);
  }
});

test("a vacancy an administrator edited is never overwritten by a scrape", async () => {
  const prisma = fakePrisma({
    existing: {
      id: "row",
      source: "ajiraweb",
      moderationStatus: "PUBLISHED",
      moderatedById: "admin",
      adminEditedAt: new Date("2026-10-21T08:00:00Z"),
    },
  });
  const summary = await saveJobs(prisma, [{ ...vacancy, title: "Employer" }], "ajiraweb");
  assert.equal(prisma.updates.length, 0);
  assert.equal(summary.updated, 1);
});

// Automatic publication hotfix (10 Dec 2026, D-046).
const { prepareVerifiedVacancies } = require("../scraper/lib/verified-publication");
const { configurePolicy } = require("../scraper/lib/job-policy");

const verifiedCandidate = {
  sourceId: "officer-7",
  title: "Credit Officer",
  company: "Example Bank Tanzania",
  location: "Dar es Salaam",
  description: "Job Purpose\nAssess credit requests for small businesses and prepare recommendations.\nResponsibilities\nReview applications and monitor repayments across the branch portfolio.",
  deadline: new Date("2099-07-31T20:59:59.000Z"),
  sourceUrl: "https://careers.example.co.tz/jobs/7",
  applicationUrl: "https://careers.example.co.tz/apply/7",
  originalEvidence: { verified: true, deadlineVerified: true, originalUrl: "https://careers.example.co.tz/jobs/7" },
  active: true,
};

function withSources(sources, fn) {
  configurePolicy({ sources });
  return Promise.resolve(fn()).finally(() =>
    configurePolicy({ sources: require("../scraper/lib/source-settings").getSourceCatalog() }));
}

test("a verified vacancy from a source approved for automatic publication is published", () =>
  withSources([{ id: "bank-careers", adapter: "bank", publishPolicy: { autoPublish: true } }], async () => {
    const prisma = fakePrisma();
    const { jobs } = prepareVerifiedVacancies([verifiedCandidate]);
    await saveJobs(prisma, jobs, "bank-careers");
    assert.equal(prisma.creates[0].data.moderationStatus, "PUBLISHED");
    assert.equal(prisma.creates[0].data.moderationNote, null);
  }));

test("the same vacancy from a source without automatic publication goes to review with the reason", () =>
  withSources([{ id: "bank-careers", adapter: "bank", publishPolicy: { autoPublish: false } }], async () => {
    const prisma = fakePrisma();
    const { jobs } = prepareVerifiedVacancies([verifiedCandidate]);
    await saveJobs(prisma, jobs, "bank-careers");
    assert.equal(prisma.creates[0].data.moderationStatus, "PENDING_REVIEW");
    assert.match(prisma.creates[0].data.moderationNote, /not been approved for automatic publication/);
  }));

test("discovery leads, missing deadlines and expired vacancies stay in review even when the source auto-publishes", () =>
  withSources([{ id: "board", adapter: "discovery-feed", publishPolicy: { autoPublish: true } }], async () => {
    for (const [candidate, reason] of [
      [{ ...verifiedCandidate, reviewReasons: ["secondary discovery lead; original employer notice and editorial content require administrator verification"] }, /secondary discovery lead/],
      [{ ...verifiedCandidate, deadline: null }, /no valid closing date/],
      [{ ...verifiedCandidate, deadline: new Date("2020-01-01T20:59:59Z") }, /closing date has passed/],
      [{ ...verifiedCandidate, originalEvidence: { verified: false } }, /not been verified at the original source/],
    ]) {
      const prisma = fakePrisma();
      const { jobs } = prepareVerifiedVacancies([candidate]);
      await saveJobs(prisma, jobs, "board");
      assert.equal(prisma.creates[0].data.moderationStatus, "PENDING_REVIEW");
      assert.match(prisma.creates[0].data.moderationNote, reason);
    }
  }));

test("a previously held automatic vacancy is published when re-collected and now eligible", () =>
  withSources([{ id: "bank-careers", adapter: "bank", publishPolicy: { autoPublish: true } }], async () => {
    const prisma = fakePrisma({ existing: { id: "j1", source: "bank-careers", moderationStatus: "PENDING_REVIEW", moderatedById: null, moderatedAt: null, moderationNote: "Needs review: editorial draft requires human fact-checking and originality approval before publication." } });
    const { jobs } = prepareVerifiedVacancies([verifiedCandidate]);
    await saveJobs(prisma, jobs, "bank-careers");
    assert.equal(prisma.updates[0].data.moderationStatus, "PUBLISHED");
  }));

test("a vacancy a person returned to review is not re-published by a later scrape", () =>
  withSources([{ id: "bank-careers", adapter: "bank", publishPolicy: { autoPublish: true } }], async () => {
    const prisma = fakePrisma({ existing: { id: "j2", source: "bank-careers", moderationStatus: "PENDING_REVIEW", moderatedById: null, moderatedAt: new Date("2026-12-09T10:00:00Z"), moderationNote: "RETURNED TO REVIEW (owner approval)" } });
    const { jobs } = prepareVerifiedVacancies([verifiedCandidate]);
    await saveJobs(prisma, jobs, "bank-careers");
    assert.equal(prisma.updates[0].data.moderationStatus, undefined);
    assert.equal(prisma.updates[0].data.moderationNote, undefined);
  }));

test("a held vacancy's review note is refreshed when its reasons change", () =>
  withSources([{ id: "board", adapter: "discovery-feed", publishPolicy: { autoPublish: true } }], async () => {
    const prisma = fakePrisma({ existing: { id: "j3", source: "board", moderationStatus: "PENDING_REVIEW", moderatedById: null, moderatedAt: null, moderationNote: "Needs review: source has not been approved for automatic publication." } });
    const { jobs } = prepareVerifiedVacancies([{ ...verifiedCandidate, deadline: null }]);
    await saveJobs(prisma, jobs, "board");
    assert.equal(prisma.updates[0].data.moderationStatus, undefined);
    assert.match(prisma.updates[0].data.moderationNote, /no valid closing date/);
    assert.doesNotMatch(prisma.updates[0].data.moderationNote, /not been approved/);
  }));

test("a published vacancy from a more authoritative source is not duplicated by an auto-published copy", () =>
  withSources([{ id: "bank-careers", adapter: "bank", publishPolicy: { autoPublish: true } }, { id: "ajira", adapter: "ajira", publishPolicy: { autoPublish: true } }], async () => {
    const prisma = fakePrisma({ duplicates: [{ id: "gov", source: "ajira", moderationStatus: "PUBLISHED", title: verifiedCandidate.title, company: verifiedCandidate.company, sourceUrl: verifiedCandidate.sourceUrl }] });
    const { jobs } = prepareVerifiedVacancies([verifiedCandidate]);
    const summary = await saveJobs(prisma, jobs, "bank-careers");
    assert.equal(prisma.creates.length, 0);
    assert.equal(summary.crossSourceDuplicates, 1);
  }));

test("the admin review queue leaves out vacancies whose official deadline has passed", async () => {
  const queue = await readFile(path.join(__dirname, "..", "lib", "admin-queue.js"), "utf8");
  // Past an official deadline, or (no deadline) past the 14-day listing window
  // in which the publish step still accepts it (lib/listing-expiry.js).
  assert.match(queue, /moderationStatus: "PENDING_REVIEW", \.\.\.reviewOpenWhere\(now\)/);
  assert.match(queue, /moderationStatus: "PENDING_REVIEW", \.\.\.reviewClosedWhere\(now\)/);
  const jobsPage = await readFile(path.join(__dirname, "..", "app", "admin", "jobs", "page.js"), "utf8");
  assert.match(jobsPage, /if \(status === "PENDING_REVIEW"\) return reviewQueueWhere\(\)/);
  assert.match(jobsPage, /if \(status === "closed"\) return closedJobsWhere\(\)/);
});
