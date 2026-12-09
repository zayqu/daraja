// Job data cleanup (owner rules, 3-4 Dec 2026). Applying to production needs
// the owner's approval of the exact change set from a dry run.
//
//   node scripts/job-data-cleanup.js --report out.md --json out.json
//       dry run: every record id, old -> new value, rule/reason and evidence,
//       plus the change-set fingerprint the owner approves.
//   node scripts/job-data-cleanup.js --apply --expect=N --approved=<fingerprint>
//       recomputes the plan; writes only if it is exactly the approved change
//       set, in one transaction (any changed record stops the whole run).
//   node scripts/job-data-cleanup.js --rollback=<fingerprint>
//       restores the original values of that applied change set (audited).
const fs = require("node:fs");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");
const {
  CLEANUP_SOURCES,
  applyCleanupPlan,
  applyOverrides,
  buildCleanupPlan,
  buildDeadlinePlan,
  changeSetEntries,
  changeSetFingerprint,
  rollbackCleanupRun,
  validateOverrides,
} = require("../scraper/lib/job-cleanup");

const OVERRIDES_PATH = path.join(__dirname, "..", "data", "job-cleanup-overrides.json");

function arg(args, name) {
  const found = args.find((value) => value.startsWith(`--${name}=`));
  if (found) return found.slice(name.length + 3);
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : undefined;
}

function cell(value) {
  return String(value ?? "").replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
}

async function buildPlan(prisma, overrides) {
  const jobs = await prisma.job.findMany({
    where: { source: { in: CLEANUP_SOURCES } },
    select: { id: true, slug: true, source: true, title: true, company: true, active: true, sourceUrl: true },
    orderBy: [{ source: "asc" }, { createdAt: "asc" }],
  });
  const plan = buildCleanupPlan(jobs);
  // Deadline time zone: current and upcoming records from any source.
  const dated = await prisma.job.findMany({
    where: { deadline: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }, adminEditedAt: null },
    select: { id: true, slug: true, source: true, title: true, deadline: true, active: true, moderationStatus: true, adminEditedAt: true, sourceUrl: true },
    orderBy: { deadline: "asc" },
  });
  const deadlines = buildDeadlinePlan(dated.map((job) => ({ ...job, live: job.active && job.moderationStatus === "PUBLISHED" })));
  deadlines.sort((a, b) => Number(b.live) - Number(a.live));
  plan.auto.push(...deadlines);
  const ids = (overrides.records || []).map((item) => item.id);
  const current = await prisma.job.findMany({
    where: { id: { in: ids } },
    select: { id: true, slug: true, source: true, title: true, company: true, deadline: true, active: true, sourceUrl: true },
  });
  const verified = applyOverrides(plan, overrides, new Map(current.map((job) => [job.id, job])));
  // Live status for every planned record (live jobs are listed first).
  const status = await prisma.job.findMany({
    where: { id: { in: verified.auto.map((item) => item.id) } },
    select: { id: true, active: true, moderationStatus: true },
  });
  const live = new Map(status.map((job) => [job.id, job.active && job.moderationStatus === "PUBLISHED"]));
  for (const item of verified.auto) item.live = Boolean(live.get(item.id));
  verified.auto.sort((a, b) => Number(b.live) - Number(a.live));
  return { plan: verified, checked: jobs.length };
}

function writeReport(file, plan, fingerprint) {
  const lines = [
    "# Job data cleanup: dry-run change set",
    "",
    `Generated ${new Date().toISOString()}. Change-set fingerprint: \`${fingerprint}\``,
    "",
    `Corrections: ${changeSetEntries(plan).length} field changes on ${plan.auto.length} plan items (${plan.auto.filter((item) => item.live).length} live). Need a person: ${plan.manual.length}.`,
    "",
    "| # | Live | Job id | Source | Field | Original | Proposed | Rule / reason | Evidence |",
    "|---|---|---|---|---|---|---|---|---|",
  ];
  let n = 0;
  for (const item of plan.auto) {
    for (const field of Object.keys(item.change)) {
      n += 1;
      const why = item.reason ? `${item.rules.join(", ")}: ${item.reason}` : item.rules.join(", ");
      lines.push(`| ${n} | ${item.live ? "yes" : ""} | ${item.id} | ${cell(item.source)} | ${field} | ${cell(item.before[field])} | ${cell(item.after[field])} | ${cell(why)} | ${cell(item.evidence || item.sourceUrl)} |`);
    }
  }
  lines.push("", "## Need a person (not changed)", "", "| Job id | Live | Source | Title | Employer | Reason | Source link |", "|---|---|---|---|---|---|---|");
  for (const item of plan.manual) {
    lines.push(`| ${item.id} | ${item.active ? "active" : ""} | ${cell(item.source)} | ${cell(item.title)} | ${cell(item.company).slice(0, 80)} | ${cell(item.reasons.join("; "))} | ${cell(item.sourceUrl)} |`);
  }
  fs.writeFileSync(file, `${lines.join("\n")}\n`);
}

async function main() {
  const args = process.argv.slice(2);
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  try {
    const rollback = arg(args, "rollback");
    if (rollback) {
      const result = await rollbackCleanupRun(prisma, rollback);
      console.log(`Restored ${result.restored} records.`);
      for (const line of result.skipped) console.log(`SKIPPED ${line}`);
      return;
    }
    // Validate before touching the database: a bad overrides file stops the run.
    const overrides = validateOverrides(JSON.parse(fs.readFileSync(OVERRIDES_PATH, "utf8")));
    const { plan, checked } = await buildPlan(prisma, overrides);
    const fingerprint = changeSetFingerprint(plan);
    const changes = changeSetEntries(plan).length;
    console.log(`Checked ${checked} jobs. Plan items: ${plan.auto.length} (${plan.auto.filter((item) => item.live).length} live), field changes: ${changes}. Need a person: ${plan.manual.length}.`);
    console.log(`Change-set fingerprint: ${fingerprint}`);
    for (const item of plan.auto) {
      for (const field of Object.keys(item.change)) {
        console.log(`${item.live ? "LIVE " : ""}${item.id} [${item.source}] ${field}: "${item.before[field]}" -> "${item.after[field]}" (${item.rules.join(", ")})${item.evidence ? ` evidence: ${item.evidence}` : ""}`);
      }
    }
    for (const item of plan.manual) {
      console.log(`CHECK ${item.id} [${item.source}] "${item.title}" / "${item.company}": ${item.reasons.join("; ")}`);
    }
    const reportFile = arg(args, "report");
    if (reportFile) writeReport(reportFile, plan, fingerprint);
    const jsonFile = arg(args, "json");
    if (jsonFile) fs.writeFileSync(jsonFile, JSON.stringify({ fingerprint, changes: changeSetEntries(plan), plan }, null, 2));
    if (!args.includes("--apply")) return;
    const expect = Number(arg(args, "expect"));
    const approved = arg(args, "approved");
    if (approved !== fingerprint) {
      throw new Error(`Refusing to apply: this change set (${fingerprint}) is not the approved one (${approved || "none"}). Re-run the dry run and get approval.`);
    }
    if (expect !== changes) throw new Error(`Refusing to apply: ${changes} field changes planned, approved --expect=${expect}.`);
    const applied = await applyCleanupPlan(prisma, plan, { fingerprint });
    console.log(`Applied ${applied} plan items (${changes} field changes). Rollback: --rollback=${fingerprint}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
