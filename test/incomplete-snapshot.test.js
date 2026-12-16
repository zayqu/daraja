const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { saveJobs } = require("../scraper/lib/store");
const workday = require("../scraper/sources/platforms/workday");
const greenhouse = require("../scraper/sources/platforms/greenhouse");
const { saveOptions } = require("../scraper/run");

// A reader that skips postings it cannot read reports the run as incomplete,
// and an incomplete run never closes jobs that are missing from it.

function fakePrisma() {
  const updateManys = [];
  return {
    updateManys,
    job: {
      findFirst: async () => null,
      findMany: async () => [],
      create: async () => ({}),
      update: async () => ({}),
      updateMany: async (args) => {
        updateManys.push(args);
        return { count: 0 };
      },
    },
  };
}

const verified = {
  sourceId: "world-vision-workday-JR1",
  title: "Driver",
  company: "World Vision Tanzania",
  description: "Drive project vehicles safely between field sites and keep the vehicle log up to date every day.",
  deadline: new Date("2099-01-01T20:59:59.000Z"),
  active: true,
  originalEvidence: { verified: true, deadlineVerified: true, originalUrl: "https://worldvision.wd1.myworkdayjobs.com/x" },
};
const closesMissing = (calls) => calls.some((call) => call.where?.sourceId?.notIn);

test("an incomplete run never closes jobs missing from it; a complete one still does", async () => {
  const incomplete = fakePrisma();
  await saveJobs(incomplete, [verified], "world-vision-careers", { snapshotComplete: false });
  assert.equal(closesMissing(incomplete.updateManys), false);
  const complete = fakePrisma();
  await saveJobs(complete, [verified], "world-vision-careers");
  assert.equal(closesMissing(complete.updateManys), true, "normal snapshot closing unchanged");
  // Deadline expiry is separate and still runs either way.
  assert.ok(incomplete.updateManys.some((call) => call.where?.source === "world-vision-careers" && !call.where?.sourceId));
});

test("the runner passes the reader's report to the save step and warns", () => {
  const run = readFileSync(path.join(__dirname, "..", "scraper/run.js"), "utf8");
  assert.match(run, /saveJobs\(prisma, prepared\.jobs, source\.id, saveOptions\(sourceHealth\)\)/);
  assert.deepEqual(saveOptions({ incompleteSnapshot: true, skipped: 2 }), { archiveEmptySnapshot: false, snapshotComplete: false, completeSnapshot: false });
  assert.deepEqual(saveOptions(undefined), { archiveEmptySnapshot: false, snapshotComplete: true, completeSnapshot: false });
  assert.deepEqual(saveOptions({ completeSnapshot: true }), { archiveEmptySnapshot: false, snapshotComplete: true, completeSnapshot: true });
  assert.match(run, /could not be read; jobs missing from this run were not closed/);
});

const response = (body) => ({ ok: true, status: 200, json: async () => body, headers: { get: () => null } });

test("Workday: a posting that passed the country filter but cannot be read makes the run incomplete", async () => {
  const SITE = "https://ngo.wd1.myworkdayjobs.com/Careers";
  const source = { id: "ngo", name: "NGO", platform: { tenant: "ngo", instance: "wd1", site: "Careers" } };
  const detail = (ref, externalUrl) => ({
    jobPostingInfo: { title: `Officer ${ref}`, jobReqId: ref, jobDescription: "<p>Duties.</p>", location: "Arusha, Tanzania", country: { descriptor: "Tanzania" }, endDate: "2099-01-10", externalUrl },
    hiringOrganization: { name: "NGO Tanzania" },
  });
  const fetchFn = async (url, init = {}) => {
    if (url.endsWith("/jobs")) {
      const body = JSON.parse(init.body);
      if (!body.appliedFacets.locationCountry) return response({ facets: [{ facetParameter: "locationCountry", values: [{ descriptor: "Tanzania", id: "tz" }] }], jobPostings: [] });
      return response({ total: 2, jobPostings: [{ externalPath: "/job/a/Officer_R1" }, { externalPath: "/job/b/Officer_R2" }] });
    }
    if (url.endsWith("Officer_R1")) return response(detail("R1", `${SITE}/job/a/Officer_R1`));
    return response(detail("R2", "https://elsewhere.example.com/job/R2"));
  };
  const jobs = await workday.collectWorkdayJobs(source, { fetchFn });
  assert.equal(jobs.length, 1);
  assert.deepEqual(jobs.health, { incompleteSnapshot: true, skipped: 1 });
});

