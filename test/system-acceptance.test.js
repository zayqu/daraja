// System-level acceptance: the full vacancy lifecycle across the supported
// source types, run through the real readers, verification, classification,
// duplicate handling, save step, expiry and the admin queue rules, against an
// in-memory database (test/helpers/memory-prisma.cjs). Nothing is fetched
// from the network and no real database is touched.
//
// Sources (configured exactly as in the catalogue unless stated):
//   Greenhouse       one-acre-fund-careers   (real board shapes, 11 Dec 2026)
//   Workday          world-vision-careers    (real API shapes, 11 Dec 2026)
//   SmartRecruiters  standardbank-tanzania   (automatic publication on)
//   Website reader   an admin-style recruiter site (verified-agency)
//   Discovery feed   fursa-tanzania          (job-board leads)

const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { createMemoryPrisma, matches } = require("./helpers/memory-prisma.cjs");
const { saveJobs, archiveExpiredJobs } = require("../scraper/lib/store");
const { prepareVerifiedVacancies } = require("../scraper/lib/verified-publication");
const { saveOptions, deniedHttpStatus } = require("../scraper/run");
const { getSourceCatalog } = require("../scraper/lib/source-settings");
const { openListingWhere, listableWhere } = require("../lib/listing-expiry");
const greenhouse = require("../scraper/sources/platforms/greenhouse");
const workday = require("../scraper/sources/platforms/workday");
const smartrecruiters = require("../scraper/sources/platforms/smartrecruiters");
const { collectVerifiedAgencyJobs } = require("../scraper/sources/verified-agency");
const { collectDiscoveryFeedJobs } = require("../scraper/sources/discovery-feed");

const catalogue = Object.fromEntries(getSourceCatalog().map((source) => [source.id, source]));
const response = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
  text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  headers: new Headers({ "content-type": typeof body === "string" ? "text/html" : "application/json" }),
});

// ---- Admin and public views (mirrors lib/admin-queue.js and app/admin/jobs/page.js) ----
const views = (now) => ({
  needsReview: { moderationStatus: "PENDING_REVIEW", OR: [{ deadline: null }, { deadline: { gte: now } }] },
  live: { moderationStatus: "PUBLISHED", active: true },
  closed: { OR: [{ moderationStatus: "PUBLISHED", active: false }, { moderationStatus: "PENDING_REVIEW", deadline: { lt: now } }] },
  archived: { moderationStatus: "ARCHIVED" },
  publicListing: { moderationStatus: "PUBLISHED", active: true, AND: [openListingWhere(now), listableWhere()] },
});
function whereIs(row, now = new Date()) {
  return Object.entries(views(now)).filter(([, where]) => matches(row, where)).map(([name]) => name);
}

test("the admin view definitions used here match the application's own", () => {
  const queue = readFileSync(path.join(__dirname, "..", "lib", "admin-queue.js"), "utf8");
  assert.match(queue, /moderationStatus: "PENDING_REVIEW",\s*OR: \[\{ deadline: null \}, \{ deadline: \{ gte: now \} \}\]/);
  assert.match(queue, /\{ moderationStatus: "PUBLISHED", active: false \},\s*\{ moderationStatus: "PENDING_REVIEW", deadline: \{ lt: now \} \}/);
  const page = readFileSync(path.join(__dirname, "..", "app", "admin", "jobs", "page.js"), "utf8");
  assert.match(page, /status === "live"\) return \{ moderationStatus: "PUBLISHED", active: true \}/);
  assert.match(page, /\["REJECTED", "ARCHIVED", "DRAFT"\]\.includes\(status\)\) return \{ moderationStatus: status \}/);
});

// ---- One scheduled run for one source, as scraper/run.js does it ----
async function runSource(prisma, source, collect, now = new Date()) {
  await archiveExpiredJobs(prisma, now);
  try {
    const jobs = await collect();
    const prepared = prepareVerifiedVacancies(jobs, now);
    const summary = await saveJobs(prisma, prepared.jobs, source.id, saveOptions(jobs.health));
    return { summary, health: jobs.health || null, held: prepared.held.length };
  } catch (error) {
    const denied = deniedHttpStatus(source.id, error);
    return denied ? { denied } : { failure: error.message };
  }
}

