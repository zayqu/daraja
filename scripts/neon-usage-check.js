// Neon free-plan compute check (Board, 10 Dec 2026). Reads this month's
// compute use from the Neon project API, which does not wake the database,
// and fails the workflow run (GitHub then emails the owner) when use reaches
// the alert level, the urgent level, or is on course to pass the allowance
// before the month ends. At the allowance Neon suspends the database until
// the next month.
//
//   NEON_API_KEY=... NEON_PROJECT_ID=... node scripts/neon-usage-check.js
//
// Levels come from the workflow environment (defaults: 100 CU-hours
// allowance, alert 80, urgent 90).

const HOUR = 3600; // seconds
const HOUR_MS = HOUR * 1000;

function assessUsage(project, now = new Date(), limits = {}) {
  const allowance = Number(limits.allowance || 100);
  const alert = Number(limits.alert || 80);
  const urgent = Number(limits.urgent || 90);
  const start = new Date(project.consumption_period_start);
  const end = new Date(project.consumption_period_end);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    throw new Error("Neon did not return the current usage period.");
  }
  if (!Number.isFinite(Number(project.compute_time_seconds))) {
    throw new Error("Neon did not return compute_time_seconds.");
  }
  // compute_time_seconds is weighted by compute size (CU-seconds).
  const used = Number(project.compute_time_seconds) / HOUR;
  const elapsed = Math.max((now - start) / HOUR_MS, 1); // hours
  const total = (end - start) / HOUR_MS;
  const projected = (used / elapsed) * total;
  const perDay = (used / elapsed) * 24;
  const daysLeft = Math.max((end - now) / (24 * HOUR_MS), 0);
  const level =
    used >= urgent ? "urgent" : used >= alert ? "alert" : projected >= allowance ? "projected" : "ok";
  return {
    used: Math.round(used * 100) / 100,
    projected: Math.round(projected * 10) / 10,
    perDay: Math.round(perDay * 100) / 100,
    awakeHoursPerDay: Math.round((Number(project.active_time_seconds || 0) / HOUR / elapsed) * 24 * 10) / 10,
    daysLeft: Math.round(daysLeft * 10) / 10,
    allowance,
    alert,
    urgent,
    level,
  };
}

function message(result) {
  const summary = `Neon compute: ${result.used} of ${result.allowance} CU-hours used, about ${result.perDay} a day (database awake about ${result.awakeHoursPerDay} hours a day); projected ${result.projected} by month end (${result.daysLeft} days left).`;
  if (result.level === "urgent") {
    return { annotation: "error", text: `URGENT: ${summary} At ${result.allowance} the database is suspended until next month. Follow the Neon emergency plan in docs/NEON-USAGE-AND-COLLECTION-QUEUE.md.` };
  }
  if (result.level === "alert") {
    return { annotation: "error", text: `ALERT: ${summary} Reduce database wake-ups now (docs/NEON-USAGE-AND-COLLECTION-QUEUE.md).` };
  }
  if (result.level === "projected") {
    return { annotation: "error", text: `ALERT: ${summary} At this rate the allowance runs out before the month ends.` };
  }
  return { annotation: "notice", text: summary };
}

// Notify once per escalation (Board: no repeated identical notifications).
// The last level of the billing period is kept between runs in a small state
// file (restored by actions/cache); the run fails, and GitHub emails, only when
// the level is higher than last time. Every run still writes the summary.
const LEVEL_RANK = { ok: 0, projected: 1, alert: 2, urgent: 3 };

function shouldNotify(level, previous) {
  return (LEVEL_RANK[level] || 0) > (LEVEL_RANK[previous] || 0);
}

function stateFile(dir, periodStart) {
  return require("node:path").join(dir, `level-${String(periodStart).slice(0, 7)}`);
}

async function main() {
  const key = process.env.NEON_API_KEY;
  const projectId = process.env.NEON_PROJECT_ID;
  if (!key || !projectId) {
    console.log("::notice::NEON_API_KEY or NEON_PROJECT_ID is not set; the usage check is skipped.");
    return;
  }
  const response = await fetch(`https://console.neon.tech/api/v2/projects/${encodeURIComponent(projectId)}`, {
    headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`Neon API returned ${response.status}.`);
  const { project } = await response.json();
  const result = assessUsage(project, new Date(), {
    allowance: process.env.NEON_CU_HOURS_ALLOWANCE,
    alert: process.env.NEON_CU_HOURS_ALERT,
    urgent: process.env.NEON_CU_HOURS_URGENT,
  });
  const fs = require("node:fs");
  const dir = process.env.NEON_USAGE_STATE_DIR || ".neon-usage";
  const file = stateFile(dir, project.consumption_period_start);
  let previous = "ok";
  try {
    previous = fs.readFileSync(file, "utf8").trim() || "ok";
  } catch {
    // First run of the billing period.
  }
  const notify = shouldNotify(result.level, previous);
  const { annotation, text } = message(result);
  console.log(`::${notify ? annotation : "notice"}::${text}${notify ? "" : ` (already reported: ${previous})`}`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
  }
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, LEVEL_RANK[result.level] > LEVEL_RANK[previous] ? result.level : previous);
  if (notify) process.exitCode = 1;
}

if (require.main === module) {
  main().catch((error) => {
    console.log(`::error::${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { assessUsage, message, shouldNotify, stateFile };