test("Greenhouse: an unclear location makes the run incomplete; a role clearly elsewhere does not", async () => {
  const source = { id: "ngo-gh", name: "NGO", platform: { board: "ngotz" } };
  const posting = (id, location, offices = []) => ({
    id,
    title: `Coordinator ${id}`,
    company_name: "NGO",
    location: { name: location },
    offices,
    absolute_url: `https://job-boards.greenhouse.io/ngotz/jobs/${id}`,
    content: "&lt;p&gt;Duties.&lt;/p&gt;",
  });
  const run = (jobs) => greenhouse.collectGreenhouseJobs(source, { fetchFn: async () => response({ jobs }) });
  const clear = await run([posting(1, "Iringa, Tanzania"), posting(2, "{{Fill In}}", [{ name: "Muramvya", location: "Muramvya, Burundi" }])]);
  assert.equal(clear.length, 1);
  assert.deepEqual(clear.health, { completeSnapshot: true }, "a Burundi role is not ours, not unread");
  for (const unclear of [posting(3, "{{Fill In}}"), posting(4, "Head Office"), posting(5, "")]) {
    const result = await run([posting(1, "Iringa, Tanzania"), unclear]);
    assert.deepEqual(result.health, { incompleteSnapshot: true, skipped: 1 }, unclear.location.name || "empty");
  }
});

test("regression: a Tanzania advert with a missing title makes the collection incomplete, and saving closes nothing", async () => {
  const source = { id: "one-acre-fund-careers", name: "One Acre Fund", platform: { board: "oneacrefundtanzania" } };
  const advert = (id, title) => ({
    id,
    title,
    company_name: "One Acre Fund - Tanzania",
    location: { name: "Iringa, Tanzania" },
    offices: [{ name: "Tanzania", location: null }],
    absolute_url: `https://job-boards.greenhouse.io/oneacrefundtanzania/jobs/${id}`,
    content: "&lt;p&gt;Coordinate field recruitment across the region and report weekly to the people team.&lt;/p&gt;&lt;h3&gt;Application Deadline&lt;/h3&gt;&lt;p&gt;14 February 2099&lt;/p&gt;",
  });
  const jobs = await greenhouse.collectGreenhouseJobs(source, { fetchFn: async () => response({ jobs: [advert(1, "Human Resource Senior Coordinator"), advert(2, "")] }) });
  assert.equal(jobs.length, 1);
  assert.deepEqual(jobs.health, { incompleteSnapshot: true, skipped: 1 }, "an unreadable Tanzania advert is not foreign");
  const prisma = fakePrisma();
  const verifiedJobs = jobs.map((job) => ({ ...job, active: true }));
  await saveJobs(prisma, verifiedJobs, source.id, saveOptions(jobs.health));
  assert.equal(closesMissing(prisma.updateManys), false, "missing saved jobs stay open");
  assert.ok(prisma.updateManys.some((call) => call.where?.source === source.id && !call.where?.sourceId), "deadline expiry still runs");
});

test("Greenhouse: only a real other country counts as elsewhere; a comma or a city alone does not", () => {
  const at = (name, offices = []) => ({ location: { name }, offices });
  assert.equal(greenhouse.placeVerdict(at("Nairobi, Kenya"), "Tanzania"), "elsewhere");
  assert.equal(greenhouse.placeVerdict(at("{{Fill In}}", [{ name: "Muramvya", location: "Muramvya, Burundi" }]), "Tanzania"), "elsewhere");
  assert.equal(greenhouse.placeVerdict(at("Nairobi, Kenya; Dar es Salaam, Tanzania"), "Tanzania"), "target");
  for (const uncertain of ["Head Office, Region 5", "Kigali", "Remote", "Iringa", "", "{{Fill In}}"]) {
    assert.equal(greenhouse.placeVerdict(at(uncertain), "Tanzania"), "unknown", uncertain || "empty");
  }
});

