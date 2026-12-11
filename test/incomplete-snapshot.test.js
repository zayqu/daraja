const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { saveJobs } = require("../scraper/lib/store");
const workday = require("../scraper/sources/platforms/workday");
const greenhouse = require("../scraper/sources/platforms/greenhouse");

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
  assert.match(run, /snapshotComplete: sourceHealth\.incompleteSnapshot !== true/);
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
  assert.equal(clear.health, undefined, "a Burundi role is not ours, not unread");
  for (const unclear of [posting(3, "{{Fill In}}"), posting(4, "Head Office"), posting(5, "")]) {
    const result = await run([posting(1, "Iringa, Tanzania"), unclear]);
    assert.deepEqual(result.health, { incompleteSnapshot: true, skipped: 1 }, unclear.location.name || "empty");
  }
});
