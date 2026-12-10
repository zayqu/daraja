const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const scraperWorkflowPath = join(
  __dirname,
  "..",
  ".github",
  "workflows",
  "job-source-scrapers.yml"
);
const scraperWorkflow = readFileSync(scraperWorkflowPath, "utf8");

const releaseWorkflowPath = join(
  __dirname,
  "..",
  ".github",
  "workflows",
  "cpanel-staging-build.yml"
);
const releaseWorkflow = readFileSync(releaseWorkflowPath, "utf8");

const deployScriptPath = join(
  __dirname,
  "..",
  "ops",
  "cpanel",
  "deploy.sh"
);
const deployScript = readFileSync(deployScriptPath, "utf8");

test("scheduled scraping never mutates the production database schema", () => {
  assert.doesNotMatch(scraperWorkflow, /\bprisma\s+migrate\b/i);
  assert.doesNotMatch(scraperWorkflow, /\bmigrate\s+(?:deploy|resolve|reset)\b/i);
});

test("scraper workflow runs 3 times a day, one run at a time, bounded and least privilege", () => {
  // 06:30, 12:30 and 19:30 Tanzania time (Board, 10 Dec 2026).
  assert.match(scraperWorkflow, /cron:\s*"30 3,9,16 \* \* \*"/);
  assert.equal((scraperWorkflow.match(/- cron:/g) || []).length, 1);
  assert.match(scraperWorkflow, /concurrency:\s*\n\s+group: job-source-scrapers-v3\s*\n\s+cancel-in-progress: false/);
  assert.match(scraperWorkflow, /run-name: Daraja Job Scrapers \(\$\{\{ github\.event_name == 'workflow_dispatch' && inputs\.reason \|\| github\.event_name \}\}\)/);
  assert.match(scraperWorkflow, /reason:[\s\S]*options:\s*\n\s+- manual\s*\n\s+- catch-up/);
  assert.match(scraperWorkflow, /timeout-minutes:\s*15/);
  assert.match(scraperWorkflow, /permissions:\s*\n\s+contents:\s*read/);
  assert.match(scraperWorkflow, /mkdir -p \.scraper-queue[^\n]*\n\s+npm run scrape/);
  // The outage drill never writes: it points the run at an unreachable address.
  assert.match(scraperWorkflow, /inputs\.simulate_database_outage && 'postgresql:\/\/simulated:outage@127\.0\.0\.1:9\/daraja' \|\| secrets\.DATABASE_URL/);
  assert.match(scraperWorkflow, /SCRAPER_HEALTH_REPORT:\s*scraper-health\.json/);
  assert.match(scraperWorkflow, /if:\s*always\(\)/);
  assert.match(scraperWorkflow, /uses:\s*actions\/upload-artifact@v4/);
  assert.match(scraperWorkflow, /retention-days:\s*30/);
});

test("cPanel releases fail before build when production dependencies have high severity vulnerabilities", () => {
  assert.match(releaseWorkflow, /name:\s*Audit production dependencies/);
  assert.match(
    releaseWorkflow,
    /npm audit --omit=dev --audit-level=high/
  );
  assert.ok(
    releaseWorkflow.indexOf("Audit production dependencies") <
      releaseWorkflow.indexOf("Build production bundle")
  );
});


test("cPanel stale-worker recovery scopes next-server processes to the Daraja runtime", () => {
  assert.match(deployScript, /\[n\]ext-server/);
  assert.match(deployScript, /runtime_prefix/);
  assert.match(deployScript, /worker_cwd/);
  assert.match(deployScript, /terminate_app_scoped_node_workers/);
  assert.match(deployScript, /previous_runtime_worker_pids/);
  assert.match(deployScript, /terminate_previous_runtime_workers/);
  assert.match(deployScript, /runtime\.previous/);
  assert.ok(
    deployScript.indexOf("terminate_previous_runtime_workers") <
      deployScript.lastIndexOf("HEALTHCHECK_FAILED=0")
  );
  assert.doesNotMatch(deployScript, /pkill[^\n]+\[n\]ext-server/);
});

test("watchdog checks the app every 30 minutes without waking the database", () => {
  const watchdog = readFileSync(join(__dirname, "..", ".github/workflows/production-watchdog.yml"), "utf8");
  assert.match(watchdog, /cron: "7 \* \* \* \*"/);
  assert.match(watchdog, /cron: "37 \* \* \* \*"/);
  assert.match(watchdog, /\/api\/health\/release/);
  const sites = watchdog.split("- name: Sites respond (no database query)")[1].split("- name:")[0];
  assert.doesNotMatch(sites, /"\$AJIRA_ORIGIN\/"|career-guides/, "no database-backed page in the 30-minute check");
  // Database-backed checks only every 3 hours (Board, 10 Dec 2026).
  assert.match(watchdog, /SCHEDULE:-\}" == "37 \* \* \* \*" \]\] && \(\( 10#\$hour % 3 == 0 \)\)/);
  for (const step of ["Database-backed pages respond (every 3 hours)", "AdSense meta tag stays on Ajira (every 3 hours)"]) {
    const body = watchdog.split(`- name: ${step}`)[1].split("- name:")[0];
    assert.match(body, /if: steps\.due\.outputs\.database == 'true'/, step);
  }
  const unconditional = watchdog.split("- name: AdSense publisher line stays in ads.txt")[1].split("- name:")[0];
  assert.doesNotMatch(unconditional, /AJIRA_ORIGIN/, "ads.txt check stays database-free");
  assert.match(readFileSync(join(__dirname, "..", "lib/features.js"), "utf8"), /const TTL_MS = 10 \* 60_000;/);
});

