const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const expiry = require("../lib/listing-expiry.js");

const read = (name) => readFileSync(join(__dirname, "..", name), "utf8");

test("Listing expiry ends 14 days later at the end of the Tanzania day", () => {
  // 10:00 EAT on 3 Dec -> 23:59:59.999 EAT on 17 Dec (20:59:59.999 UTC).
  assert.equal(
    expiry.computeListingExpiry(new Date("2026-12-03T07:00:00Z")).toISOString(),
    "2026-12-17T20:59:59.999Z"
  );
  // 22:30 UTC on 3 Dec is already 4 Dec in Tanzania.
  assert.equal(
    expiry.computeListingExpiry(new Date("2026-12-03T22:30:00Z")).toISOString(),
    "2026-12-18T20:59:59.999Z"
  );
  // Month and year boundaries.
  assert.equal(
    expiry.computeListingExpiry(new Date("2026-12-25T09:00:00Z")).toISOString(),
    "2027-01-08T20:59:59.999Z"
  );
});

test("The listing starts on the advert date, else the first verified discovery date", () => {
  const now = new Date("2026-12-10T09:00:00Z");
  const discoveredAt = new Date("2026-12-05T09:00:00Z");
  const publishedOn = new Date("2026-12-01T09:00:00Z");
  assert.equal(expiry.listingStart({ publishedOn, discoveredAt }, now), publishedOn);
  assert.equal(expiry.listingStart({ publishedOn: null, discoveredAt }, now), discoveredAt);
  // A future advert date is not believable: fall back to discovery.
  assert.equal(expiry.listingStart({ publishedOn: new Date("2026-12-20T00:00:00Z"), discoveredAt }, now), discoveredAt);
});

test("An official deadline always wins over the listing expiry", () => {
  const now = new Date("2026-12-10T09:00:00Z");
  const job = { deadline: new Date("2026-12-09T20:59:59Z"), listingExpiresAt: new Date("2026-12-30T00:00:00Z") };
  assert.equal(expiry.closesAt(job), job.deadline);
  assert.equal(expiry.isListingOpen(job, now), false);
  assert.equal(expiry.isListingOpen({ deadline: null, listingExpiresAt: new Date("2026-12-11T00:00:00Z") }, now), true);
  assert.equal(expiry.isListingOpen({ deadline: null, listingExpiresAt: null }, now), false);
});

test("Extensions need a listing without a deadline and count 14 days from today", () => {
  const now = new Date("2026-12-10T09:00:00Z");
  const job = { deadline: null, listingExpiresAt: new Date("2026-12-11T20:59:59.999Z") };
  assert.equal(expiry.computeExtension(job, now).listingExpiresAt.toISOString(), "2026-12-24T20:59:59.999Z");
  assert.match(expiry.computeExtension({ ...job, deadline: new Date() }, now).error, /official deadline/);
  assert.match(expiry.computeExtension({ deadline: null, listingExpiresAt: null }, now).error, /no listing expiry/);
  // Extending twice on the same day changes nothing.
  assert.match(
    expiry.computeExtension({ deadline: null, listingExpiresAt: new Date("2026-12-24T20:59:59.999Z") }, now).error,
    /already runs/
  );
});

test("Evidence must be the employer's own https page, not a job board or social media", () => {
  const boards = expiry.aggregatorHostsFromCatalog([
    { category: "general_tanzania_job_websites", url: "https://fursa.co.tz/job/" },
    { category: "general_tanzania_job_websites", url: "https://portal.ajira.go.tz/vacancies" },
    { category: "banks_and_financial_institutions", url: "https://careers.crdbbank.co.tz" },
  ]);
  assert.deepEqual(boards, ["fursa.co.tz"]);
  assert.equal(expiry.isIndependentEvidenceUrl("https://careers.crdbbank.co.tz/job/1", boards), true);
  assert.equal(expiry.isIndependentEvidenceUrl("https://fhi.wd1.myworkdayjobs.com/x", boards), true);
  assert.equal(expiry.isIndependentEvidenceUrl("https://portal.ajira.go.tz/view/1", boards), true);
  assert.equal(expiry.isIndependentEvidenceUrl("https://www.fursa.co.tz/job/x", boards), false);
  assert.equal(expiry.isIndependentEvidenceUrl("https://www.linkedin.com/jobs/1", boards), false);
  assert.equal(expiry.isIndependentEvidenceUrl("http://employer.co.tz/job", boards), false);
  assert.equal(expiry.isIndependentEvidenceUrl("mailto:hr@employer.co.tz", boards), false);
  assert.equal(expiry.isIndependentEvidenceUrl("", boards), false);
});

