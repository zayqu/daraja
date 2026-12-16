require("dotenv").config();
const { syncPublicAudience } = require("../lib/whatsapp-channel-audience.cjs");

const { sendJobAlertDigests } = require("./lib/alerts");
const {
  archiveExpiredJobs,
  closeJobs,
  createPrismaClient,
  expireFeaturedJobs,
  saveJobs,
} = require("./lib/store");
const {
  createHealthReport,
  sanitizeError,
  writeHealthReport,
} = require("./lib/health");
const { collectDiscoveryFeedJobs } = require("./sources/discovery-feed");
const { collectAjiraJobs } = require("./sources/ajira");
const { collectAjiraWebJobs } = require("./sources/ajiraweb");
const { collectCrdbJobs } = require("./sources/crdb");
const { collectNmbJobs } = require("./sources/nmb");
const { collectReliefWebJobs } = require("./sources/reliefweb");
const { collectSmartRecruitersJobs } = require("./sources/platforms/smartrecruiters");
const { collectWorkdayJobs } = require("./sources/platforms/workday");
const { collectGreenhouseJobs } = require("./sources/platforms/greenhouse");
const { collectVerifiedAgencyJobs } = require("./sources/verified-agency");
const { summarizeClassifications } = require("./lib/categories");
const { summarizeWorkLevels } = require("./lib/work-levels");
const { CLOSED_NOTE, verifyLeadsAtEmployers } = require("./lib/lead-verification");
const {
  applySourceSettings,
  getSourceCatalog,
  loadSourceSettings,
} = require("./lib/source-settings");
const { loadCategories } = require("./lib/categories");
const { configurePolicy, sourceCollection } = require("./lib/job-policy");

// The HTTP status in an adapter error, when the source lists it as "denied".
function deniedHttpStatus(sourceId, error) {
  const match = String(error?.message || "").match(/\bHTTP (\d{3})\b/);
  const status = match ? Number(match[1]) : 0;
  return status && sourceCollection(sourceId).deniedStatuses.includes(status) ? status : 0;
}
const { prepareVerifiedVacancies } = require("./lib/verified-publication");
const {
  drainQueue,
  enqueueBatch,
  isDatabaseUnavailable,
  probeDatabase,
  queueStatus,
} = require("./lib/collection-queue");

const QUEUE_ALERT_HOURS = 24;

// Admin review rules from /admin/settings (SiteSetting rows).
async function loadReviewRules(prisma) {
  if (!prisma?.siteSetting) return {};
  try {
    const rows = await prisma.siteSetting.findMany({
      where: { key: { in: ["review.blockPhrases", "review.holdPhrases"] } },
    });
    const value = (key) => rows.find((row) => row.key === key)?.value;
    return { blockPhrases: value("review.blockPhrases"), holdPhrases: value("review.holdPhrases") };
  } catch (error) {
    console.error("Review rules unavailable; using built-in rules only:", error.message);
    return {};
  }
}
const {
  createPageRenderer,
  deepenApplicationUrl,
} = require("./lib/source-page");

// Apply must open where the application starts, not another description
// page, so every source's application link is followed to its deepest
// working destination before saving.
async function deepenApplicationUrls(jobs, { render, concurrency = 4 } = {}) {
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const job = jobs[next];
      next += 1;
      const seedUrl = job.applicationUrl || job.sourceUrl;
      if (!seedUrl || seedUrl.startsWith("mailto:")) continue;
      try {
        const resolvedUrl = await deepenApplicationUrl(seedUrl, { render });
        if (job.applicationUrl || resolvedUrl !== job.sourceUrl) {
          job.applicationUrl = resolvedUrl;
        }
      } catch {
        // Keep the verified link the adapter found, or leave it unresolved.
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, worker));
}
const {
  enrichJobsWithOfficialEmployerMedia,
} = require("./lib/employer-media");

const adapters = {
  "discovery-feed": (source) => collectDiscoveryFeedJobs(source),
  ajira: (_source, { renderer }) => collectAjiraJobs({ render: renderer.render }),
  ajiraweb: () => collectAjiraWebJobs(),
  crdb: () => collectCrdbJobs(),
  nmb: () => collectNmbJobs(),
  reliefweb: () => collectReliefWebJobs(),
  // Reusable platform readers (Phase 3.3): employer settings come from the
  // source's `platform` block in the catalogue.
  smartrecruiters: (source) => collectSmartRecruitersJobs(source),
  workday: (source) => collectWorkdayJobs(source),
  greenhouse: (source) => collectGreenhouseJobs(source),
  "verified-agency": (source, { renderer }) =>
    collectVerifiedAgencyJobs(source, { render: renderer.render }),
};

