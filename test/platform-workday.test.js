const test = require("node:test");
const assert = require("node:assert/strict");
const workday = require("../scraper/sources/platforms/workday");
const { getSourceCatalog } = require("../scraper/lib/source-settings");

const response = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
  headers: { get: () => null },
});

const SOURCE = {
  id: "example-ngo-tanzania",
  name: "Example NGO Careers",
  platform: {
    tenant: "examplengo",
    instance: "wd1",
    site: "Careers",
    defaultCompanyName: "Example NGO Tanzania",
    companyNames: { "ENGO Tanzania": "Example NGO Tanzania" },
  },
};
const API = "https://examplengo.wd1.myworkdayjobs.com/wday/cxs/examplengo/Careers";
const SITE = "https://examplengo.wd1.myworkdayjobs.com/Careers";

const FACETS = [
  {
    facetParameter: "locationMainGroup",
    values: [
      {
        facetParameter: "locationCountry",
        values: [
          { descriptor: "Kenya", id: "ke-id", count: 4 },
          { descriptor: "Tanzania", id: "tz-id", count: 2 },
        ],
      },
    ],
  },
];

function detail(ref, { country = "Tanzania", additionalLocations, endDate = "2026-12-15", externalUrl, hiring = "ENGO Tanzania" } = {}) {
  return {
    jobPostingInfo: {
      title: `Driver ${ref}`,
      jobReqId: ref,
      jobDescription: "<p>Drive project vehicles safely.</p><ul><li>Valid licence</li></ul>",
      location: country === "Tanzania" ? "Dar es Salaam, Tanzania" : "Home Working, United Kingdom",
      additionalLocations,
      country: { descriptor: country },
      timeType: "Full time",
      endDate,
      posted: true,
      canApply: true,
      externalUrl: externalUrl || `${SITE}/job/Dar-es-Salaam/Driver_${ref}`,
    },
    hiringOrganization: { name: hiring },
  };
}

function fetchFor(details) {
  const calls = [];
  const fetchFn = async (url, init = {}) => {
    calls.push({ url, method: init.method });
    if (url === `${API}/jobs`) {
      const body = JSON.parse(init.body);
      if (!body.appliedFacets.locationCountry) return response({ total: 6, facets: FACETS, jobPostings: [] });
      assert.deepEqual(body.appliedFacets.locationCountry, ["tz-id"]);
      return response({ total: details.length, jobPostings: details.map((d, i) => ({ externalPath: `/job/x/Job_${i}` })) });
    }
    const match = url.match(/\/job\/x\/Job_(\d+)$/);
    if (match) return response(details[Number(match[1])]);
    throw new Error(`unexpected ${url}`);
  };
  return { fetchFn, calls };
}

test("one reader serves any Workday employer from catalogue settings", async () => {
  const { fetchFn, calls } = fetchFor([
    detail("JR1"),
    detail("JR2", { country: "United Kingdom", additionalLocations: ["Nairobi, Kenya", "Dar es Salaam Office, Tanzania"], endDate: null, hiring: "ENGO - Not yet known" }),
  ]);
  const jobs = await workday.collectWorkdayJobs(SOURCE, { fetchFn });
  assert.equal(calls[0].method, "POST");
  assert.equal(jobs.length, 2);
  const [first, second] = jobs;
  assert.equal(first.sourceId, "example-ngo-tanzania-JR1", "IDs default to the source id");
  assert.equal(first.company, "Example NGO Tanzania", "employer label mapped from the catalogue");
  assert.equal(first.location, "Dar es Salaam, Tanzania");
  assert.equal(first.type, "FULL_TIME");
  assert.equal(first.applicationUrl, `${SITE}/job/Dar-es-Salaam/Driver_JR1`);
  assert.match(first.description, /Drive project vehicles safely\.[\s\S]*• Valid licence/);
  assert.equal(first.originalEvidence.verified, true);
  assert.equal(first.originalEvidence.deadlineVerified, true);
  // Taken down when 15 Dec starts in EAT: the last day to apply is 14 Dec.
  assert.equal(new Date(first.deadline).toISOString(), "2026-12-14T20:59:59.000Z");
  assert.equal(second.location, "Dar es Salaam Office, Tanzania", "Tanzania as an additional location");
  assert.equal(second.company, "Example NGO Tanzania", "placeholder employer label falls back to the default");
  assert.equal(second.deadline, null, "no end date is never invented");
  assert.equal(second.originalEvidence.deadlineVerified, false);
});

