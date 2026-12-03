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
const { CLEANUP_SOURCES, applyCleanupPlan, buildCleanupPlan } = require("../scraper/lib/job-cleanup");

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const expect = Number((args.find((arg) => arg.startsWith("--expect=")) || "").split("=")[1]);
  const jsonIndex = args.indexOf("--json");
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  try {
    const jobs = await prisma.job.findMany({
      where: { source: { in: CLEANUP_SOURCES } },
      select: { id: true, slug: true, source: true, title: true, company: true, active: true, sourceUrl: true },
      orderBy: [{ source: "asc" }, { createdAt: "asc" }],
    });
    const plan = buildCleanupPlan(jobs);
    console.log(`Checked ${jobs.length} jobs. Automatic corrections: ${plan.auto.length}. Need a person: ${plan.manual.length}.`);
    for (const item of plan.auto) {
      for (const field of Object.keys(item.change)) {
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