// ---- Source fixtures: a mutable "employer site" per source ----
const FAR = "2099-02-14";
function greenhouseSite() {
  const site = {
    postings: [
      { id: 8392351, title: "Tanzania Human Resource Senior Coordinator", company_name: "One Acre Fund - Tanzania", location: { name: "Iringa, Tanzania" }, offices: [{ name: "Tanzania", location: null }], absolute_url: "https://job-boards.greenhouse.io/oneacrefundtanzania/jobs/8392351", metadata: [{ name: "Employment Type", value: "Permanent" }], content: "&lt;h3&gt;About One Acre Fund&lt;/h3&gt;&lt;p&gt;We supply smallholder farmers with financing and training across the southern highlands, working with field officers in every district.&lt;/p&gt;&lt;h3&gt;Responsibilities&lt;/h3&gt;&lt;ul&gt;&lt;li&gt;Coordinate recruitment for field teams&lt;/li&gt;&lt;li&gt;Advise managers on staff relations&lt;/li&gt;&lt;/ul&gt;&lt;h3&gt;Application Deadline&lt;/h3&gt;&lt;p&gt;14 February 2099 Please note that we hire on a rolling basis&lt;/p&gt;" },
      { id: 8392400, title: "Field Officer", company_name: "One Acre Fund - Tanzania", location: { name: "Njombe, Tanzania" }, offices: [], absolute_url: "https://job-boards.greenhouse.io/oneacrefundtanzania/jobs/8392400", metadata: [{ name: "Employment Type", value: "Fixed-term" }], content: "&lt;p&gt;Support farmer groups in Njombe with training visits, repayment follow-up and weekly reporting to the district team lead.&lt;/p&gt;&lt;p&gt;Closing date: 20 March 2099&lt;/p&gt;" },
      { id: 8098350, title: "Burundi People Division Lead (Fixed-Term)", company_name: "One Acre Fund - Tanzania", location: { name: "{{Fill In}}" }, offices: [{ name: "Muramvya", location: "Muramvya, Burundi" }], absolute_url: "https://job-boards.greenhouse.io/oneacrefundtanzania/jobs/8098350", content: "&lt;p&gt;To be updated&lt;/p&gt;" },
    ],
    status: 200,
  };
  site.collect = () => greenhouse.collectGreenhouseJobs(catalogue["one-acre-fund-careers"], { fetchFn: async () => response(site.status === 200 ? { jobs: site.postings } : {}, site.status) });
  return site;
}

// A full employer advert, as World Vision publishes them: long enough that the
// editorial draft keeps substantial original phrasing, so every job is held
// for an originality review (what production saw on 11 Dec 2026).
const LONG_ADVERT = "<h3>Purpose of the position</h3><p>The position holder will provide technical leadership for the water, sanitation and hygiene portfolio across the northern zone programmes and districts.</p><h3>Major responsibilities</h3><ul>" +
  ["Coordinate the planning, implementation, monitoring and reporting of all project activities in the assigned districts", "Prepare accurate monthly, quarterly and annual financial and narrative reports for donors and the national office", "Build strong working relationships with local government authorities, community leaders and implementing partners", "Ensure that all project procurement follows the approved policies, procedures and donor compliance requirements"].map((item) => `<li>${item}</li>`).join("") +
  "</ul><h3>Qualifications</h3><ul><li>Bachelor degree in finance, accounting, economics, project management or a related field from a recognised university</li><li>At least five years of progressive experience managing donor funded development projects in Tanzania</li></ul>";

