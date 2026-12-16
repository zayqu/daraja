const {
  appendFileSync,
  mkdirSync,
  writeFileSync,
} = require("node:fs");
const { dirname } = require("node:path");

function sanitizeError(value) {
  return String(value || "Unknown error")
    .replace(
      /(?:postgres(?:ql)?|https?):\/\/[^@\s]+@/gi,
      (match) => `${match.split("://")[0]}://[redacted]@`
    )
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
    .slice(0, 1000);
}

function createHealthReport({
  startedAt,
  finishedAt = new Date(),
  dryRun = false,
  lifecycle = { archivedExpired: 0 },
  summaries = [],
  failures = [],
  warnings = [],
  alerts = null,
}) {
  const successfulSources = summaries.length;
  const status = failures.length
    ? successfulSources
      ? "degraded"
      : "failed"
    : warnings.length
      ? "degraded"
      : "healthy";

  return {
    schemaVersion: 1,
    status,
    dryRun,
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    durationMs: Math.max(0, finishedAt.getTime() - startedAt.getTime()),
    lifecycle,
    sources: summaries,
    failures: failures.map((failure) => ({
      source: failure.source,
      error: sanitizeError(failure.error),
    })),
    warnings: warnings.map((warning) => ({
      source: warning.source,
      warning: sanitizeError(warning.warning),
    })),
    alerts,
  };
}

function renderHealthSummary(report) {
  const icon = {
    healthy: "✅",
    degraded: "⚠️",
    failed: "❌",
  }[report.status];
  const rows = report.sources.length
    ? report.sources
        .map(
          (source) =>
            `| ${source.source} | ${source.found ?? 0} | ` +
            `${source.created ?? "—"} | ${source.updated ?? "—"} | ` +
            `${source.heldForReview ?? "—"} | ${source.blocked ?? "—"} | ` +
            `${source.crossSourceDuplicates ?? "—"} | ` +
            `${source.archived ?? "—"} | ${source.durationMs ?? "—"} |`
        )
        .join("\n")
    : "| No successful sources | 0 | — | — | — | — | — | — | — |";
  const failures = report.failures.length
    ? `\n### Failures\n${report.failures
        .map((failure) => `- **${failure.source}:** ${failure.error}`)
        .join("\n")}\n`
    : "";
  const warnings = report.warnings.length
    ? `\n### Warnings\n${report.warnings
        .map((warning) => `- **${warning.source}:** ${warning.warning}`)
        .join("\n")}\n`
    : "";
  const classificationRows = report.sources
    .filter((source) => source.classification)
    .map(
      (source) =>
        `| ${source.source} | ${source.classification.total} | ` +
        `${source.classification.needsReview} |`
    )
    .join("\n");
  const classifications = classificationRows
    ? `\n### Classification quality\n\n` +
      `| Source | Classified | Needs review |\n` +
      `| --- | ---: | ---: |\n${classificationRows}\n`
    : "";
  // Phase 3.4: how many collected vacancies each work level has, so gaps in
  // coverage (casual, vocational, no formal qualification) stay visible.
  const levelSources = report.sources.filter((source) => source.workLevels);
  const levelNames = ["professional", "entry-level", "vocational", "skilled", "casual", "no-formal-qualification", "unclassified"];
  const levelTotals = levelNames.map((level) =>
    levelSources.reduce((sum, source) => sum + (source.workLevels[level] || 0), 0));
  const workLevels = levelSources.length
    ? `\n### Work-level coverage\n\n` +
      `| Source | ${levelNames.join(" | ")} |\n` +
      `| --- |${levelNames.map(() => " ---: |").join("")}\n` +
      levelSources.map((source) =>
        `| ${source.source} | ${levelNames.map((level) => source.workLevels[level] || 0).join(" | ")} |`).join("\n") +
      `\n| **All sources** | ${levelTotals.map((total) => `**${total}**`).join(" | ")} |\n`
    : "";
  const verificationRows = report.sources
    .filter((source) => source.verificationFailures)
    .map(({ source, verificationFailures: reasons }) =>
      `| ${source} | ${reasons.missingDetailUrl ?? 0} | ` +
      `${reasons.detailUnavailable ?? 0} | ${reasons.unsafeRedirect ?? 0} | ` +
      `${reasons.incompleteOrConflictingFacts ?? 0} |`
    ).join("\n");
  const verification = verificationRows
    ? `\n### Original-notice verification blockers\n\n` +
      `| Source | No detail link | Page unavailable | Unsafe redirect | Incomplete or conflicting facts |\n` +
      `| --- | ---: | ---: | ---: | ---: |\n${verificationRows}\n`
    : "";

  return `## ${icon} Daraja scraper health: ${report.status}

- Runtime: ${report.durationMs} ms
- Expired vacancies archived: ${report.lifecycle.archivedExpired}
- Alert digests sent: ${report.alerts?.sent ?? 0}${report.alerts?.skipped ? " (delivery not configured)" : ""}

| Source | Found | Created | Updated | Held for review | Blocked | Merged duplicates | Archived | Duration (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
${rows}
${classifications}${workLevels}${verification}${warnings}${failures}`;
}

function writeHealthReport(report, {
  jsonPath = process.env.SCRAPER_HEALTH_REPORT,
  summaryPath = process.env.GITHUB_STEP_SUMMARY,
} = {}) {
  if (jsonPath) {
    mkdirSync(dirname(jsonPath), { recursive: true });
    writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  }
  if (summaryPath) {
    appendFileSync(summaryPath, `${renderHealthSummary(report)}\n`, "utf8");
  }
}

module.exports = {
  createHealthReport,
  renderHealthSummary,
  sanitizeError,
  writeHealthReport,
};
