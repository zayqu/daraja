const test = require("node:test");
const assert = require("node:assert/strict");

const OPEN = (now) => ({ OR: [{ deadline: { gte: now } }, { deadline: null, listingExpiresAt: { gte: now } }] });
const LISTABLE = { OR: [{ deadline: { not: null } }, { listingExpiresAt: { not: null } }] };

test("Open jobs contain only active, published vacancies inside their deadline or listing expiry", async () => {
  const { buildPublicJobWhere } = await import("../lib/job-query.js");
  const now = new Date("2026-08-27T08:00:00.000Z");
  const open = { moderationStatus: "PUBLISHED", AND: [LISTABLE, OPEN(now)], active: true };

  assert.deepEqual(buildPublicJobWhere("active", now), open);
  assert.deepEqual(buildPublicJobWhere("unexpected", now), open);
});

test("Expired and All views remain published-only", async () => {
  const { buildPublicJobWhere } = await import("../lib/job-query.js");
  const now = new Date("2026-08-27T08:00:00.000Z");

  assert.deepEqual(buildPublicJobWhere("expired", now), {
    moderationStatus: "PUBLISHED",
    AND: [
      LISTABLE,
      { OR: [{ active: false }, { deadline: { lt: now } }, { deadline: null, listingExpiresAt: { lt: now } }] },
    ],
  });
  assert.deepEqual(buildPublicJobWhere("all", now), { moderationStatus: "PUBLISHED", AND: [LISTABLE] });
});

test("Open job, application and email-alert code require an open deadline or listing", async () => {
  const { readFileSync } = require("node:fs");
  const { join } = require("node:path");
  const read = (name) => readFileSync(join(__dirname, "..", name), "utf8");
  const apply = read("app/api/jobs/[id]/apply/route.js");
  const alerts = read("scraper/lib/alerts.js");
  const candidate = read("lib/apply-with-cv.js");
  const detail = read("lib/public-job.js");
  assert.match(apply, /if \(!isListingOpen\(job\)\)/);
  assert.match(alerts, /moderationStatus: "PUBLISHED"/);
  assert.match(alerts, /AND: \[openListingWhere\(new Date\(\)\)\]/);
  // Apply with Daraja CV is for employer-posted vacancies, which always have a deadline.
  assert.match(candidate, /deadline: \{ gte: new Date\(\) \}/);
  assert.match(detail, /openListingWhere\(new Date\(\)\)/);
  assert.match(detail, /return isListingOpen\(job\) \? job : null;/);
});