function workdaySite() {
  const SITE = "https://worldvision.wd1.myworkdayjobs.com/WorldVisionInternational";
  const detail = (ref, title, location, endDate) => ({
    jobPostingInfo: { title, jobReqId: ref, jobDescription: LONG_ADVERT, location, country: { descriptor: "Tanzania" }, timeType: "Full time", endDate, posted: true, canApply: true, externalUrl: `${SITE}/job/${ref}/${title.replace(/\W+/g, "-")}_${ref}` },
    hiringOrganization: { name: "WV Tanzania" },
  });
  const site = {
    details: [detail("JR54412", "Driver", "Dar es Salaam, Tanzania, United Republic Of", "2099-12-15"), detail("JR54483", "Wash Finance - Project Manager", "Arusha, Tanzania", "2099-12-18")],
    status: 200,
  };
  site.collect = () => workday.collectWorkdayJobs(catalogue["world-vision-careers"], {
    fetchFn: async (url, init = {}) => {
      if (site.status !== 200) return response({}, site.status);
      if (url.endsWith("/jobs")) {
        const body = JSON.parse(init.body);
        if (!body.appliedFacets.locationCountry) return response({ total: 100, facets: [{ facetParameter: "locationMainGroup", values: [{ facetParameter: "locationCountry", values: [{ descriptor: "Tanzania", id: "TZ" }] }] }], jobPostings: [] });
        return response({ total: site.details.length, jobPostings: site.details.map((d) => ({ externalPath: `/job/${d.jobPostingInfo.jobReqId}/x_${d.jobPostingInfo.jobReqId}` })) });
      }
      const ref = url.match(/_([A-Z0-9]+)$/)[1];
      return response(site.details.find((d) => d.jobPostingInfo.jobReqId === ref) || { jobPostingInfo: null });
    },
  });
  return site;
}

function smartRecruitersSite() {
  const source = catalogue["standardbank-tanzania"];
  const root = smartrecruiters.apiRoot(source.platform.company);
  const posting = (id, name) => ({
    id, name, active: true, location: { country: "tz", city: "Dar es Salaam" },
    postingUrl: `https://jobs.smartrecruiters.com/StandardBankGroup/${id}`, applyUrl: `https://jobs.smartrecruiters.com/StandardBankGroup/${id}?oga=true`,
    validThrough: "2099-05-30T20:59:59.000Z", typeOfEmployment: { label: "Full-time" },
    jobAd: { sections: { jobDescription: { text: "<p>Serve personal banking customers, open accounts and resolve service requests at the branch counter every day.</p>" }, qualifications: { text: "<p>Diploma in banking or business.</p>" } } },
    company: { logoUrl: "https://c.smartrecruiters.com/logo.png" },
  });
  const site = { postings: [posting("744000001", "Relationship Officer"), posting("744000002", "Teller")], status: 200 };
  site.collect = () => smartrecruiters.collectSmartRecruitersJobs(source, {
    fetchFn: async (url) => {
      if (site.status !== 200) return response({}, site.status);
      if (url.startsWith(`${root}?`)) return response({ content: site.postings, totalFound: site.postings.length });
      return response(site.postings.find((p) => url.endsWith(`/${p.id}`)));
    },
  });
  return site;
}

function websiteSite() {
  const source = {
    id: "example-agency", name: "Example Agency Tanzania", url: "https://jobs.example.co.tz/jobs", adapter: "verified-agency",
    recruiterName: "Example Agency Tanzania", countryFilter: "Tanzania", requireDeadline: true, detailPageIsApplication: true, defaultLocation: "Tanzania",
    discovery: { mode: "listing", listingPages: ["https://jobs.example.co.tz/jobs"], allowedHosts: ["jobs.example.co.tz"], detailPathPattern: "^/jobs/\\d+$", maxJobs: 20, concurrency: 2 },
  };
  const detailHtml = (id, title) => `<html><body><script type="application/ld+json">{"@type":"JobPosting","identifier":{"value":"job-${id}"},"title":"${title}","description":"<p>Lead the team, plan weekly work, keep records and report to the operations manager on progress.</p>","employmentType":"FULL_TIME","validThrough":"2099-12-31","hiringOrganization":{"name":"Example Manufacturing Ltd"},"jobLocation":{"address":{"addressLocality":"Dar es Salaam","addressCountry":"Tanzania"}}}</script><a href="/apply/${id}">Apply now</a></body></html>`;
  const site = { ids: [["42", "Finance Manager"], ["43", "Machine Operator"]], status: 200 };
  site.source = source;
  site.collect = () => collectVerifiedAgencyJobs(source, {
    render: null,
    fetchFn: async (url) => {
      if (site.status !== 200) return response("", site.status);
      if (url.replace(/\/$/, "") === "https://jobs.example.co.tz/jobs") return response(`<html><body>${site.ids.map(([id, t]) => `<a href="/jobs/${id}">${t} Dar es Salaam Tanzania</a>`).join("")}</body></html>`);
      const id = url.match(/\/jobs\/(\d+)/)?.[1];
      const found = site.ids.find(([value]) => value === id);
      return found ? response(detailHtml(found[0], found[1])) : response("", 404);
    },
  });
  return site;
}

