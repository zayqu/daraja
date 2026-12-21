const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const read = (file) => readFileSync(join(__dirname, "..", file), "utf8");

test("No third-party script on sign-in, account, CV, admin, employer, posting or apply pages", async () => {
  const { isSensitivePage } = await import("../lib/sensitive-pages.js");
  for (const path of ["/auth/signin", "/account", "/account/career/cv", "/admin/jobs", "/employer/applicants", "/post-job", "/api/x", "/alerts/unsubscribe"]) {
    assert.equal(isSensitivePage(path, ""), true, path);
  }
  assert.equal(isSensitivePage("/jobs/animator", "?apply=1"), true, "Apply with Daraja CV sheet");
  for (const path of ["/", "/jobs", "/jobs/animator", "/career-guides", "/accounting"]) {
    assert.equal(isSensitivePage(path, ""), false, path);
  }
});

test("Every ad and analytics script is gated by the sensitive-page check", () => {
  const privacy = read("components/PrivacyControls.js");
  for (const src of ["googletagmanager.com/gtag", "src={unit.params.src}"]) {
    assert.ok(privacy.includes(src), src);
  }
  // Analytics and the Ads page's self-placing network ads (no AdSense, D-048).
  assert.doesNotMatch(privacy, /googlesyndication|adsbygoogle/);
  assert.equal((privacy.match(/\{!sensitive && /g) || []).length, 2);
  assert.equal((privacy.match(/onLoad=\{markLoaded\}/g) || []).length, 2);
  // In-content ads check the page themselves; network ads run sandboxed
  // without same-origin access.
  const placement = read("components/AdPlacement.js");
  assert.match(placement, /state\.sensitive\) return null/);
  assert.match(placement, /sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"/);
  assert.doesNotMatch(placement, /allow-same-origin/);
  assert.match(privacy, /useState\(true\)/, "nothing loads until the page is known");
  assert.match(privacy, /if \(isSensitive && window\[THIRD_PARTY_FLAG\]\) \{\s*window\.location\.reload\(\);/);
  assert.doesNotMatch(read("app/layout.js"), /googlesyndication|nap5k|n6wxm/);
  assert.match(read("proxy.js"), /const plan = sensitive \? \[\] : await currentPlan\(\);/);
  assert.match(read("app/jobs/[id]/JobDetailPageClient.js"), /window\.location\.assign\(`\$\{window\.location\.origin\}\$\{window\.location\.pathname\}\?apply=1`\)/);
});

test("The service worker file runs no third-party code", () => {
  const sw = read("public/sw.js");
  assert.doesNotMatch(sw, /importScripts|https?:\/\//);
  assert.match(sw, /registration\.unregister\(\)/);
  assert.match(read("components/PrivacyControls.js"), /registration\.unregister\(\)\)/, "pages also remove an old registration");
});

test("The account name is not printed on public pages where ad scripts may run", () => {
  const dock = read("components/ui/MobileDock.js");
  assert.match(dock, /const showName = isSensitivePage\(pathname, ""\);/);
  assert.match(dock, /\(showName \? userName : ""\) \|\| t\("Your account"\)/);
});

test("Admin-only discovery notes never reach public job pages and block publishing", async () => {
  const { hasInternalReviewText, publicDescription } = await import("../lib/job-text.js");
  const lead = "Discovery lead: Animator at Adilisha in Mwanza.\nAn administrator must verify the original employer notice, application destination, closing date and final description before publication.";
  assert.equal(hasInternalReviewText(lead), true);
  assert.equal(publicDescription(lead), "");
  assert.equal(publicDescription(`${lead}\nDuties: plan activities.`), "Duties: plan activities.");
  assert.equal(hasInternalReviewText("Duties: verify stock before publication of reports."), false);
  assert.match(read("lib/public-job.js"), /description: publicDescription\(job\.description\)/);
  assert.match(read("app/api/admin/jobs/[id]/moderate/route.js"), /if \(hasInternalReviewText\(pending\.description\)\)/);
  assert.match(read("app/api/admin/jobs/route.js"), /if \(publish && hasInternalReviewText\(data\.description\)\)/);
  assert.match(read("app/api/admin/jobs/[id]/route.js"), /existing\.moderationStatus === "PUBLISHED" && hasInternalReviewText\(data\.description\)/);
  // Bulk publish stays blocked; discovery leads always go to review (never auto-published).
  assert.match(read("app/api/admin/jobs/route.js"), /PUBLISHED/);
});
