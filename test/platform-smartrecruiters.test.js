const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const platform = require("../scraper/sources/platforms/smartrecruiters");
const { getSourceCatalog } = require("../scraper/lib/source-settings");

const response = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body, headers: { get: () => null } });

const SOURCE = {
  id: "example-employer-tanzania",
  name: "Example Employer Careers",
  platform: { company: "ExampleEmployer", country: "tz", defaultCompanyName: "Example Employer Tanzania" },
};

function posting(id, country = "tz") {
  return {
    id,
    name: `Officer ${id}`,
    active: true,
    location: { country, city: "Dar es Salaam" },
    postingUrl: `https://jobs.smartrecruiters.com/ExampleEmployer/${id}`,
    applyUrl: `https://jobs.smartrecruiters.com/ExampleEmployer/${id}?oga=true`,
    validThrough: "2027-01-15T20:59:59.000Z",
    typeOfEmployment: { label: "Full-time" },
    jobAd: { sections: { jobDescription: { text: "<p>Role-specific duties for the officer position.</p>" } } },
    company: { logoUrl: "https://c.smartrecruiters.com/logo.png" },
  };
}

test("one reader serves any SmartRecruiters employer from catalogue settings", async () => {
  const root = platform.apiRoot("ExampleEmployer");
  const fetchFn = async (url) => {
    if (url === `${root}?limit=100&offset=0`) return response({ content: [posting("1"), posting("2", "ke")], totalFound: 2 });
    if (url === `${root}/1`) return response(posting("1"));
    throw new Error(`unexpected ${url}`);
  };
  const jobs = await platform.collectSmartRecruitersJobs(SOURCE, { fetchFn });
  assert.equal(jobs.length, 1, "only postings in the configured country");
  assert.equal(jobs[0].sourceId, "example-employer-tanzania-1", "IDs default to the source id");
  assert.equal(jobs[0].company, "Example Employer Tanzania");
  assert.equal(jobs[0].applicationUrl, "https://jobs.smartrecruiters.com/ExampleEmployer/1?oga=true");
  assert.equal(jobs[0].originalEvidence.verified, true);
  assert.equal(new Date(jobs[0].deadline).toISOString(), "2027-01-15T20:59:59.000Z");
});

test("SmartRecruiters reader rejects bad settings and off-platform links", async () => {
  assert.throws(() => platform.apiRoot("../etc"), /valid platform\.company/);
  await assert.rejects(platform.collectSmartRecruitersJobs({ id: "x", platform: {} }, { fetchFn: async () => response({}) }), /valid platform\.company/);
  const offPlatform = { ...posting("3"), applyUrl: "https://evil.example.com/apply" };
  assert.equal(platform.mapPosting(offPlatform, platform.platformSettings(SOURCE)), null);
});

test("detector proposes the SmartRecruiters adapter for a pasted careers URL", () => {
  assert.deepEqual(platform.detectSmartRecruiters("https://jobs.smartrecruiters.com/StandardBankGroup"), {
    adapter: "smartrecruiters",
    platform: { company: "StandardBankGroup" },
  });
  assert.equal(platform.detectSmartRecruiters("https://example.com/careers"), null);
  assert.equal(platform.detectSmartRecruiters("http://jobs.smartrecruiters.com/Acme"), null);
});

test("Standard Bank runs on the reusable adapter with the same vacancy IDs", () => {
  const standardBank = getSourceCatalog().find((source) => source.id === "standardbank-tanzania");
  assert.equal(standardBank.adapter, "smartrecruiters");
  assert.deepEqual(standardBank.platform, {
    company: "StandardBankGroup", country: "tz", defaultCompanyName: "Stanbic Bank Tanzania", sourceIdPrefix: "standardbank",
  });
  const run = readFileSync(path.join(__dirname, "..", "scraper", "run.js"), "utf8");
  assert.match(run, /smartrecruiters: \(source\) => collectSmartRecruitersJobs\(source\)/);
  assert.doesNotMatch(run, /collectStandardBankJobs/);
});