function getRequestedSources(args) {
  const requested = args
    .filter((argument) => argument.startsWith("--source="))
    .flatMap((argument) => argument.slice("--source=".length).split(","))
    .filter(Boolean);
  return new Set(requested);
}

// What a reader reported about its collection, as save-step options. An
// incomplete collection (postings it could not read) never closes jobs.
function saveOptions(sourceHealth = {}) {
  return {
    archiveEmptySnapshot: sourceHealth?.archiveEmptySnapshot === true,
    snapshotComplete: sourceHealth?.incompleteSnapshot !== true,
    completeSnapshot: sourceHealth?.completeSnapshot === true,
  };
}

function assertRunHealth(summaries, failures) {
  if (!summaries.length) {
    throw new Error(`All enabled sources failed: ${JSON.stringify(failures)}`);
  }

  if (failures.length) {
    throw new Error(
      `Some sources failed; ${summaries.length} successful source result(s) ` +
      `were preserved: ${JSON.stringify(failures)}`
    );
  }
}

async function runScrapers({ dryRun = false, requestedSources = new Set() } = {}) {
  const startedAt = new Date();
  const client = dryRun ? null : createPrismaClient();
  // Batch B: find out first whether the database answers. If not, collect
  // anyway and keep the results in the collection queue for the next run.
  const probe = dryRun ? { ok: false } : await probeDatabase(client);
  let offline = !dryRun && !probe.ok;
  if (offline) console.warn(`Database unavailable (${probe.reason}); vacancies will be queued, not saved.`);
  const prisma = offline ? null : client;
  const settings = await loadSourceSettings(prisma);
  const catalogue = applySourceSettings(getSourceCatalog(), settings);
  await loadCategories(prisma);
  configurePolicy({ sources: catalogue, ...(await loadReviewRules(prisma)) });
  const enabledSources = catalogue.filter(
    (source) =>
      source.enabled &&
      source.adapter &&
      (!requestedSources.size || requestedSources.has(source.id))
  );
  if (!enabledSources.length) {
    await client?.$disconnect?.();
    throw new Error("No enabled scraper source matched the request.");
  }

  // Government pages are rendered client-side; reserve enough shared browser
  // reads for those original notices and any agency verification pages.
  const renderer = createPageRenderer({
    budget: Number.parseInt(process.env.EMPLOYER_PAGE_RENDER_BUDGET || "60", 10),
  });
  const summaries = [];
  const failures = [];
  const warnings = [];
  const lifecycle = { archivedExpired: 0 };
  // Phase 3.5: platform reads used to check discovery leads at the employer's
  // own advert, shared by all discovery sources in one run.
  const leadBudget = { remaining: Number.parseInt(process.env.LEAD_VERIFICATION_BUDGET || "20", 10) };
  const mediaSearchBudget = {
    remaining: Number.parseInt(
      process.env.EMPLOYER_MEDIA_SEARCH_BUDGET || "8",
      10
    ),
  };
  let alerts = null;
  const queue = { queued: [], replay: null };

  try {
    if (!dryRun && !offline) {
      // Saved first, so queued (older) snapshots never overwrite this run's data.
      queue.replay = await drainQueue(prisma, saveJobs);
      if (queue.replay.replayed.length) {
        console.log(`Collection queue: replayed ${queue.replay.replayed.length} batch(es)`);
      }
      if (queue.replay.failed) {
        warnings.push({ source: "collection-queue", warning: `Replay stopped: ${queue.replay.failed.error}` });
      }
    }
    if (!dryRun && !offline) {
      try {
        const audience = await syncPublicAudience(prisma);
        if (audience.status === "updated") console.log(`WhatsApp Channel public audience: ${audience.label} (rounded)`);
      } catch (error) {
        warnings.push({ source: "whatsapp-audience", warning: "Audience snapshot not updated; manual setting retained" });
      }
      try {
        lifecycle.archivedExpired = await archiveExpiredJobs(prisma);
        const featuredEnded = await expireFeaturedJobs(prisma);
        if (featuredEnded) console.log(`Lifecycle: ${featuredEnded} paid featured placement(s) ended`);
        console.log(
          `Lifecycle: ${lifecycle.archivedExpired} expired ` +
          `vacanc${lifecycle.archivedExpired === 1 ? "y" : "ies"} archived`
        );
      } catch (error) {
        failures.push({
          source: "job-lifecycle",
          error: sanitizeError(error.message),
        });
        console.error("Job lifecycle maintenance failed:", error);
      }
    }

    for (const source of enabledSources) {
      console.log(`Starting ${source.name}${dryRun ? " (dry run)" : ""}...`);
      const sourceStartedAt = Date.now();
      try {
        const collect = adapters[source.adapter];
        if (!collect) throw new Error(`Unknown adapter: ${source.adapter}`);
        const jobs = await collect(source, { renderer });
        // Discovery leads: a board-supplied link is never followed. When it
        // names a posting on a platform Daraja reads, that posting is read
        // from the platform's own API (Phase 3.5); no employer media is
        // collected for leads.
        const leadCheck = source.adapter === "discovery-feed"
          ? await verifyLeadsAtEmployers(jobs, { budget: leadBudget })
          : null;
        if (source.adapter !== "discovery-feed") {
          await deepenApplicationUrls(jobs, { render: renderer.render });
          await enrichJobsWithOfficialEmployerMedia(jobs, {
            source: source.id,
            prisma: offline ? null : prisma,
            searchBudget: mediaSearchBudget,
            blockedHosts: source.publishPolicy?.hideSourceBranding
              ? source.discovery?.allowedHosts || []
              : [],
          });
        }
        const sourceHealth = jobs.health || {};
        const prepared = prepareVerifiedVacancies(jobs);
        if (prepared.held.length) {
          warnings.push({
            source: source.id,
            warning: `${prepared.held.length} vacancy(ies) held for missing original-source verification or required facts`,
          });
        }
        let queuedSummary = null;
        const queueBatch = (reason) => {
          const batch = enqueueBatch(source.id, prepared.jobs, { reason });
          queue.queued.push({ source: source.id, jobs: prepared.jobs.length, batch: batch?.name || null });
          warnings.push({ source: source.id, warning: `Database unavailable: ${prepared.jobs.length} vacancy(ies) queued for the next run` });
          if (batch?.compacted && (batch.compacted.expired || batch.compacted.duplicates)) {
            warnings.push({ source: "collection-queue", warning: `Removed ${batch.compacted.expired} expired and ${batch.compacted.duplicates} duplicate queued vacancy(ies): ${JSON.stringify(batch.compacted.bySource)}` });
          }
          if (batch?.dropped?.length) {
            warnings.push({ source: "collection-queue", warning: `Queue full or expired: dropped ${batch.dropped.length} old batch(es): ${batch.dropped.join(", ")}` });
          }
          return { source: source.id, found: prepared.jobs.length, queued: prepared.jobs.length, created: 0, updated: 0 };
        };
        if (!dryRun && offline && prepared.jobs.length) queuedSummary = queueBatch("database unavailable at start");
        const saveOrQueue = async () => {
          try {
            return await saveJobs(prisma, prepared.jobs, source.id, saveOptions(sourceHealth));
          } catch (error) {
            if (!isDatabaseUnavailable(error)) throw error;
            offline = true;
            return queueBatch(sanitizeError(error.message));
          }
        };
        const summary = queuedSummary || (dryRun
          ? {
              source: source.id,
              found: prepared.jobs.length,
              heldForVerification: prepared.held.length,
              sample: jobs.slice(0, 3).map(
                ({
                  title,
                  company,
                  deadline,
                  sourceUrl,
                  applicationUrl,
                  companyLogo,
                  representativeImage,
                }) => ({
                  title,
                  company,
                  deadline,
                  sourceUrl,
                  applicationUrl,
                  companyLogo,
                  representativeImage,
                })
              ),
            }
          : sourceHealth.preserveExisting && jobs.length === 0
            ? {
                source: source.id,
                found: 0,
                created: 0,
                updated: 0,
                archived: 0,
                preserved: true,
              }
            : offline
              ? { source: source.id, found: 0, created: 0, updated: 0, queued: 0 }
              : await saveOrQueue());
        let leadsClosed = 0;
        if (leadCheck?.closedSourceIds.length && !dryRun && !offline) {
          leadsClosed = await closeJobs(prisma, { source: source.id, sourceId: { in: leadCheck.closedSourceIds } }, CLOSED_NOTE);
        }
        summaries.push({
          ...summary,
          ...sourceHealth,
          ...(leadCheck ? { employerVerification: { ...leadCheck, closedSourceIds: undefined, leadsClosed } } : {}),
          heldForVerification: prepared.held.length,
          classification: summarizeClassifications(prepared.jobs),
          workLevels: summarizeWorkLevels(prepared.jobs).levels,
          durationMs: Date.now() - sourceStartedAt,
        });
        if (leadCheck?.checked) {
          warnings.push({
            source: source.id,
            warning: `Employer advert check: ${leadCheck.verified} verified at the employer's own advert, ` +
              `${leadCheck.closed} closed by the employer (${leadsClosed} closed here), ${leadCheck.mismatch} different role or place, ` +
              `${leadCheck.unreadable} not readable this run; ${leadCheck.unsupported} need a person (email, website or other platform)`,
          });
        }
        if (sourceHealth.unverified) {
          warnings.push({
            source: source.id,
            warning: `${sourceHealth.unverified} government vacancy notice(s) remain unverified` +
              (sourceHealth.verificationFailures
                ? `: ${sourceHealth.verificationFailures.missingDetailUrl} without a public detail link; ` +
                  `${sourceHealth.verificationFailures.detailUnavailable} detail pages unavailable; ` +
                  `${sourceHealth.verificationFailures.unsafeRedirect} unsafe redirects; ` +
                  `${sourceHealth.verificationFailures.incompleteOrConflictingFacts} with incomplete or conflicting facts`
                : ""),
          });
        }
        if (sourceHealth.unresolved) {
          warnings.push({
            source: source.id,
            warning:
              `${sourceHealth.unresolved} of ${sourceHealth.discovered} ` +
              "discovered official vacancy links could not be resolved",
          });
        }
        if (sourceHealth.incompleteSnapshot) {
          warnings.push({
            source: source.id,
            warning: `${sourceHealth.skipped || "Some"} posting(s) could not be read; jobs missing from this run were not closed`,
          });
        }
        if (sourceHealth.preserveExisting && jobs.length === 0) {
          warnings.push({
            source: source.id,
            warning:
              "No verified vacancies were discovered; existing records were preserved",
          });
        }
        console.log(JSON.stringify(summary));
      } catch (error) {
        // Some sites refuse the hosted runner now and then (ReliefWeb 406,
        // Fursa and AjiraWeb 415). The statuses that mean this are set per
        // source (collection.deniedStatuses): keep the last known vacancies,
        // warn, and do not fail imports from independent sources.
        const deniedStatus = deniedHttpStatus(source.id, error);
        if (deniedStatus) {
          warnings.push({
            source: source.id,
            warning: `${source.name} denied this run (HTTP ${deniedStatus}); existing jobs preserved, retry on next schedule`,
          });
          summaries.push({
            source: source.id,
            found: 0,
            created: 0,
            updated: 0,
            archived: 0,
            preserved: true,
            durationMs: Date.now() - sourceStartedAt,
          });
          console.warn(`${source.name}: HTTP ${deniedStatus}, preserving existing records.`);
        } else {
          // "fetch failed" hides the real reason (TLS chain, DNS, reset) in
          // error.cause; report it so a recurring failure has a known cause.
          const cause = error?.cause ? ` (${[error.cause.code, error.cause.message].filter(Boolean).join(": ")})` : "";
          failures.push({
            source: source.id,
            error: sanitizeError(`${error.message}${cause}`),
          });
          console.error(`${source.name} failed:`, error);
        }
      }
    }
    if (!dryRun && !offline && summaries.length) {
      try {
        alerts = await sendJobAlertDigests(prisma);
      } catch (error) {
        failures.push({
          source: "job-alerts",
          error: sanitizeError(error.message),
        });
        console.error("Job alert delivery failed:", error);
      }
    }
  } finally {
    const status = queueStatus();
    const oldestAt = status.oldest ? Number(status.oldest.split("-")[1]) : null;
    if (oldestAt && Date.now() - oldestAt > QUEUE_ALERT_HOURS * 3600 * 1000) {
      // Queued for over a day: fail the run so GitHub emails the owner.
      failures.push({ source: "collection-queue", error: `Vacancies have waited over ${QUEUE_ALERT_HOURS}h for the database (${status.batches} batch(es))` });
    }
    const report = createHealthReport({
      startedAt,
      dryRun,
      lifecycle,
      summaries,
      failures,
      warnings,
      alerts,
    });
    report.collectionQueue = { offline, queued: queue.queued, replayed: queue.replay?.replayed?.length || 0, ...status };
    try {
      writeHealthReport(report);
      console.log(`SCRAPER_HEALTH ${JSON.stringify(report)}`);
    } finally {
      await renderer.close().catch(() => {});
      await client?.$disconnect();
    }
  }

  assertRunHealth(summaries, failures);
  return summaries;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  runScrapers({
    dryRun: args.includes("--dry-run"),
    requestedSources: getRequestedSources(args),
  }).then(
    () => process.exit(0),
    (error) => {
      console.error("Scraper run failed:", error);
      process.exit(1);
    }
  );
}

module.exports = {
  assertRunHealth,
  saveOptions,
  deniedHttpStatus,
  getRequestedSources,
  getSourceCatalog,
  runScrapers,
};