function feedSite() {
  const source = catalogue["fursa-tanzania"];
  const item = (slug, title, company, location, link) => `<item><title>${title} Job Vacancy at ${company}</title><link>https://fursa.co.tz/job/${slug}/</link><job_listing:company>${company}</job_listing:company><job_listing:location>${location}</job_listing:location><job_listing:job_type>Full Time</job_listing:job_type><content:encoded><![CDATA[<p>Application Deadline: 14th February 2099</p><a href="${link}">Apply</a>]]></content:encoded></item>`;
  const site = {
    items: [item("human-resource-senior-coordinator-job-vacancy-at-one-acre-fund-iringa", "Human Resource Senior Coordinator", "One Acre Fund", "Iringa, Tanzania", "https://job-boards.greenhouse.io/oneacrefundtanzania/jobs/8392351")],
    status: 200,
  };
  site.collect = () => collectDiscoveryFeedJobs(source, {
    fetchFn: async () => (site.status === 200 ? response(`<rss xmlns:job_listing="https://wpjobmanager.com" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel>${site.items.join("")}</channel></rss>`) : response("", site.status)),
  });
  return site;
}

const SITES = {
  greenhouse: { make: greenhouseSite, source: () => catalogue["one-acre-fund-careers"], snapshot: true },
  workday: { make: workdaySite, source: () => catalogue["world-vision-careers"], snapshot: true },
  smartrecruiters: { make: smartRecruitersSite, source: () => catalogue["standardbank-tanzania"], snapshot: true },
  website: { make: websiteSite, source: (site) => site.source, snapshot: false },
  feed: { make: feedSite, source: () => catalogue["fursa-tanzania"], snapshot: false },
};

function removeOne(kind, site) {
  if (kind === "greenhouse") site.postings = site.postings.filter((p) => p.id !== 8392400);
  if (kind === "workday") site.details = site.details.slice(0, 1);
  if (kind === "smartrecruiters") site.postings = site.postings.slice(0, 1);
  if (kind === "website") site.ids = site.ids.slice(0, 1);
  if (kind === "feed") site.items = [];
}
function breakOne(kind, site) {
  if (kind === "greenhouse") site.postings = site.postings.map((p, index) => (index === 0 ? { ...p, title: "" } : p));
  if (kind === "workday") site.details = site.details.map((d, index) => (index === 0 ? { ...d, jobPostingInfo: { ...d.jobPostingInfo, externalUrl: "https://elsewhere.example.com/job" } } : d));
  if (kind === "smartrecruiters") site.postings = site.postings.map((p, index) => (index === 0 ? { ...p, applyUrl: "https://elsewhere.example.com/apply" } : p));
}

