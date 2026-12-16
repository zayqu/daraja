const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { sourceCollection, sourcePolicy } = require("../scraper/lib/job-policy");
const { getCandidateSources } = require("../scraper/lib/store");
const { getSourceCatalog } = require("../scraper/lib/source-settings");

const read = (file) => readFileSync(path.join(__dirname, "..", file), "utf8");

test("Phase 3.2: source-specific collection rules come from the catalogue, with the same behaviour", () => {
  // The ten sources that were hardcoded as authoritative snapshots, plus the
  // Workday and Greenhouse platform sources (Phase 3.3), whose readers list every
  // open posting and report runs where a posting could not be read.
  const snapshot = getSourceCatalog().filter((source) => sourceCollection(source.id).authoritativeSnapshot).map((source) => source.id).sort();
  assert.deepEqual(snapshot, [
    "absa-tanzania-careers", "ajira", "ajiraweb", "career-options-africa-tanzania", "cvpeople-tanzania", "ekazi-exact-manpower",
    "empower-tanzania", "nmb-bank-careers", "one-acre-fund-careers", "qsourcing-tanzania", "shugulika-tanzania", "standardbank-tanzania",
    "world-vision-careers",
  ]);
  assert.equal(sourceCollection("crdb-bank-careers").authoritativeSnapshot, false);
  assert.equal(sourceCollection("fursa-tanzania").authoritativeSnapshot, false);

  // Legacy and earlier-copy source IDs.
  assert.deepEqual(getCandidateSources("standardbank-tanzania"), { in: ["standardbank-tanzania", "ajiraweb"] });
  assert.deepEqual(getCandidateSources("nmb-bank-careers"), { in: ["nmb-bank-careers", "nmb-bank"] });
  assert.equal(getCandidateSources("crdb-bank-careers"), "crdb-bank-careers");

  // Government precedence and employer-website lookup.
  assert.equal(sourcePolicy("ajira").precedence, 2);
  assert.equal(sourceCollection("ajira").searchEmployerWebsite, false);
  assert.equal(sourceCollection("crdb-bank-careers").searchEmployerWebsite, true);

  // Runner refusals that keep the last known vacancies.
  assert.deepEqual(sourceCollection("reliefweb").deniedStatuses, [406]);
  assert.deepEqual(sourceCollection("fursa-tanzania").deniedStatuses, [415]);
  assert.deepEqual(sourceCollection("ajiraweb").deniedStatuses, [415]);
  assert.deepEqual(sourceCollection("crdb-bank-careers").deniedStatuses, []);
  assert.deepEqual(sourceCollection("unknown-source"), {
    authoritativeSnapshot: false, sourceIdAliases: [], applicationResolverHosts: [], searchEmployerWebsite: true, deniedStatuses: [],
  });
});

test("Phase 3.2: the apply route's server-side reader uses catalogue hosts only", async () => {
  const { isAllowedResolverUrl } = await import("../lib/application-target.js");
  assert.equal(isAllowedResolverUrl("ajira", "https://portal.ajira.go.tz/view-advert/123"), true);
  assert.equal(isAllowedResolverUrl("nmb-bank-careers", "https://careers.nmbbank.co.tz/nmb_career/x"), true);
  assert.equal(isAllowedResolverUrl("ajira", "https://careers.nmbbank.co.tz/x"), false);
  assert.equal(isAllowedResolverUrl("crdb-bank-careers", "https://careers.crdbbank.co.tz/jobs"), false);
  assert.equal(isAllowedResolverUrl("ajira", "http://portal.ajira.go.tz/x"), false, "https only");
});

test("Phase 3.2: no source IDs left in the shared collection code", () => {
  const ids = /"(?:ajira|ajiraweb|reliefweb|fursa-tanzania|nmb-bank(?:-careers)?|standardbank-tanzania|crdb-bank-careers|empower-tanzania|shugulika-tanzania|career-options-africa-tanzania|cvpeople-tanzania|qsourcing-tanzania|ekazi-exact-manpower)"/;
  for (const file of ["scraper/lib/store.js", "scraper/lib/job-policy.js", "scraper/lib/employer-media.js", "lib/application-target.js"]) {
    assert.doesNotMatch(read(file), ids, file);
  }
  // The runner maps adapters to readers (that table names adapters, not
  // sources); its error handling no longer names a source.
  assert.doesNotMatch(read("scraper/run.js"), /source\.id === "/);
  // Admins cannot set collection rules from /admin/sources (the resolver
  // hosts widen what the server may read).
  assert.doesNotMatch(read("scraper/lib/source-settings.js"), /collection/);
});