test("No-deadline wording keeps 'Open until filled' and never shows the expiry", () => {
  assert.equal(expiry.noDeadlineLabel({ deadlineWording: "OPEN_UNTIL_FILLED" }), "Open until filled");
  assert.equal(expiry.noDeadlineLabel({ deadlineWording: null }), "Application deadline not specified");
  const detail = read("lib/public-job.js");
  assert.match(detail, /listingExpiresAt: _listingExpiresAt, \.\.\.rest/);
  const page = read("app/jobs/[id]/JobDetailPageClient.js");
  assert.doesNotMatch(page, /listingExpiresAt/);
  assert.match(page, /Application deadline not specified/);
  // Structured data keeps validThrough to the official deadline only.
  assert.match(read("lib/job-seo.js"), /const validThrough = toIsoDate\(job\.deadline\);/);
});

test("Publishing without a deadline needs confirmation, independent evidence and never resets dates", () => {
  const route = read("app/api/admin/jobs/[id]/moderate/route.js");
  assert.match(route, /if \(!isAdmin\(actor\)\)/);
  assert.match(route, /body\.sourceReviewed !== true/);
  assert.match(route, /body\.noDeadlineConfirmed !== true/);
  assert.match(route, /isIndependentEvidenceUrl\(evidenceUrl, AGGREGATOR_HOSTS\)/);
  assert.match(route, /pending\.listingStartedAt \|\| listingStart\(/);
  assert.match(route, /pending\.listingExpiresAt \|\| computeListingExpiry\(startedAt\)/);
  assert.match(route, /if \(expiresAt < now\)/);
  assert.match(route, /safeAuditMetadata\(\{ note, \.\.\.evidence \}\)/);
});

test("Extensions are admin-only, need fresh evidence and keep a history", () => {
  const route = read("app/api/admin/jobs/[id]/extend/route.js");
  assert.match(route, /if \(!isAdmin\(actor\)\) return NextResponse\.json\(\{ error: "Admin access required" \}, \{ status: actor \? 403 : 401 \}\)/);
  assert.match(route, /requireOrigin: true/);
  assert.match(route, /body\.stillOpenConfirmed !== true/);
  assert.match(route, /job\.moderationStatus !== "PUBLISHED"/);
  assert.match(route, /tx\.jobListingExtension\.create/);
  assert.match(route, /action: "JOB_LISTING_EXTENDED"/);
});

test("Scraping never sets or resets the listing dates and archives expired listings", () => {
  const store = read("scraper/lib/store.js");
  assert.match(store, /listingStartedAt: _listingStartedAt,\s+listingExpiresAt: _listingExpiresAt,/);
  assert.match(store, /\.\.\.closedListingWhere\(now\)\.OR,\s*\{ moderationStatus: "PENDING_REVIEW", \.\.\.reviewClosedWhere\(now\) \}/);
  assert.match(store, /where: expiredWhere\(now\)/);
  assert.match(store, /where: \{ source, \.\.\.expiredWhere\(now\) \}/);
  assert.deepEqual(expiry.closedListingWhere(new Date(0)), {
    OR: [{ deadline: { lt: new Date(0) } }, { deadline: null, listingExpiresAt: { lt: new Date(0) } }],
  });
});

test("The migration is additive only", () => {
  const sql = read("prisma/migrations/20261203120000_job_listing_expiry/migration.sql");
  const statements = sql.split(";").map((part) => part.replace(/--.*$/gm, "").trim()).filter(Boolean);
  for (const statement of statements) {
    assert.match(statement, /^(ALTER TABLE "\w+" ADD (COLUMN|CONSTRAINT)|CREATE (TABLE|INDEX))/);
  }
  assert.doesNotMatch(sql, /\bDROP\b|\bRENAME\b|^\s*DELETE\b|^\s*UPDATE\b/im);
  const schema = read("prisma/schema.prisma");
  for (const field of ["deadlineWording  String?", "listingStartedAt DateTime?", "listingExpiresAt DateTime?"]) {
    assert.ok(schema.includes(field), field);
  }
});