test("Greenhouse: every rejection of a target-country or uncertain advert marks the run incomplete", async () => {
  const source = { id: "gh", name: "GH", platform: { board: "ghtz" } };
  const base = { id: 1, title: "Officer", company_name: "NGO", location: { name: "Arusha, Tanzania" }, offices: [], absolute_url: "https://job-boards.greenhouse.io/ghtz/jobs/1", content: "" };
  const run = (extra) => greenhouse.collectGreenhouseJobs(source, { fetchFn: async () => response({ jobs: [base, extra] }) });
  for (const [label, extra] of [
    ["missing title", { ...base, id: 2, title: " " }],
    ["no usable link or id", { ...base, id: "x", absolute_url: "https://evil.example.com/2" }],
    ["city without country", { ...base, id: 3, location: { name: "Kigali" } }],
  ]) {
    const jobs = await run(extra);
    assert.deepEqual(jobs.health, { incompleteSnapshot: true, skipped: 1 }, label);
  }
  const foreign = await run({ ...base, id: 4, location: { name: "Kampala, Uganda" } });
  assert.deepEqual(foreign.health, { completeSnapshot: true }, "a role positively in Uganda is not ours");
});

test("SmartRecruiters: a local posting that cannot be mapped marks the run incomplete", async () => {
  const smart = require("../scraper/sources/platforms/smartrecruiters");
  const source = { id: "bank", name: "Bank", platform: { company: "ExampleBank", country: "tz", defaultCompanyName: "Example Bank Tanzania" } };
  const root = smart.apiRoot("ExampleBank");
  const posting = (id, extra = {}) => ({
    id, name: `Teller ${id}`, active: true, location: { country: "tz", city: "Dodoma" },
    postingUrl: `https://jobs.smartrecruiters.com/ExampleBank/${id}`, applyUrl: `https://jobs.smartrecruiters.com/ExampleBank/${id}?oga=true`,
    jobAd: { sections: { jobDescription: { text: "<p>Serve customers.</p>" } } }, company: { logoUrl: "https://c.smartrecruiters.com/l.png" }, ...extra,
  });
  const fetchFn = async (url) => {
    if (url === `${root}?limit=100&offset=0`) return response({ content: [posting("1"), posting("2"), posting("3", { location: { country: "ke" } })], totalFound: 3 });
    if (url === `${root}/1`) return response(posting("1"));
    if (url === `${root}/2`) return response(posting("2", { applyUrl: "https://evil.example.com/apply" }));
    throw new Error(`unexpected ${url}`);
  };
  const jobs = await smart.collectSmartRecruitersJobs(source, { fetchFn });
  assert.equal(jobs.length, 1);
  assert.deepEqual(jobs.health, { incompleteSnapshot: true, skipped: 1 }, "the Kenya posting is elsewhere; the broken local one is unread");
});

test("an advert dropped by the shared clean-up step (no employer) also counts as unread", async () => {
  const source = { id: "gh2", name: "GH", platform: { board: "ghtz2" } };
  const advert = (id, company) => ({ id, title: "Officer", company_name: company, location: { name: "Arusha, Tanzania" }, offices: [], absolute_url: `https://job-boards.greenhouse.io/ghtz2/jobs/${id}`, content: "" });
  const jobs = await greenhouse.collectGreenhouseJobs(source, { fetchFn: async () => response({ jobs: [advert(1, "NGO"), advert(2, "")] }) });
  assert.equal(jobs.length, 1);
  assert.deepEqual(jobs.health, { incompleteSnapshot: true, skipped: 1 });
  assert.equal(Object.keys(jobs).includes("rejected"), false, "the count does not change the list itself");
});