// ---- The lifecycle, per source type ----
for (const [kind, config] of Object.entries(SITES)) {
  test(`lifecycle (${kind}): collect, refresh, admin decision, removal, unreadable run, refusal, deadline`, async (t) => {
    const prisma = createMemoryPrisma();
    const site = config.make();
    const source = config.source(site);

    // 1. First collection: every saved job is in exactly one admin view.
    const first = await runSource(prisma, source, site.collect);
    assert.ok(!first.failure, first.failure);
    const saved = prisma.rows.length;
    if (kind === "workday") assert.ok(first.held >= 1, "World Vision adverts are held for originality review, as in production");
    assert.ok(saved >= 1, "jobs were saved");
    for (const row of prisma.rows) {
      const where = whereIs(row).filter((view) => view !== "publicListing");
      assert.equal(where.length, 1, `${row.title} appears in exactly one admin view: ${where}`);
      assert.ok(row.title && row.company && row.category, `${row.title}: title, employer and category are set`);
    }

    // 2. Identical refresh: no new rows.
    await runSource(prisma, source, site.collect);
    assert.equal(prisma.rows.length, saved, "a refresh adds no duplicates");

    // 3. An administrator edits and publishes one job; a refresh keeps it.
    const decided = prisma.rows[0];
    Object.assign(decided, { title: `${decided.title} (edited)`, adminEditedAt: new Date(), moderatedAt: new Date(), moderatedById: "admin-1", moderationStatus: "PUBLISHED", active: true });
    await runSource(prisma, source, site.collect);
    assert.match(decided.title, /\(edited\)$/, "admin edit preserved");
    assert.equal(decided.moderationStatus, "PUBLISHED", "admin decision preserved");

    // 4. The employer removes a posting.
    const before = prisma.rows.map((row) => ({ id: row.id, sourceId: row.sourceId }));
    removeOne(kind, site);
    const removal = await runSource(prisma, source, site.collect);
    assert.ok(!removal.failure, removal.failure);
    const stillListed = new Set((await site.collect()).map((job) => job.sourceId));
    const gone = prisma.rows.filter((row) => before.some((b) => b.id === row.id) && !stillListed.has(row.sourceId));
    await t.test(`${kind}: a removed posting leaves Live and Needs review`, () => {
      if (!config.snapshot) {
        // Sources that cannot list every open vacancy close only by deadline.
        assert.ok(gone.every((row) => row.active === true || whereIs(row).includes("closed") || whereIs(row).includes("archived")));
        return;
      }
      assert.ok(gone.length >= 1, "the removal was seen");
      for (const row of gone) {
        const where = whereIs(row);
        if (row.moderationStatus !== "PUBLISHED") assert.match(row.moderationNote || "", /employer no longer lists/, `${row.title} carries the reason`);
        assert.ok(!where.includes("live"), `${row.title} is not Live after removal (${where})`);
        assert.ok(!where.includes("needsReview"), `${row.title} is not in Needs review after removal (${where})`);
      }
    });

    // 5. A run where one posting cannot be read closes nothing.
    if (["greenhouse", "workday", "smartrecruiters"].includes(kind)) {
      const activeBefore = prisma.rows.filter((row) => row.active).length;
      breakOne(kind, site);
      const partial = await runSource(prisma, source, site.collect);
      assert.equal(partial.health?.incompleteSnapshot, true, "the run is marked incomplete");
      assert.equal(prisma.rows.filter((row) => row.active).length, activeBefore, "nothing closed by an incomplete run");
    }

    // 6. A refused run keeps everything (configured refusals are warnings).
    const activeBefore = prisma.rows.filter((row) => row.active).length;
    site.status = kind === "workday" ? 429 : 503;
    const refused = await runSource(prisma, source, site.collect);
    assert.ok(refused.denied || refused.failure, "the refusal is reported");
    if (kind === "workday") assert.equal(refused.denied, 429, "World Vision 429 is a warning, not a failure");
    assert.equal(prisma.rows.filter((row) => row.active).length, activeBefore, "a refused run closes nothing");

    // 7. The closing date passes: the job leaves Live, Needs review and public listings.
    const later = new Date("2100-01-01T00:00:00Z");
    await archiveExpiredJobs(prisma, later);
    for (const row of prisma.rows.filter((entry) => entry.deadline)) {
      const where = whereIs(row, later);
      assert.ok(!where.includes("live") && !where.includes("needsReview") && !where.includes("publicListing"), `${row.title} closed after its deadline (${where})`);
    }
  });
}

