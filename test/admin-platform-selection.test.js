const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { detectPlatform, platformKey } = require("../scraper/sources/platforms");
const { parseSourceInput, applySourceSettings, getSourceCatalog } = require("../scraper/lib/source-settings");

const read = (file) => readFileSync(path.join(__dirname, "..", file), "utf8");
const catalogue = () => applySourceSettings(getSourceCatalog(), []);

test("a pasted careers link proposes the matching platform reader", () => {
  assert.equal(detectPlatform("https://acme.wd3.myworkdayjobs.com/en-US/AcmeCareers/details/x").adapter, "workday");
  assert.equal(detectPlatform("https://job-boards.greenhouse.io/acmetanzania/jobs/123").adapter, "greenhouse");
  assert.equal(detectPlatform("https://jobs.smartrecruiters.com/AcmeGroup").adapter, "smartrecruiters");
  assert.equal(detectPlatform("https://acme.co.tz/careers"), null);
});

test("a platform source is configured only from the link, Tanzania and the employer name", () => {
  const { row, error } = parseSourceInput(
    {
      name: "Acme Tanzania",
      url: "https://acme.wd3.myworkdayjobs.com/AcmeCareers",
      recruiterName: "Acme Tanzania Ltd",
      // Fields an administrator must not be able to set this way:
      platform: { tenant: "evil" },
      collection: { authoritativeSnapshot: false },
      precedence: 1,
      sourceIdPrefix: "ajira",
    },
    { isNew: true, existingIds: [], existingSources: catalogue() }
  );
  assert.equal(error, undefined);
  assert.equal(row.adapter, "workday");
  // The injected collection rule is ignored; platform sources are snapshot sources.
  assert.deepEqual(row.config, {
    platform: { tenant: "acme", instance: "wd3", site: "AcmeCareers", countryName: "Tanzania", defaultCompanyName: "Acme Tanzania Ltd" },
    collection: { authoritativeSnapshot: true },
  });
  assert.equal(row.precedence, undefined);
  assert.equal(row.enabled, false);
  assert.equal(row.autoPublish, false);
});

test("the administrator can choose the website reader instead", () => {
  const { row } = parseSourceInput(
    { name: "Acme", url: "https://job-boards.greenhouse.io/acmetanzania", reader: "website" },
    { isNew: true, existingIds: [], existingSources: catalogue() }
  );
  assert.equal(row.adapter, "verified-agency");
});

test("unsupported links, other countries and boards Daraja already reads are refused", () => {
  const options = { isNew: true, existingIds: [], existingSources: catalogue() };
  assert.match(parseSourceInput({ name: "Acme", url: "https://acme.co.tz/careers", reader: "platform" }, options).error, /not on a supported careers platform/);
  assert.match(parseSourceInput({ name: "Acme", url: "https://jobs.smartrecruiters.com/AcmeGroup", countryFilter: "Kenya" }, options).error, /Tanzania postings only/);
  // World Vision and One Acre Fund are already catalogue sources.
  assert.match(parseSourceInput({ name: "WV again", url: "https://worldvision.wd1.myworkdayjobs.com/WorldVisionInternational" }, options).error, /already read by "World Vision Careers"/);
  assert.match(parseSourceInput({ name: "OAF again", url: "https://job-boards.greenhouse.io/oneacrefundtanzania" }, options).error, /already read by/);
  // Editing the same source does not count as a second reader.
  const existing = applySourceSettings(getSourceCatalog(), [{ sourceId: "acme", name: "Acme", url: "https://job-boards.greenhouse.io/acmetanzania", adapter: "greenhouse", config: { platform: { board: "acmetanzania", countryName: "Tanzania" } }, enabled: false }]);
  assert.equal(parseSourceInput({ name: "Acme", url: "https://job-boards.greenhouse.io/acmetanzania" }, { existingSources: existing, currentId: "acme" }).error, undefined);
});

test("an admin-added platform source becomes a runnable source for the scheduled run", () => {
  const sources = applySourceSettings(getSourceCatalog(), [{
    sourceId: "acme-tz", name: "Acme", url: "https://jobs.smartrecruiters.com/AcmeGroup", adapter: "smartrecruiters",
    config: { platform: { company: "AcmeGroup", country: "tz", defaultCompanyName: "Acme" } }, enabled: true,
  }]);
  const source = sources.find((entry) => entry.id === "acme-tz");
  assert.equal(source.adapter, "smartrecruiters");
  assert.equal(platformKey(source.adapter, source.platform), "smartrecruiters:acmegroup");
  assert.equal(source.addedByAdmin, true);
  assert.match(read("scraper/run.js"), /smartrecruiters: \(source\) => collectSmartRecruitersJobs\(source\)/);
});

test("routes: new sources start off and held; catalogue platform sources keep their settings; tests save nothing", () => {
  const create = read("app/api/admin/sources/route.js");
  assert.match(create, /parseSourceInput\(\s*\{ \.\.\.body, enabled: false, autoPublish: false \}/);
  const edit = read("app/api/admin/sources/[id]/route.js");
  assert.match(edit, /Boolean\(PLATFORMS\[source\.adapter\]\) && source\.addedByAdmin === true/);
  assert.match(edit, /platform \? platform\.collect\(source\) : collectVerifiedAgencyJobs/);
  assert.doesNotMatch(edit.slice(edit.indexOf("export async function POST")), /job\.(create|update|upsert)/);
  const detect = read("app/api/admin/sources/detect/route.js");
  assert.match(detect, /isAdmin\(actor\)/);
  assert.match(detect, /requireOrigin: true/);
});
