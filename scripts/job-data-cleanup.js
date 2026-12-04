// Job title / employer cleanup (owner approval 3 Dec 2026 for the dry run;
// applying to production needs a separate owner approval).
//
//   node scripts/job-data-cleanup.js                  dry run: prints old -> new
//   node scripts/job-data-cleanup.js --json out.json  dry run + report file
//   node scripts/job-data-cleanup.js --apply --expect=N
//       applies only if exactly N automatic corrections are planned (the N
//       from the approved dry run), one audited transaction per job.
const fs = require("node:fs");
const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");
const path = require("node:path");
const { CLEANUP_SOURCES, applyCleanupPlan, applyOverrides, buildCleanupPlan, buildDeadlinePlan, validateOverrides } = require("../scraper/lib/job-cleanup");

const OVERRIDES_PATH = path.join(__dirname, "..", "data", "job-cleanup-overrides.json");

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const expect = Number((args.find((arg) => arg.startsWith("--expect=")) || "").split("=")[1]);
  const jsonIndex = args.indexOf("--json");
  // Validate before touching the database: a bad overrides file stops the run.
  const overrides = validateOverrides(JSON.parse(fs.readFileSync(OVERRIDES_PATH, "utf8")));
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  try {
    const jobs = await prisma.job.findMany({
      where: { source: { in: CLEANUP_SOURCES } },
      select: { id: true, slug: true, source: true, title: true, company: true, active: true, sourceUrl: true },
      orderBy: [{ source: "asc" }, { createdAt: "asc" }],
    });
    const plan = buildCleanupPlan(jobs);
    // Deadline time zone: current and upcoming records from any source.
    const dated = await prisma.job.findMany({
      where: { deadline: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }, adminEditedAt: null },
      select: { id: true, slug: true, source: true, title: true, deadline: true, active: true, moderationStatus: true, adminEditedAt: true },
      orderBy: { deadline: "asc" },
    });
    const deadlines = buildDeadlinePlan(dated.map((job) => ({ ...job, live: job.active && job.moderationStatus === "PUBLISHED" })));
    // Live records first.
    deadlines.sort((a, b) => Number(b.live) - Number(a.live));
    plan.auto.push(...deadlines);
    const overrideIds = (overrides.records || []).map((item) => item.id);
    const current = await prisma.job.findMany({
      where: { id: { in: overrideIds } },
      select: { id: true, slug: true, source: true, title: true, company: true, deadline: true, active: true },
    });
    const verified = applyOverrides(plan, overrides, new Map(current.map((job) => [job.id, job])));
    plan.auto = verified.auto;
    plan.manual = verified.manual;
    console.log(`Deadline time zone corrections: ${deadlines.length} (${deadlines.filter((item) => item.live).length} live).`);
    console.log(`Checked ${jobs.length} jobs. Automatic corrections: ${plan.auto.length}. Need a person: ${plan.manual.length}.`);
    for (const item of plan.auto) {
      for (const field of Object.keys(item.change)) {
        if (item.rules.includes("verified-override")) {
          console.log(`VERIFIED ${item.id} [${item.source}${item.active ? ", live" : ""}] ${field}: "${item.before[field]}" -> "${item.after[field]}" evidence: ${item.evidence}`);
          continue;
        }
        if (field === "deadline") {
          console.log(`AUTO ${item.id} [${item.source}${item.live ? ", LIVE" : ""}] deadline: ${item.before.deadline} -> ${item.after.deadline} "${item.title}"`);
          continue;
        }
        console.log(`AUTO ${item.id} [${item.source}${item.active ? ", live" : ""}] ${field}: "${item.before[field]}" -> "${item.after[field]}" (${item.rules.join(", ")})`);
      }
    }
    for (const item of plan.manual) {
      console.log(`CHECK ${item.id} [${item.source}${item.active ? ", live" : ""}] "${item.title}" / "${item.company}": ${item.reasons.join("; ")} ${item.sourceUrl || ""}`);
    }
    if (jsonIndex >= 0 && args[jsonIndex + 1]) fs.writeFileSync(args[jsonIndex + 1], JSON.stringify(plan, null, 2));
    if (!apply) return;
    if (expect !== plan.auto.length) {
      throw new Error(`Refusing to apply: planned ${plan.auto.length}, approved --expect=${expect}. Re-run the dry run.`);
    }
    const applied = await applyCleanupPlan(prisma, plan);
    console.log(`Applied ${applied} corrections.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
