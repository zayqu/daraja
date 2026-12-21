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
const { openListingWhere, listableWhere, reviewOpenWhere, reviewClosedWhere, reviewWindowCutoff, listingStart, computeListingExpiry } = require("../lib/listing-expiry");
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
  needsReview: { moderationStatus: "PENDING_REVIEW", ...reviewOpenWhere(now) },
  live: { moderationStatus: "PUBLISHED", active: true },
  closed: { OR: [{ moderationStatus: "PUBLISHED", active: false }, { moderationStatus: "PENDING_REVIEW", ...reviewClosedWhere(now) }] },
  archived: { moderationStatus: "ARCHIVED" },
  publicListing: { moderationStatus: "PUBLISHED", active: true, AND: [openListingWhere(now), listableWhere()] },
});
function whereIs(row, now = new Date()) {
  return Object.entries(views(now)).filter(([, where]) => matches(row, where)).map(([name]) => name);
}

test("the admin view definitions used here match the application's own", () => {
  const queue = readFileSync(path.join(__dirname, "..", "lib", "admin-queue.js"), "utf8");
  assert.match(queue, /return \{ moderationStatus: "PENDING_REVIEW", \.\.\.reviewOpenWhere\(now\) \};/);
  assert.match(queue, /\{ moderationStatus: "PUBLISHED", active: false \},\s*\{ moderationStatus: "PENDING_REVIEW", \.\.\.reviewClosedWhere\(now\) \}/);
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
function greenhouseSite(source = catalogue["one-acre-fund-careers"]) {
  const board = source.platform.board;
  const site = {
    postings: [
      { id: 8392351, title: "Tanzania Human Resource Senior Coordinator", company_name: "One Acre Fund - Tanzania", location: { name: "Iringa, Tanzania" }, offices: [{ name: "Tanzania", location: null }], absolute_url: `https://job-boards.greenhouse.io/${board}/jobs/8392351`, metadata: [{ name: "Employment Type", value: "Permanent" }], content: "&lt;h3&gt;About One Acre Fund&lt;/h3&gt;&lt;p&gt;We supply smallholder farmers with financing and training across the southern highlands, working with field officers in every district.&lt;/p&gt;&lt;h3&gt;Responsibilities&lt;/h3&gt;&lt;ul&gt;&lt;li&gt;Coordinate recruitment for field teams&lt;/li&gt;&lt;li&gt;Advise managers on staff relations&lt;/li&gt;&lt;/ul&gt;&lt;h3&gt;Application Deadline&lt;/h3&gt;&lt;p&gt;14 February 2099 Please note that we hire on a rolling basis&lt;/p&gt;" },
      { id: 8392400, title: "Field Officer", company_name: "One Acre Fund - Tanzania", location: { name: "Njombe, Tanzania" }, offices: [], absolute_url: `https://job-boards.greenhouse.io/${board}/jobs/8392400`, metadata: [{ name: "Employment Type", value: "Fixed-term" }], content: "&lt;p&gt;Support farmer groups in Njombe with training visits, repayment follow-up and weekly reporting to the district team lead.&lt;/p&gt;&lt;p&gt;Closing date: 20 March 2099&lt;/p&gt;" },
      { id: 8098350, title: "Burundi People Division Lead (Fixed-Term)", company_name: "One Acre Fund - Tanzania", location: { name: "{{Fill In}}" }, offices: [{ name: "Muramvya", location: "Muramvya, Burundi" }], absolute_url: `https://job-boards.greenhouse.io/${board}/jobs/8098350`, content: "&lt;p&gt;To be updated&lt;/p&gt;" },
    ],
    status: 200,
  };
  site.source = source;
  site.collect = () => greenhouse.collectGreenhouseJobs(source, { fetchFn: async () => response(site.status === 200 ? { jobs: site.postings } : {}, site.status) });
  return site;
}

// A full employer advert, as World Vision publishes them: long enough that the
// editorial draft keeps substantial original phrasing, so every job is held
// for an originality review (what production saw on 11 Dec 2026).
const LONG_ADVERT = "<h3>Purpose of the position</h3><p>The position holder will provide technical leadership for the water, sanitation and hygiene portfolio across the northern zone programmes and districts.</p><h3>Major responsibilities</h3><ul>" +
  ["Coordinate the planning, implementation, monitoring and reporting of all project activities in the assigned districts", "Prepare accurate monthly, quarterly and annual financial and narrative reports for donors and the national office", "Build strong working relationships with local government authorities, community leaders and implementing partners", "Ensure that all project procurement follows the approved policies, procedures and donor compliance requirements"].map((item) => `<li>${item}</li>`).join("") +
  "</ul><h3>Qualifications</h3><ul><li>Bachelor degree in finance, accounting, economics, project management or a related field from a recognised university</li><li>At least five years of progressive experience managing donor funded development projects in Tanzania</li></ul>";

function workdaySite(source = catalogue["world-vision-careers"]) {
  const { tenant, instance, site: board } = source.platform;
  const SITE = `https://${tenant}.${instance}.myworkdayjobs.com/${board}`;
  const detail = (ref, title, location, endDate) => ({
    jobPostingInfo: { title, jobReqId: ref, jobDescription: LONG_ADVERT, location, country: { descriptor: "Tanzania" }, timeType: "Full time", endDate, posted: true, canApply: true, externalUrl: `${SITE}/job/${ref}/${title.replace(/\W+/g, "-")}_${ref}` },
    hiringOrganization: { name: "WV Tanzania" },
  });
  const site = {
    details: [detail("JR54412", "Driver", "Dar es Salaam, Tanzania, United Republic Of", "2099-12-15"), detail("JR54483", "Wash Finance - Project Manager", "Arusha, Tanzania", "2099-12-18")],
    status: 200,
  };
  site.source = source;
  site.collect = () => workday.collectWorkdayJobs(source, {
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

function smartRecruitersSite(source = catalogue["standardbank-tanzania"]) {
  const company = source.platform.company;
  const root = smartrecruiters.apiRoot(source.platform.company);
  const posting = (id, name) => ({
    id, name, active: true, location: { country: "tz", city: "Dar es Salaam" },
    postingUrl: `https://jobs.smartrecruiters.com/${company}/${id}`, applyUrl: `https://jobs.smartrecruiters.com/${company}/${id}?oga=true`,
    validThrough: "2099-05-30T20:59:59.000Z", typeOfEmployment: { label: "Full-time" },
    jobAd: { sections: { jobDescription: { text: "<p>Serve personal banking customers, open accounts and resolve service requests at the branch counter every day.</p>" }, qualifications: { text: "<p>Diploma in banking or business.</p>" } } },
    company: { logoUrl: "https://c.smartrecruiters.com/logo.png" },
  });
  const site = { postings: [posting("744000001", "Relationship Officer"), posting("744000002", "Teller")], status: 200 };
  site.source = source;
  site.collect = () => smartrecruiters.collectSmartRecruitersJobs(source, {
    fetchFn: async (url) => {
      if (site.status !== 200) return response({}, site.status);
      if (url.startsWith(`${root}?`)) return response({ content: site.postings, totalFound: site.postings.length });
      return response(site.postings.find((p) => url.endsWith(`/${p.id}`)));
    },
  });
  return site;
}

function websiteSite(override) {
  const source = override || {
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
  site.item = item;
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
    for (const row of prisma.rows) {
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

// ---- Administrator source onboarding, end to end ----
// Uses the same functions, in the same order, as the admin routes
// (app/api/admin/sources/*) and the scheduled runner (scraper/run.js); the
// route files are checked below so this stays in step with them.
const { parseSourceInput, applySourceSettings } = require("../scraper/lib/source-settings");
const { detectPlatform, PLATFORMS } = require("../scraper/sources/platforms");
const { configurePolicy } = require("../scraper/lib/job-policy");

function adminSourceStore() {
  const rows = [];
  const merged = () => applySourceSettings(getSourceCatalog(), rows);
  return {
    rows,
    merged,
    find: (id) => merged().find((source) => source.id === id) || null,
    // POST /api/admin/sources
    create(body) {
      const existingIds = [...getSourceCatalog().map((source) => source.id), ...rows.map((row) => row.sourceId)];
      const { row, error } = parseSourceInput({ ...body, enabled: false, autoPublish: false }, { isNew: true, existingIds, existingSources: merged() });
      if (row) rows.push({ ...row });
      return { row, error };
    },
    // PATCH /api/admin/sources/[id]
    set(id, data) {
      Object.assign(rows.find((row) => row.sourceId === id), data);
    },
    edit(id, body) {
      const { row, error } = parseSourceInput(body, { existingSources: merged(), currentId: id });
      if (row) {
        const { enabled, autoPublish, ...details } = row;
        void enabled; void autoPublish;
        Object.assign(rows.find((entry) => entry.sourceId === id), details);
      }
      return { row, error };
    },
    // DELETE /api/admin/sources/[id]
    remove(id) {
      Object.assign(rows.find((row) => row.sourceId === id), { enabled: false, deletedAt: new Date() });
    },
    // What the scheduled runner reads and runs.
    scheduled() {
      const sources = merged();
      configurePolicy({ sources });
      return sources.filter((source) => source.enabled && source.adapter);
    },
  };
}
const restorePolicy = () => configurePolicy({ sources: applySourceSettings(getSourceCatalog(), []) });

test("the onboarding steps used here match the admin routes and the runner", () => {
  const create = readFileSync(path.join(__dirname, "..", "app", "api", "admin", "sources", "route.js"), "utf8");
  assert.match(create, /parseSourceInput\(\s*\{ \.\.\.body, enabled: false, autoPublish: false \},\s*\{ isNew: true, existingIds, existingSources \}/);
  const edit = readFileSync(path.join(__dirname, "..", "app", "api", "admin", "sources", "[id]", "route.js"), "utf8");
  assert.match(edit, /parseSourceInput\(body\.source, \{\s*existingSources: applySourceSettings\(getSourceCatalog\(\), rows\),\s*currentId: id,/);
  assert.match(edit, /const \{ enabled, autoPublish, \.\.\.details \} = row;/);
  assert.match(edit, /enabled: false, deletedAt: new Date\(\)/);
  assert.match(edit, /platform \? platform\.collect\(source\) : collectVerifiedAgencyJobs\(source, \{ render: null \}\)/);
  const detect = readFileSync(path.join(__dirname, "..", "app", "api", "admin", "sources", "detect", "route.js"), "utf8");
  assert.match(detect, /detectPlatform\(/);
  const run = readFileSync(path.join(__dirname, "..", "scraper", "run.js"), "utf8");
  assert.match(run, /applySourceSettings\(getSourceCatalog\(\), settings\)/);
  assert.match(run, /configurePolicy\(\{ sources: catalogue/);
  for (const adapter of Object.keys(PLATFORMS)) assert.match(run, new RegExp(`${adapter}: \\(source\\) => collect`));
});

const ONBOARD = {
  greenhouse: { url: "https://job-boards.greenhouse.io/acmetanzania", make: greenhouseSite },
  workday: { url: "https://acme.wd3.myworkdayjobs.com/en-US/AcmeCareers", make: workdaySite },
  smartrecruiters: { url: "https://jobs.smartrecruiters.com/AcmeGroup", make: smartRecruitersSite },
};

for (const [adapter, { url, make }] of Object.entries(ONBOARD)) {
  test(`admin onboarding (${adapter}): detect, add, test, enable, collect, refresh, removal, edit, delete`, async (t) => {
    t.after(restorePolicy);
    const store = adminSourceStore();
    const prisma = createMemoryPrisma();

    // 1. The pasted link proposes the platform reader.
    assert.equal(detectPlatform(url).adapter, adapter);

    // 2. Added: switched off and held for review. The same board twice is refused.
    const { row, error } = store.create({ name: "Acme Tanzania", url, recruiterName: "Acme Tanzania Ltd" });
    assert.equal(error, undefined);
    assert.equal(row.adapter, adapter);
    assert.equal(row.enabled, false);
    assert.equal(row.autoPublish, false);
    assert.match(store.create({ name: "Acme again", url }).error, /already read by "Acme Tanzania"/);
    assert.equal(store.scheduled().some((source) => source.id === row.sourceId), false, "not run while switched off");

    // 3. Test run: reads the board once and saves nothing.
    const site = make(store.find(row.sourceId));
    const tested = await site.collect();
    assert.ok(tested.length >= 1);
    assert.deepEqual(tested.health, { completeSnapshot: true });
    assert.equal(prisma.rows.length, 0, "a test saves nothing");

    // 4. Switched on: the scheduled run collects it, held for review.
    store.set(row.sourceId, { enabled: true });
    const source = store.scheduled().find((entry) => entry.id === row.sourceId);
    assert.ok(source, "the scheduled run includes it");
    const first = await runSource(prisma, source, site.collect);
    assert.ok(!first.failure, first.failure);
    assert.ok(prisma.rows.length >= 1);
    for (const job of prisma.rows) {
      assert.equal(job.source, row.sourceId);
      assert.deepEqual(whereIs(job).filter((view) => view !== "publicListing"), ["needsReview"], `${job.title} waits for review`);
    }

    // 5. A refresh adds nothing.
    const saved = prisma.rows.length;
    await runSource(prisma, source, site.collect);
    assert.equal(prisma.rows.length, saved);

    // 6. The employer removes an advert: it leaves Needs review with the reason.
    const before = new Set(prisma.rows.map((job) => job.sourceId));
    removeOne(adapter, site);
    await runSource(prisma, source, site.collect);
    const listed = new Set((await site.collect()).map((job) => job.sourceId));
    const gone = prisma.rows.filter((job) => before.has(job.sourceId) && !listed.has(job.sourceId));
    assert.ok(gone.length >= 1, "the removal was seen");
    for (const job of gone) {
      assert.deepEqual(whereIs(job), ["archived"], `${job.title} left the review queue`);
      assert.match(job.moderationNote, /employer no longer lists/);
    }

    // 7. Renaming the source keeps its id and its jobs (no duplicates).
    assert.equal(store.edit(row.sourceId, { name: "Acme Tanzania Limited", url, recruiterName: "Acme Tanzania Ltd" }).error, undefined);
    const renamed = store.scheduled().find((entry) => entry.id === row.sourceId);
    assert.equal(renamed.name, "Acme Tanzania Limited");
    const count = prisma.rows.length;
    await runSource(prisma, renamed, site.collect);
    assert.equal(prisma.rows.length, count);

    // 8. Deleted: no longer run; its open jobs stay until they close.
    const open = prisma.rows.filter((job) => job.active).length;
    store.remove(row.sourceId);
    assert.equal(store.scheduled().some((entry) => entry.id === row.sourceId), false);
    assert.equal(prisma.rows.filter((job) => job.active).length, open);
  });
}

test("admin onboarding (website reader): add, test, enable, collect; absence never closes, deadlines do", async (t) => {
  t.after(restorePolicy);
  const store = adminSourceStore();
  const prisma = createMemoryPrisma();
  const { row, error } = store.create({
    name: "Example Agency Tanzania", url: "https://jobs.example.co.tz/jobs", recruiterName: "Example Agency Tanzania",
    detailPathPattern: "^/jobs/\\d+$", detailPageIsApplication: true,
  });
  assert.equal(error, undefined);
  assert.equal(row.adapter, "verified-agency");
  const site = websiteSite(store.find(row.sourceId));
  const tested = await site.collect();
  assert.equal(tested.length, 2);
  assert.equal(prisma.rows.length, 0);
  store.set(row.sourceId, { enabled: true });
  const source = store.scheduled().find((entry) => entry.id === row.sourceId);
  await runSource(prisma, source, site.collect);
  assert.equal(prisma.rows.length, 2);
  assert.ok(prisma.rows.every((job) => whereIs(job).includes("needsReview")));
  site.ids = site.ids.slice(0, 1);
  await runSource(prisma, source, site.collect);
  assert.equal(prisma.rows.filter((job) => whereIs(job).includes("needsReview")).length, 2, "a website read is never treated as complete");
  const later = new Date("2100-01-01T00:00:00Z");
  await archiveExpiredJobs(prisma, later);
  assert.ok(prisma.rows.every((job) => !whereIs(job, later).includes("needsReview")), "the closing date closes them");
});

test("an employer that now lists no Tanzania advert: its open jobs close (Standard Bank, 16 Dec 2026)", async () => {
  const prisma = createMemoryPrisma();
  const site = smartRecruitersSite();
  const source = catalogue["standardbank-tanzania"];
  await runSource(prisma, source, site.collect);
  assert.ok(prisma.rows.length >= 1);
  const decided = prisma.rows[0];
  Object.assign(decided, { moderatedById: "admin-1", moderatedAt: new Date() });
  // The board still answers, with only postings elsewhere.
  site.postings = site.postings.map((posting) => ({ ...posting, location: { country: "za", city: "Johannesburg" } }));
  const empty = await site.collect();
  assert.equal(empty.length, 0);
  assert.deepEqual(empty.health, { completeSnapshot: true });
  await runSource(prisma, source, site.collect);
  for (const job of prisma.rows) {
    assert.equal(job.active, false, `${job.title} closed`);
    assert.ok(!whereIs(job).includes("needsReview") && !whereIs(job).includes("live"));
  }
  assert.equal(decided.moderationStatus, "PUBLISHED", "an administrator's decision keeps its status");
});

test("a board that cannot be read closes nothing, even when it would have been empty", async () => {
  const prisma = createMemoryPrisma();
  const site = greenhouseSite();
  const source = catalogue["one-acre-fund-careers"];
  await runSource(prisma, source, site.collect);
  const active = prisma.rows.filter((job) => job.active).length;
  site.postings = "not a list";
  const run = await runSource(prisma, source, site.collect);
  assert.ok(run.failure, "malformed data is a failure");
  assert.equal(prisma.rows.filter((job) => job.active).length, active);
});

// ---- The 14-day listing window for vacancies in review without a deadline ----
test("the review window ends exactly when the publish step starts refusing (D-045)", () => {
  const now = new Date("2026-12-16T09:00:00Z");
  for (let hours = 0; hours < 24 * 40; hours += 1) {
    const createdAt = new Date(now.getTime() - hours * 3600 * 1000);
    const refused = computeListingExpiry(listingStart({ discoveredAt: createdAt }, now)) < now;
    assert.equal(createdAt < reviewWindowCutoff(now), refused, `discovered ${createdAt.toISOString()}`);
  }
});

test("a vacancy in review without a deadline leaves the queue when its 14-day window passes, and a refresh does not bring it back", async () => {
  const prisma = createMemoryPrisma();
  const site = smartRecruitersSite();
  const source = { ...catalogue["standardbank-tanzania"], publishPolicy: { ...catalogue["standardbank-tanzania"].publishPolicy, autoPublish: false } };
  site.postings = site.postings.map((posting) => ({ ...posting, validThrough: null }));
  await runSource(prisma, source, site.collect);
  const job = prisma.rows[0];
  assert.equal(job.deadline, null);
  assert.deepEqual(whereIs(job).filter((view) => view !== "publicListing"), ["needsReview"]);
  // Discovered 13 days ago: still publishable, still in the queue.
  job.createdAt = new Date(Date.now() - 13 * 86400000);
  assert.ok(whereIs(job).includes("needsReview"));
  // Discovered 16 days ago: the publish step would refuse it.
  job.createdAt = new Date(Date.now() - 16 * 86400000);
  await archiveExpiredJobs(prisma);
  assert.equal(job.active, false);
  assert.deepEqual(whereIs(job), ["closed"]);
  // The employer still lists it: the next run refreshes it, the queue still excludes it.
  await runSource(prisma, source, site.collect);
  assert.equal(prisma.rows.length, 2, "no duplicate");
  assert.deepEqual(whereIs(job), ["closed"]);
  assert.equal(job.active, false);
  // An official deadline found later (Phase 3.5 or an admin edit) puts it back in the queue.
  job.deadline = new Date(Date.now() + 10 * 86400000);
  assert.ok(whereIs(job).includes("needsReview"));
});

test("employer submissions and published listings are unaffected by the review window", () => {
  const now = new Date();
  const old = new Date(now.getTime() - 30 * 86400000);
  const submission = { moderationStatus: "PENDING_REVIEW", active: false, source: "daraja", deadline: new Date(now.getTime() + 5 * 86400000), listingExpiresAt: null, createdAt: old };
  assert.deepEqual(whereIs(submission, now), ["needsReview"]);
  const published = { moderationStatus: "PUBLISHED", active: true, source: "ajira", deadline: null, listingExpiresAt: new Date(now.getTime() + 86400000), createdAt: old };
  assert.ok(whereIs(published, now).includes("live") && whereIs(published, now).includes("publicListing"));
});

// ---- Phase 3.4: every work level through the whole pipeline ----
const { workLevel } = require("../scraper/lib/work-levels");
const { createHealthReport, renderHealthSummary } = require("../scraper/lib/health");

test("vacancies at every work level are collected, classified and treated alike, and the run reports coverage", async () => {
  const prisma = createMemoryPrisma();
  const site = websiteSite();
  site.ids = [
    ["51", "Senior Accountant"],
    ["52", "Graduate Trainee - Finance"],
    ["53", "Motor Vehicle Mechanic"],
    ["54", "Truck Drivers"],
    ["55", "Casual Labourer - Construction Site"],
    ["56", "Cleaners"],
  ];
  const jobs = await site.collect();
  assert.equal(jobs.length, 6);
  const run = await runSource(prisma, site.source, async () => jobs);
  assert.ok(!run.failure, run.failure);
  const byTitle = Object.fromEntries(prisma.rows.map((row) => [row.title, row]));
  const expected = {
    "Senior Accountant": ["Accounting & Audit", "professional"],
    "Graduate Trainee - Finance": ["Internships & Graduate Programs", "entry-level"],
    "Motor Vehicle Mechanic": ["Engineering", "vocational"],
    "Truck Drivers": ["Logistics & Transport", "skilled"],
    "Casual Labourer - Construction Site": ["Construction & Real Estate", "casual"],
    "Cleaners": ["Hospitality & Tourism", "no-formal-qualification"],
  };
  for (const [title, [category, level]] of Object.entries(expected)) {
    assert.ok(byTitle[title], `${title} saved`);
    assert.equal(byTitle[title].category, category, `${title} category`);
    assert.equal(workLevel(byTitle[title]).level, level, `${title} level`);
  }
  // The level never changes how a vacancy is checked or published.
  assert.equal(new Set(prisma.rows.map((row) => `${row.moderationStatus}:${row.active}`)).size, 1);

  // The runner adds each source's coverage to the health report.
  const runner = readFileSync(path.join(__dirname, "..", "scraper", "run.js"), "utf8");
  assert.match(runner, /workLevels: summarizeWorkLevels\(prepared\.jobs\)\.levels/);
  const { summarizeWorkLevels } = require("../scraper/lib/work-levels");
  const report = createHealthReport({
    startedAt: new Date(),
    summaries: [{ source: site.source.id, found: jobs.length, created: 6, updated: 0, workLevels: summarizeWorkLevels(jobs).levels }],
  });
  const summary = renderHealthSummary(report);
  assert.match(summary, /### Work-level coverage/);
  assert.match(summary, /\| example-agency \| 1 \| 1 \| 1 \| 1 \| 1 \| 1 \| 0 \|/);
  assert.match(summary, /\| \*\*All sources\*\* \| \*\*1\*\* \| \*\*1\*\* \| \*\*1\*\* \| \*\*1\*\* \| \*\*1\*\* \| \*\*1\*\* \| \*\*0\*\* \|/);
});

// ---- Phase 3.5: discovery leads checked at the employer's own advert ----
const { verifyLeadsAtEmployers, postingTarget, CLOSED_NOTE } = require("../scraper/lib/lead-verification");
const { closeJobs } = require("../scraper/lib/store");

// One scheduled run of a discovery source, as scraper/run.js does it.
async function runDiscovery(prisma, site, platformFetch, budget = { remaining: 20 }) {
  const source = catalogue["fursa-tanzania"];
  await archiveExpiredJobs(prisma);
  const jobs = await site.collect();
  const check = await verifyLeadsAtEmployers(jobs, { fetchFn: platformFetch, budget });
  const prepared = prepareVerifiedVacancies(jobs);
  await saveJobs(prisma, prepared.jobs, source.id, saveOptions(jobs.health));
  const closed = check.closedSourceIds.length
    ? await closeJobs(prisma, { source: source.id, sourceId: { in: check.closedSourceIds } }, CLOSED_NOTE)
    : 0;
  return { check, closed };
}

function platformAnswers(map) {
  const asked = [];
  const fetchFn = async (url) => {
    asked.push(url);
    const key = Object.keys(map).find((part) => url.includes(part));
    if (!key) return response({}, 404);
    const answer = map[key];
    return typeof answer === "number" ? response({}, answer) : response(answer);
  };
  return { fetchFn, asked };
}

test("the runner checks discovery leads at the employer's advert and closes the ones the employer closed", () => {
  const runner = readFileSync(path.join(__dirname, "..", "scraper", "run.js"), "utf8");
  assert.match(runner, /source\.adapter === "discovery-feed"\s*\? await verifyLeadsAtEmployers\(jobs, \{ budget: leadBudget \}\)/);
  assert.match(runner, /closeJobs\(prisma, \{ source: source\.id, sourceId: \{ in: leadCheck\.closedSourceIds \} \}, CLOSED_NOTE\)/);
  // Leads still never get employer media or link-following.
  assert.match(runner, /if \(source\.adapter !== "discovery-feed"\) \{\s*await deepenApplicationUrls/);
});

test("a lead whose link names an open Greenhouse posting takes the employer's facts, still waits for a person, and merges with the employer's own listing", async () => {
  const prisma = createMemoryPrisma();
  const oaf = greenhouseSite();
  const posting = oaf.postings[0];
  const fursa = feedSite();
  const { fetchFn, asked } = platformAnswers({ "/boards/oneacrefundtanzania/jobs/8392351": posting });
  const { check } = await runDiscovery(prisma, fursa, fetchFn);
  assert.deepEqual(asked, ["https://boards-api.greenhouse.io/v1/boards/oneacrefundtanzania/jobs/8392351?content=true"]);
  assert.equal(check.verified, 1);
  const lead = prisma.rows[0];
  assert.equal(lead.source, "fursa-tanzania");
  assert.equal(lead.title, "Tanzania Human Resource Senior Coordinator", "the employer's own title");
  assert.equal(lead.applicationUrl, "https://job-boards.greenhouse.io/oneacrefundtanzania/jobs/8392351");
  assert.ok(lead.deadline, "the employer's stated closing date");
  assert.doesNotMatch(lead.moderationNote || "", /secondary discovery lead/, "the person no longer has to find the advert");
  assert.deepEqual(whereIs(lead).filter((view) => view !== "publicListing"), ["needsReview"], "a person still confirms");
  // The employer's own board, read later, is the better listing: one visible copy.
  await runSource(prisma, catalogue["one-acre-fund-careers"], oaf.collect);
  const copies = prisma.rows.filter((row) => /Human Resource Senior Coordinator/.test(row.title) && whereIs(row).some((view) => ["live", "needsReview"].includes(view)));
  assert.equal(copies.length, 1);
  assert.equal(copies[0].source, "one-acre-fund-careers");
});

test("a lead whose Workday posting is gone or no longer open is closed and leaves the review queue", async () => {
  const prisma = createMemoryPrisma();
  const fursa = feedSite();
  fursa.items = [
    fursa.item("driver-job-vacancy-at-acme", "Driver", "Acme Tanzania", "Arusha, Tanzania", "https://acme.wd3.myworkdayjobs.com/en-US/AcmeCareers/job/Arusha/Driver_JR100"),
    fursa.item("cook-job-vacancy-at-acme", "Cook", "Acme Tanzania", "Arusha, Tanzania", "https://acme.wd3.myworkdayjobs.com/AcmeCareers/job/Arusha/Cook_JR101"),
  ];
  const { fetchFn, asked } = platformAnswers({
    "Driver_JR100": { jobPostingInfo: { title: "Driver", posted: false } },
    "Cook_JR101": 404,
  });
  // First, a run that cannot check (no budget) keeps both leads waiting.
  await runDiscovery(prisma, fursa, fetchFn, { remaining: 0 });
  assert.equal(prisma.rows.length, 2);
  assert.ok(prisma.rows.every((row) => whereIs(row).includes("needsReview")));
  const { check, closed } = await runDiscovery(prisma, fursa, fetchFn);
  assert.ok(asked.every((url) => url.startsWith("https://acme.wd3.myworkdayjobs.com/wday/cxs/acme/AcmeCareers/job/")));
  assert.equal(check.closed, 2);
  assert.equal(closed, 2);
  for (const row of prisma.rows) {
    assert.deepEqual(whereIs(row), ["archived"], `${row.title} left the queue`);
    assert.equal(row.moderationNote, CLOSED_NOTE);
  }
  // A later run keeps them archived.
  await runDiscovery(prisma, fursa, fetchFn);
  assert.ok(prisma.rows.every((row) => row.moderationStatus === "ARCHIVED"));
});

test("a different role, an email address or an unreadable platform leaves the lead for a person, unchanged", async () => {
  const prisma = createMemoryPrisma();
  const fursa = feedSite();
  fursa.items = [
    fursa.item("accountant-job-vacancy-at-acme", "Accountant", "Acme Tanzania", "Dar es Salaam, Tanzania", "https://jobs.smartrecruiters.com/AcmeGroup/744000099"),
    fursa.item("cleaner-job-vacancy-at-hotel", "Cleaner", "Hotel Ltd", "Arusha, Tanzania", "mailto:jobs@hotel.co.tz"),
    fursa.item("mason-job-vacancy-at-builders", "Mason", "Builders Ltd", "Mwanza, Tanzania", "https://job-boards.greenhouse.io/builders/jobs/555"),
  ];
  const smart = smartRecruitersSite({ platform: { company: "AcmeGroup" } });
  const differentRole = { ...smart.postings[0], id: "744000099", name: "Head of Marketing" };
  const { fetchFn, asked } = platformAnswers({ "/AcmeGroup/postings/744000099": differentRole, "/boards/builders/jobs/555": 503 });
  const { check } = await runDiscovery(prisma, fursa, fetchFn);
  assert.deepEqual({ verified: check.verified, mismatch: check.mismatch, unsupported: check.unsupported, unreadable: check.unreadable }, { verified: 0, mismatch: 1, unsupported: 1, unreadable: 1 });
  assert.equal(asked.length, 2, "nothing is fetched for an email address");
  for (const row of prisma.rows) {
    assert.ok(whereIs(row).includes("needsReview"), `${row.title} waits for a person`);
    assert.match(row.moderationNote || "", /secondary discovery lead/);
  }
});

test("only postings on supported platforms are ever looked up, at the platform's own API", () => {
  assert.equal(postingTarget("https://acme.co.tz/careers/driver"), null);
  assert.equal(postingTarget("http://acme.wd3.myworkdayjobs.com/AcmeCareers/job/x_JR1"), null, "https only");
  assert.equal(postingTarget("https://acme.wd3.myworkdayjobs.com/AcmeCareers"), null, "a board, not a posting");
  assert.equal(postingTarget("https://acme.wd3.myworkdayjobs.com/AcmeCareers/job/../../admin"), null);
  assert.equal(postingTarget("https://evil.example.com/jobs.smartrecruiters.com/Acme/744000099"), null);
  assert.equal(postingTarget("https://job-boards.greenhouse.io/acme"), null);
  assert.equal(postingTarget("https://job-boards.greenhouse.io/acme/jobs/123").url, "https://boards-api.greenhouse.io/v1/boards/acme/jobs/123?content=true");
  assert.equal(postingTarget("https://boards.greenhouse.io/acme?gh_jid=456").url, "https://boards-api.greenhouse.io/v1/boards/acme/jobs/456?content=true");
  assert.equal(postingTarget("https://jobs.smartrecruiters.com/AcmeGroup/744000001").url, "https://api.smartrecruiters.com/v1/companies/AcmeGroup/postings/744000001");
});

// ---- Phase 3.5 slice 2: Oracle postings and employer websites ----
const { structuredPosting, websiteTarget } = require("../scraper/lib/lead-verification");

function oraclePosting(overrides = {}) {
  // Shape of a live Candidate Experience answer (16 Dec 2026), trimmed.
  return { count: 1, items: [{ Id: "243613", Title: "Senior Learning & Development Officer - Technology", PrimaryLocation: "Shinyanga, Tanzania, United Republic of", PrimaryLocationCountry: "TZ", ExternalPostedStartDate: "2026-12-15T12:38:01+00:00", ExternalPostedEndDate: "2099-12-30T00:00:00+00:00", ExternalDescriptionStr: "<p>Design and deliver technical training for mine maintenance and processing teams, track competence and report progress to the learning manager every month.</p>", JobSchedule: "Full time", LegalEmployer: "Barrick Tanzania", secondaryLocations: [], ...overrides }] };
}
const DANGOTE_PAGE = (validThrough = "Wed Mar 31 21:00:00 UTC 2099", title = "Vulcanizer / Tyre Technician") => `<html><head><title>${title} Job Details | Dangote Industries Limited</title></head><body><div itemscope itemtype="http://schema.org/JobPosting"><h1 itemprop="title">${title}</h1><span itemprop="hiringOrganization">Dangote Industries Limited</span><div itemprop="jobLocation" itemscope><div itemprop="address" itemscope><meta itemprop="addressLocality" content="Mtwara Plant Tanzania"><meta itemprop="addressCountry" content="TZ"></div></div><meta itemprop="datePosted" content="Thu Dec 10 00:00:00 UTC 2026"><meta itemprop="validThrough" content="${validThrough}"><div itemprop="description"><p>Dangote Cement Limited, Tanzania, seeks qualified tyre technicians to inspect, repair and fit heavy-truck tyres at the Mtwara plant workshop.</p></div></div></body></html>`;

test("leads naming Oracle and SmartRecruiters postings, or an employer's own job page, are checked automatically", async () => {
  const prisma = createMemoryPrisma();
  const fursa = feedSite();
  fursa.items = [
    fursa.item("learning-officer-job-vacancy-at-barrick", "Senior Learning & Development Officer – Technology", "Barrick Tanzania", "Shinyanga, Tanzania", "https://ehkn.fa.ca2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001/job/243613"),
    fursa.item("vulcanizer-job-vacancy-at-dangote", "Vulcanizer / Tyre Technician", "Dangote Cement", "Mtwara, Tanzania", "https://careers.dangote.com/job/Mtwara-Plant-Tanzania-Vulcanizer-Tyre-Technician-Mtwa/1379796157/"),
    fursa.item("cash-consultant-job-vacancy-at-stanbic", "Cash Consultant – Kariakoo Branch", "Stanbic Bank", "Dar es Salaam, Tanzania", "https://jobs.smartrecruiters.com/StandardBankGroup/744000163156549-cash-consultant-kariakoo-branch"),
  ];
  const { fetchFn, asked } = platformAnswers({
    "recruitingCEJobRequisitionDetails": oraclePosting(),
    "careers.dangote.com": DANGOTE_PAGE(),
    "/StandardBankGroup/postings/744000163156549": { active: false },
  });
  const { check } = await runDiscovery(prisma, fursa, fetchFn);
  assert.deepEqual({ verified: check.verified, closed: check.closed }, { verified: 2, closed: 1 });
  assert.ok(asked.includes("https://api.smartrecruiters.com/v1/companies/StandardBankGroup/postings/744000163156549"), "a slugged link is read by its id");
  const byTitle = Object.fromEntries(prisma.rows.map((row) => [row.title, row]));
  const oracleLead = byTitle["Senior Learning & Development Officer - Technology"];
  assert.ok(oracleLead, "the employer's own title");
  assert.equal(new Date(oracleLead.deadline).toISOString(), "2099-12-30T00:00:00.000Z", "Oracle's stated closing time, exactly");
  assert.equal(oracleLead.applicationUrl, "https://ehkn.fa.ca2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001/job/243613");
  const websiteLead = byTitle["Vulcanizer / Tyre Technician"];
  assert.equal(new Date(websiteLead.deadline).toISOString(), "2099-03-31T21:00:00.000Z", "the page's stated time and zone, exactly");
  assert.equal(websiteLead.company, "Dangote Industries Limited");
  for (const lead of [oracleLead, websiteLead]) {
    assert.doesNotMatch(lead.moderationNote || "", /secondary discovery lead/);
    assert.ok(whereIs(lead).includes("needsReview"), "a person still confirms");
  }
  const closed = prisma.rows.find((row) => /Cash Consultant/.test(row.title));
  assert.deepEqual(whereIs(closed), ["archived"]);
});

test("an employer page proves a lead only with a matching structured advert; closed adverts close the lead", async () => {
  const prisma = createMemoryPrisma();
  const fursa = feedSite();
  fursa.items = [
    fursa.item("vulcanizer-job-vacancy-at-dangote", "Vulcanizer / Tyre Technician", "Dangote Cement", "Mtwara, Tanzania", "https://careers.dangote.com/job/a/1/"),
    fursa.item("welder-job-vacancy-at-acme", "Welder", "Acme Engineering", "Arusha, Tanzania", "https://acme.co.tz/careers/welder"),
    fursa.item("storekeeper-job-vacancy-at-other", "Storekeeper", "Kilimo Traders", "Moshi, Tanzania", "https://kilimotraders.co.tz/jobs/storekeeper"),
    fursa.item("driver-job-vacancy-at-bigco", "Driver", "BigCo Tanzania", "Dodoma, Tanzania", "https://bigco.co.tz/jobs/driver"),
    fursa.item("loader-job-vacancy-at-board", "Loader", "Some Company", "Dar es Salaam, Tanzania", "https://www.brightermonday.co.tz/job/loader"),
    fursa.item("cleaner-job-vacancy-at-hotel", "Cleaner", "Hotel Ltd", "Arusha, Tanzania", "https://wa.link/abc123"),
  ];
  const { fetchFn, asked } = platformAnswers({
    "careers.dangote.com": DANGOTE_PAGE("Wed Mar 31 21:00:00 UTC 2026"),
    "acme.co.tz": "<html><body><h1>Welder</h1><p>Send your CV to jobs@acme.co.tz</p></body></html>",
    "kilimotraders.co.tz": `<html><body><script type="application/ld+json">{"@type":"JobPosting","title":"Storekeeper","hiringOrganization":{"name":"Another Firm Ltd"},"validThrough":"2099-01-01","jobLocation":{"address":{"addressCountry":"TZ"}}}</script></body></html>`,
    "bigco.co.tz": "<html><body><h1>Driver</h1><p>This position has been filled. We are no longer accepting applications.</p></body></html>",
  });
  const { check } = await runDiscovery(prisma, fursa, fetchFn);
  assert.deepEqual({ verified: check.verified, closed: check.closed, mismatch: check.mismatch, unsupported: check.unsupported },
    { verified: 0, closed: 2, mismatch: 1, unsupported: 3 });
  assert.ok(!asked.some((url) => /brightermonday|wa\.link/.test(url)), "job boards and messaging links are never fetched");
  const view = (title) => whereIs(prisma.rows.find((row) => row.title === title));
  assert.deepEqual(view("Vulcanizer / Tyre Technician"), ["archived"], "past validThrough");
  assert.deepEqual(view("Driver"), ["archived"], "the page says it is closed");
  for (const title of ["Welder", "Storekeeper", "Loader", "Cleaner"]) assert.ok(view(title).includes("needsReview"), `${title} waits for a person`);
});

// ---- Phase 3.5 slice 3: Workable postings ----
function workablePosting(overrides = {}) {
  // Shape of a live apply.workable.com v2 answer (21 Dec 2026), trimmed.
  return { id: 1, shortcode: "4F3940A097", title: "Nutrition Program Officer", state: "published", type: "full", location: { city: "Dodoma", country: "Tanzania", countryCode: "TZ", region: "Dodoma" }, locations: [], description: "<p>Plan and monitor community nutrition programmes with district health teams, train facilitators and report results to the country office every month.</p>", requirements: "<ul><li>Degree in nutrition or public health</li></ul>", benefits: "", ...overrides };
}

test("leads naming Workable postings are read from Workable's public API; removed or foreign postings are not verified", async () => {
  const { postingTarget: target } = require("../scraper/lib/lead-verification");
  assert.equal(target("https://apply.workable.com/nutritionintl/j/4F3940A097").url, "https://apply.workable.com/api/v2/accounts/nutritionintl/jobs/4F3940A097");
  assert.equal(target("https://apply.workable.com/nutritionintl/j/4F3940A097/apply/").url, "https://apply.workable.com/api/v2/accounts/nutritionintl/jobs/4F3940A097");
  for (const link of ["http://apply.workable.com/a/j/4F3940A097", "https://apply.workable.com/a", "https://evil.example.com/apply.workable.com/a/j/4F3940A097", "https://apply.workable.com/a/j/../../x"]) {
    assert.equal(target(link), null, link);
  }
  const prisma = createMemoryPrisma();
  const fursa = feedSite();
  fursa.items = [
    fursa.item("program-officer-job-vacancy-at-nutrition-international", "Nutrition Program Officer", "Nutrition International", "Dodoma, Tanzania", "https://apply.workable.com/nutritionintl/j/4F3940A097"),
    fursa.item("coordinator-job-vacancy-at-nutrition-international", "Area Coordinator", "Nutrition International", "Kano", "https://apply.workable.com/nutritionintl/j/5A1B2C3D4E"),
    fursa.item("officer-job-vacancy-at-other", "Finance Officer", "Other Org", "Arusha, Tanzania", "https://apply.workable.com/otherorg/j/6A1B2C3D4E"),
  ];
  const { fetchFn } = platformAnswers({
    "/accounts/nutritionintl/jobs/4F3940A097": workablePosting(),
    "/accounts/nutritionintl/jobs/5A1B2C3D4E": workablePosting({ shortcode: "5A1B2C3D4E", title: "Area Coordinator", location: { city: "Kano", country: "Nigeria", countryCode: "NG" } }),
  });
  const { check } = await runDiscovery(prisma, fursa, fetchFn);
  assert.deepEqual({ verified: check.verified, mismatch: check.mismatch, closed: check.closed }, { verified: 1, mismatch: 1, closed: 1 });
  const verified = prisma.rows.find((row) => row.title === "Nutrition Program Officer");
  assert.equal(verified.applicationUrl, "https://apply.workable.com/nutritionintl/j/4F3940A097/");
  assert.equal(verified.deadline, null, "Workable states no closing date; none is invented");
  assert.equal(verified.company, "Nutrition International");
  assert.ok(whereIs(verified).includes("needsReview"), "a person still confirms");
  assert.ok(whereIs(prisma.rows.find((row) => row.title === "Area Coordinator")).includes("needsReview"), "not in Tanzania: left for a person");
  assert.deepEqual(whereIs(prisma.rows.find((row) => row.title === "Finance Officer")), ["archived"], "removed posting (404)");
});

test("a removed SuccessFactors advert closes its lead; an open one still waits for a person", async () => {
  const { closedOnlyTarget } = require("../scraper/lib/lead-verification");
  assert.equal(closedOnlyTarget("https://career5.successfactors.eu/career?career_ns=job_listing&company=commercialP&navBarLevel=JOB_SEARCH&rcm_site_locale=en_GB&career_job_req_id=4732&_s.crb=abc").url,
    "https://career5.successfactors.eu/career?career_ns=job_listing&company=commercialP&career_job_req_id=4732", "only the identifying parameters are kept");
  for (const link of ["http://career5.successfactors.eu/career?company=a1&career_job_req_id=1", "https://career5.successfactors.eu/career?company=a1", "https://evil.example.com/career?company=a1&career_job_req_id=1", "https://career5.successfactors.eu/other?company=a1&career_job_req_id=1"]) {
    assert.equal(closedOnlyTarget(link), null, link);
  }
  const prisma = createMemoryPrisma();
  const fursa = feedSite();
  fursa.items = [
    fursa.item("sales-officer-job-vacancy-at-commercial", "Sales Officer", "Commercial Plc", "Dar es Salaam, Tanzania", "https://career5.successfactors.eu/career?career_ns=job_listing&company=commercialP&career_job_req_id=4732"),
    fursa.item("accountant-job-vacancy-at-commercial", "Accountant", "Commercial Plc", "Dar es Salaam, Tanzania", "https://career5.successfactors.eu/career?career_ns=job_listing&company=commercialP&career_job_req_id=4800"),
  ];
  const { fetchFn } = platformAnswers({
    "career_job_req_id=4732": "<html><body><p>This job cannot be viewed at the moment. It has either been deleted or is no longer available for application.</p></body></html>",
    "career_job_req_id=4800": "<html><body><h1>Accountant</h1><p>Prepare monthly accounts.</p></body></html>",
  });
  const { check } = await runDiscovery(prisma, fursa, fetchFn);
  assert.deepEqual({ verified: check.verified, closed: check.closed, unsupported: check.unsupported }, { verified: 0, closed: 1, unsupported: 1 });
  assert.deepEqual(whereIs(prisma.rows.find((row) => row.title === "Sales Officer")), ["archived"]);
  assert.ok(whereIs(prisma.rows.find((row) => row.title === "Accountant")).includes("needsReview"), "never verified from an unstructured page");
});

test("structured adverts are read from JSON-LD or microdata, and only independent https pages are candidates", () => {
  assert.equal(structuredPosting(DANGOTE_PAGE()).validThrough, "Wed Mar 31 21:00:00 UTC 2099");
  assert.equal(structuredPosting("<html><body><h1>Welder</h1></body></html>"), null);
  assert.equal(websiteTarget("https://careers.dangote.com/job/x/1/"), "https://careers.dangote.com/job/x/1/");
  for (const link of ["http://acme.co.tz/job", "https://www.brightermonday.co.tz/job/x", "https://apply.workable.com/acme/j/1", "https://wa.link/x", "https://www.facebook.com/acme/posts/1", "mailto:jobs@acme.co.tz"]) {
    assert.equal(websiteTarget(link), null, link);
  }
});
