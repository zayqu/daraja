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

test("scraper workflow remains hourly, bounded and least privilege", () => {
  assert.match(scraperWorkflow, /cron:\s*"17 3-21\/3 \* \* \*"/);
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

test("watchdog starts a skipped scraper run, only in collection hours and with least privilege", () => {
  const watchdog = readFileSync(join(__dirname, "..", ".github", "workflows", "production-watchdog.yml"), "utf8");
  assert.match(watchdog, /permissions:\s*\n\s*contents: read\s*\n(?:\s*#.*\n)*\s*actions: write/);
  assert.doesNotMatch(watchdog, /contents: write|DATABASE_URL/);
  const step = watchdog.slice(watchdog.indexOf("Start the scraper if"), watchdog.indexOf("Ajira runs the latest published release"));
  assert.match(step, /if: always\(\)/);
  assert.match(step, /10#\$hour < 3 \|\| 10#\$hour > 21/);
  assert.match(step, /age > 200/);
  assert.match(step, /gh workflow run job-source-scrapers\.yml --repo "\$GITHUB_REPOSITORY" --ref master/);
});