test("Workday reader returns nothing when the country has no postings, and fails when the filter is gone", async () => {
  const none = async () => response({ total: 3, facets: [{ facetParameter: "locationCountry", values: [{ descriptor: "Kenya", id: "ke" }] }], jobPostings: [] });
  const empty = await workday.collectWorkdayJobs(SOURCE, { fetchFn: none });
  assert.deepEqual([...empty], []);
  assert.deepEqual(empty.health, { completeSnapshot: true });
  const gone = async () => response({ total: 3, facets: [], jobPostings: [] });
  await assert.rejects(workday.collectWorkdayJobs(SOURCE, { fetchFn: gone }), /no country filter/);
  const refused = async () => response({}, 415);
  await assert.rejects(workday.collectWorkdayJobs(SOURCE, { fetchFn: refused }), /HTTP 415/);
});

test("Workday reader rejects bad settings, off-site links and closed postings", async () => {
  assert.throws(() => workday.platformSettings({ platform: { tenant: "evil.com/x", instance: "wd1", site: "a" } }), /valid platform/);
  assert.throws(() => workday.platformSettings({ platform: { tenant: "ok", instance: "wd1;", site: "Careers" } }), /valid platform/);
  const settings = workday.platformSettings(SOURCE);
  assert.equal(workday.mapPosting(detail("JR3", { externalUrl: "https://evil.example.com/job/x" }), settings), null);
  assert.equal(workday.mapPosting(detail("JR4", { externalUrl: "https://other.wd1.myworkdayjobs.com/Careers/job/x" }), settings), null);
  assert.equal(workday.mapPosting(detail("JR5", { country: "Kenya" }), settings), null);
  const abroad = workday.mapPosting(detail("JR7", { country: "United Kingdom", additionalLocations: ["Dar es Salaam, Tanzania"], endDate: "2026-12-15" }), settings);
  assert.equal(abroad.deadline, null, "primary location elsewhere: its closing zone is unknown, so no time is guessed");
  assert.equal(abroad.originalEvidence.deadlineVerified, false);
  const closed = detail("JR6");
  closed.jobPostingInfo.canApply = false;
  assert.equal(workday.mapPosting(closed, settings), null);
  assert.equal(workday.closingTime("2026-12-15", "+02:00"), "2026-12-14T21:59:59.000Z");
  assert.equal(workday.closingTime("15 Dec"), null);
});

test("detector proposes the Workday adapter for a pasted careers URL", () => {
  assert.deepEqual(workday.detectWorkday("https://worldvision.wd1.myworkdayjobs.com/WorldVisionInternational"), {
    adapter: "workday",
    platform: { tenant: "worldvision", instance: "wd1", site: "WorldVisionInternational" },
  });
  assert.deepEqual(workday.detectWorkday("https://absa.wd3.myworkdayjobs.com/en-US/ABSAcareersite/details/x"), {
    adapter: "workday",
    platform: { tenant: "absa", instance: "wd3", site: "ABSAcareersite" },
  });
  assert.equal(workday.detectWorkday("https://example.com/careers"), null);
  assert.equal(workday.detectWorkday("http://absa.wd3.myworkdayjobs.com/ABSAcareersite"), null);
});

test("catalogue Workday sources have valid platform settings", () => {
  const sources = getSourceCatalog().filter((source) => source.adapter === "workday");
  assert.deepEqual(sources.map((source) => source.id).sort(), ["absa-tanzania-careers", "world-vision-careers"]);
  for (const source of sources) {
    const settings = workday.platformSettings(source);
    assert.equal(source.url, settings.siteUrl, source.id);
  }
});