test("job data cleanup is manual, least privilege and needs an approved count", () => {
  const cleanup = readFileSync(join(__dirname, "..", ".github", "workflows", "job-data-cleanup.yml"), "utf8");
  assert.match(cleanup, /on:\s*\n\s*workflow_dispatch:/);
  assert.doesNotMatch(cleanup, /\n\s*(?:push|schedule|pull_request):/);
  assert.match(cleanup, /permissions:\s*\n\s*contents:\s*read/);
  assert.match(cleanup, /--apply --expect="\$EXPECT" --approved="\$APPROVED"/);
  assert.match(cleanup, /\$\{DATABASE_URL\/-pooler\.\/\.\}/);
  assert.doesNotMatch(cleanup, /\bprisma\s+migrate\b/);
});

test("notes-only merges do not publish a release; code merges still do", () => {
  const push = releaseWorkflow.slice(releaseWorkflow.indexOf("  push:"), releaseWorkflow.indexOf("  workflow_dispatch:"));
  assert.match(push, /paths-ignore:\s*\n\s*- "\*\*\.md"\s*\n\s*- "docs\/\*\*"/);
  assert.doesNotMatch(push, /\n\s+paths:/, "never a positive path filter: any code change must publish");
  const pr = releaseWorkflow.slice(releaseWorkflow.indexOf("  pull_request:"), releaseWorkflow.indexOf("  push:"));
  assert.doesNotMatch(pr, /paths/, "every pull request is still validated");
});

test("watchdog starts at most one catch-up run per collection time, with least privilege", () => {
  const watchdog = readFileSync(join(__dirname, "..", ".github", "workflows", "production-watchdog.yml"), "utf8");
  assert.match(watchdog, /permissions:\s*\n\s*contents: read\s*\n(?:\s*#.*\n)*\s*actions: write/);
  assert.doesNotMatch(watchdog, /contents: write|DATABASE_URL/);
  const step = watchdog.slice(watchdog.indexOf("Start one catch-up scraper run"), watchdog.indexOf("Ajira runs the latest published release"));
  assert.match(step, /if: always\(\)/);
  assert.match(step, /SCRAPER_RUN_TIMES: \$\{\{ vars\.SCRAPER_RUN_TIMES \}\}/);
  assert.match(step, /node scripts\/scraper-catch-up\.js "\$last"/);
  assert.match(step, /gh workflow run job-source-scrapers\.yml --repo "\$GITHUB_REPOSITORY" --ref master -f reason=catch-up/);
  assert.doesNotMatch(step, /age > 200/, "the old every-200-minutes rule would restore 7 runs a day");
});

test("catch-up decision: one run per missed collection time, never a pile-up", () => {
  const catchUp = require("../scripts/scraper-catch-up.js");
  const { times } = catchUp.parseRunTimes(catchUp.DEFAULT_TIMES);
  assert.deepEqual(times, ["06:30", "12:30", "19:30"]);
  // The default times match the scraper's cron (UTC+3).
  assert.match(scraperWorkflow, /cron:\s*"30 3,9,16 \* \* \*"/);
  const at = (iso) => Date.parse(iso);
  // 12:30 Tanzania = 09:30 UTC.
  assert.equal(catchUp.catchUpDecision({ times, now: at("2026-12-10T10:00:00Z"), lastRunAt: "2026-12-10T03:35:00Z" }).start, false, "45-minute grace");
  assert.equal(catchUp.catchUpDecision({ times, now: at("2026-12-10T10:20:00Z"), lastRunAt: "2026-12-10T03:35:00Z" }).start, true);
  assert.equal(catchUp.catchUpDecision({ times, now: at("2026-12-10T10:50:00Z"), lastRunAt: "2026-12-10T10:21:00Z" }).start, false, "only one catch-up");
  assert.equal(catchUp.catchUpDecision({ times, now: at("2026-12-10T10:20:00Z"), lastRunAt: "2026-12-10T09:33:00Z" }).start, false, "scheduled run started");
  // Overnight: the 19:30 run happened, nothing to do until 06:30.
  assert.equal(catchUp.catchUpDecision({ times, now: at("2026-12-10T01:00:00Z"), lastRunAt: "2026-12-09T16:40:00Z" }).start, false);
  // Missed 06:30 and 12:30: only the latest time is caught up, once.
  assert.deepEqual(
    new Date(catchUp.catchUpDecision({ times, now: at("2026-12-10T10:30:00Z"), lastRunAt: "2026-12-09T16:40:00Z" }).slot).toISOString(),
    "2026-12-10T09:30:00.000Z"
  );
  // At most 3 times a day; invalid values fall back to the default.
  assert.equal(catchUp.parseRunTimes("06:00,09:00,12:00,18:00").fallback, true);
  assert.equal(catchUp.parseRunTimes("6:30").fallback, true);
  assert.deepEqual(catchUp.parseRunTimes("07:00,13:00").times, ["07:00", "13:00"]);
});