// ---- Across sources: duplicates and reconciliation ----
test("cross-source: a job-board lead and the employer's advert become one listing, with evidence", async () => {
  const prisma = createMemoryPrisma();
  const fursa = feedSite();
  const oaf = greenhouseSite();
  await runSource(prisma, catalogue["fursa-tanzania"], fursa.collect);
  const lead = prisma.rows.find((row) => row.source === "fursa-tanzania");
  assert.ok(lead, "the lead is saved");
  await runSource(prisma, catalogue["one-acre-fund-careers"], oaf.collect);
  const sameVacancy = prisma.rows.filter((row) => /Human Resource Senior Coordinator/.test(row.title));
  const visible = sameVacancy.filter((row) => whereIs(row).some((view) => ["live", "needsReview"].includes(view)));
  assert.equal(visible.length, 1, `one visible listing (${sameVacancy.map((row) => `${row.source}:${whereIs(row)}`).join(", ")})`);
  assert.equal(visible[0].source, "one-acre-fund-careers");
});

test("cross-source: without evidence both adverts are kept", async () => {
  const prisma = createMemoryPrisma();
  const fursa = feedSite();
  fursa.items = fursa.items.map((entry) => entry.replace("https://job-boards.greenhouse.io/oneacrefundtanzania/jobs/8392351", "mailto:jobs@oneacrefund.org"));
  await runSource(prisma, catalogue["fursa-tanzania"], fursa.collect);
  await runSource(prisma, catalogue["one-acre-fund-careers"], greenhouseSite().collect);
  const sameVacancy = prisma.rows.filter((row) => /Human Resource Senior Coordinator/.test(row.title));
  assert.equal(sameVacancy.filter((row) => whereIs(row).includes("needsReview")).length, 2);
});

test("an administrator's published job that the employer removes is closed, not re-moderated", async () => {
  const prisma = createMemoryPrisma();
  const site = greenhouseSite();
  const source = catalogue["one-acre-fund-careers"];
  await runSource(prisma, source, site.collect);
  const job = prisma.rows.find((row) => row.sourceId && /8392400/.test(row.sourceUrl || row.applyUrl || ""));
  assert.ok(job, "Field Officer saved");
  Object.assign(job, { moderationStatus: "PUBLISHED", moderatedById: "admin-1", moderatedAt: new Date(), active: true });
  removeOne("greenhouse", site);
  await runSource(prisma, source, site.collect);
  assert.equal(job.active, false);
  assert.equal(job.moderationStatus, "PUBLISHED", "the administrator's decision stays");
  assert.deepEqual(whereIs(job), ["closed"]);
});

test("a Workday list cut short by the page limit is incomplete and closes nothing", async () => {
  const prisma = createMemoryPrisma();
  const site = workdaySite();
  const source = catalogue["world-vision-careers"];
  await runSource(prisma, source, site.collect);
  const active = prisma.rows.filter((row) => row.active).length;
  // The board says more adverts exist than the page limit lets us read.
  const facets = { total: 100, facets: [{ facetParameter: "locationMainGroup", values: [{ facetParameter: "locationCountry", values: [{ descriptor: "Tanzania", id: "TZ" }] }] }], jobPostings: [] };
  site.collect = () => workday.collectWorkdayJobs(source, {
    fetchFn: async (url, init = {}) => {
      if (!url.endsWith("/jobs")) return response(site.details[0]);
      if (!JSON.parse(init.body).appliedFacets.locationCountry) return response(facets);
      return response({ total: 5000, jobPostings: Array.from({ length: 20 }, () => ({ externalPath: "/job/JR54412/x_JR54412" })) });
    },
  });
  const run = await runSource(prisma, source, site.collect);
  assert.equal(run.health?.incompleteSnapshot, true);
  assert.equal(prisma.rows.filter((row) => row.active).length, active, "nothing closed");
});

test("an ordinary website with held jobs never closes anything by absence", async () => {
  const prisma = createMemoryPrisma();
  const site = websiteSite();
  const source = site.source;
  await runSource(prisma, source, site.collect);
  const active = prisma.rows.filter((row) => row.active).length;
  site.ids = site.ids.slice(0, 1);
  await runSource(prisma, source, site.collect);
  assert.equal(prisma.rows.filter((row) => row.active).length, active, "website reads never report a complete list");
});
