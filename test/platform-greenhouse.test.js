const test = require("node:test");
const assert = require("node:assert/strict");
const greenhouse = require("../scraper/sources/platforms/greenhouse");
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
    board: "examplengotanzania",
    defaultCompanyName: "Example NGO Tanzania",
    companyNames: { "Example NGO - Tanzania": "Example NGO Tanzania" },
  },
};
const escape = (html) => html.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Shapes taken from a real Tanzania board (11 Dec 2026): the board also
// carries a Burundi role whose location is a template placeholder.
function posting(id, { location = "Iringa, Tanzania", offices = [{ name: "Tanzania", location: null }], content, deadline = null, url } = {}) {
  return {
    id,
    title: `Human Resource Coordinator ${id}`,
    company_name: "Example NGO - Tanzania",
    location: { name: location },
    offices,
    application_deadline: deadline,
    absolute_url: url || `https://job-boards.greenhouse.io/examplengotanzania/jobs/${id}?gh_src=abc`,
    metadata: [{ name: "Employment Type", value: "Permanent" }],
    language: "en",
    content: escape(content || "<h3>About the role</h3><p>Coordinate recruitment for field teams.</p><ul><li>Citizens or permanent residents of Tanzania</li></ul><h3>Application Deadline</h3><p>14 February 2027 Please note that we hire on a rolling basis</p>"),
  };
}

test("one reader serves any Greenhouse employer from catalogue settings", async () => {
  const calls = [];
  const fetchFn = async (url) => {
    calls.push(url);
    return response({
      jobs: [
        posting(1),
        posting(2, { location: "{{Fill In}}", offices: [{ name: "Muramvya", location: "Muramvya, Burundi" }], content: "<p>To be updated</p>" }),
      ],
    });
  };
  const jobs = await greenhouse.collectGreenhouseJobs(SOURCE, { fetchFn });
  assert.deepEqual(calls, ["https://boards-api.greenhouse.io/v1/boards/examplengotanzania/jobs?content=true"]);
  assert.equal(jobs.length, 1, "only postings whose stated location is in Tanzania");
  const [job] = jobs;
  assert.equal(job.sourceId, "example-ngo-tanzania-1");
  assert.equal(job.company, "Example NGO Tanzania");
  assert.equal(job.location, "Iringa, Tanzania");
  assert.equal(job.type, "FULL_TIME");
  assert.equal(job.applicationUrl, "https://job-boards.greenhouse.io/examplengotanzania/jobs/1", "tracking parameters dropped");
  assert.match(job.description, /Coordinate recruitment[\s\S]*• Citizens or permanent residents/);
  // The advert's own labelled deadline is kept: end of 14 Feb 2027 in Tanzania.
  assert.equal(new Date(job.deadline).toISOString(), "2027-02-14T20:59:59.000Z");
  assert.equal(job.originalEvidence.deadlineVerified, true);
});

test("Greenhouse deadlines: structured first, a stated time is exact, nothing is invented", () => {
  const settings = greenhouse.platformSettings(SOURCE);
  const structured = greenhouse.mapPosting(posting(3, { deadline: "2027-01-10T17:00:00+03:00" }), settings);
  assert.equal(new Date(structured.deadline).toISOString(), "2027-01-10T14:00:00.000Z");
  const timed = greenhouse.mapPosting(posting(4, { content: "<p>Duties.</p><p>Closing date: 20 January 2027 at 5:00 pm</p>" }), settings);
  assert.equal(new Date(timed.deadline).toISOString(), "2027-01-20T14:00:00.000Z", "5 pm Tanzania time");
  const otherZone = greenhouse.mapPosting(posting(7, { content: "<p>Duties.</p><p>Closing date: 20 January 2027 at 5:00 pm GMT</p>" }), settings);
  assert.equal(otherZone.deadline, null, "a time in another zone is not guessed");
  const none = greenhouse.mapPosting(posting(5, { content: "<p>Duties only, no closing date stated.</p>" }), settings);
  assert.equal(none.deadline, null);
  assert.equal(none.originalEvidence.deadlineVerified, false);
});

test("Greenhouse reader rejects bad settings, off-board links and refused requests", async () => {
  assert.throws(() => greenhouse.platformSettings({ platform: { board: "../x" } }), /valid platform\.board/);
  const settings = greenhouse.platformSettings(SOURCE);
  const offBoard = greenhouse.mapPosting(posting(6, { url: "https://evil.example.com/apply" }), settings);
  assert.equal(offBoard.applicationUrl, "https://job-boards.greenhouse.io/examplengotanzania/jobs/6", "falls back to the board's own job page");
  await assert.rejects(greenhouse.collectGreenhouseJobs(SOURCE, { fetchFn: async () => response({}, 429) }), /HTTP 429/);
  await assert.rejects(greenhouse.collectGreenhouseJobs(SOURCE, { fetchFn: async () => response({ nope: 1 }) }), /malformed/);
});

test("detector proposes the Greenhouse adapter for a pasted job-board URL", () => {
  assert.deepEqual(greenhouse.detectGreenhouse("https://job-boards.greenhouse.io/oneacrefundtanzania/jobs/8392351"), {
    adapter: "greenhouse",
    platform: { board: "oneacrefundtanzania" },
  });
  assert.equal(greenhouse.detectGreenhouse("https://example.com/careers"), null);
  assert.equal(greenhouse.detectGreenhouse("http://boards.greenhouse.io/acme"), null);
});

test("catalogue Greenhouse sources have valid platform settings", () => {
  const sources = getSourceCatalog().filter((source) => source.adapter === "greenhouse");
  assert.deepEqual(sources.map((source) => source.id), ["one-acre-fund-careers"]);
  for (const source of sources) assert.equal(source.url, greenhouse.platformSettings(source).boardUrl);
});
