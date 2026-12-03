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
  for (const src of ["googletagmanager.com/gtag", "googlesyndication.com/pagead", "nap5k.com/tag.min.js", "n6wxm.com/vignette.min.js"]) {
    assert.ok(privacy.includes(src), src);
  }
  assert.equal((privacy.match(/\{!sensitive && /g) || []).length, 4);
  assert.equal((privacy.match(/onLoad=\{markLoaded\}/g) || []).length, 4);
  assert.match(privacy, /useState\(true\)/, "nothing loads until the page is known");
  assert.match(privacy, /if \(isSensitive && window\[THIRD_PARTY_FLAG\]\) \{\s*window\.location\.reload\(\);/);
  assert.doesNotMatch(read("app/layout.js"), /googlesyndication|nap5k|n6wxm/);
  assert.match(read("app/jobs/[id]/JobDetailPageClient.js"), /window\.location\.assign\(`\$\{window\.location\.origin\}\$\{window\.location\.pathname\}\?apply=1`\)/);
});

test("The service worker file runs no third-party code", () => {
  const sw = read("public/sw.js");
  assert.doesNotMatch(sw, /importScripts|https?:\/\//);
  assert.match(sw, /registration\.unregister\(\)/);
});
