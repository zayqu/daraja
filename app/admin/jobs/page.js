import Link from "next/link";
import WhatsAppVacancyDraft from "@/components/admin/WhatsAppVacancyDraft";
import { buildPublicJobWhere } from "@/lib/job-query";
import { recentVacancyStart } from "@/lib/vacancy-share.mjs";
import { SITE_ORIGIN } from "@/lib/site-config";
import AdminRowActions, { BulkActions } from "@/components/admin/AdminRowActions";
import { JobStatusBadge, PageHeader, Pagination, Panel, formatDate, pageNumber } from "@/components/dashboard/DashboardUi";
import styles from "@/components/dashboard/dashboard.module.css";
import { requireAdminPage } from "@/lib/admin-guard";
import { getCategoryNames } from "@/lib/public-jobs";
import prisma from "@/lib/prisma";
import { closedJobsWhere, reviewQueueWhere } from "@/lib/admin-queue";
import { hasInternalReviewText } from "@/lib/job-text";
import sourceSettingsModule from "@/scraper/lib/source-settings";

const { getSourceCatalog } = sourceSettingsModule;
const SOURCE_NAMES = Object.fromEntries(getSourceCatalog().map((item) => [item.id, item.name]));
const sourceName = (id) => (id === "daraja" ? "Posted on Daraja" : SOURCE_NAMES[id] || id);

export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;
const STATUS_FILTERS = [
  ["", "All jobs"],
  ["live", "Live"],
  ["PENDING_REVIEW", "Needs review"],
  ["closed", "Closed"],
  ["REJECTED", "Rejected"],
  ["ARCHIVED", "Archived"],
];

function statusWhere(status) {
  if (status === "live") return { moderationStatus: "PUBLISHED", active: true };
  if (status === "closed") return closedJobsWhere();
  if (status === "PENDING_REVIEW") return reviewQueueWhere();
  if (["REJECTED", "ARCHIVED", "DRAFT"].includes(status)) return { moderationStatus: status };
  return {};
}

function jobActions(job) {
  const moderate = `/api/admin/jobs/${job.id}/moderate`;
  const actions = [];
  const listedWithoutDeadline = !job.deadline && job.listingExpiresAt && job.moderationStatus === "PUBLISHED";
  if (listedWithoutDeadline) {
    actions.push({
      label: "Extend 14 days",
      method: "POST",
      url: `/api/admin/jobs/${job.id}/extend`,
      extendListing: { until: formatDate(job.listingExpiresAt) },
      tone: job.active ? undefined : "primary",
    });
  } else if (job.moderationStatus !== "PUBLISHED" || !job.active) {
    actions.push({
      label: "Review & publish",
      url: moderate,
      body: { status: "PUBLISHED" },
      verifySource: true,
      review: {
        title: job.title,
        company: job.company,
        deadline: job.deadline ? formatDate(job.deadline) : "",
        source: sourceName(job.source),
        sourceUrl: job.sourceUrl || "",
        applicationUrl: (job.applicationUrl || "").replace(/^mailto:/, ""),
        needsDescription: hasInternalReviewText(job.description),
        editUrl: `/admin/jobs/${job.id}#job-description`,
      },
      tone: "primary",
    });
  }
  if (job.moderationStatus === "PENDING_REVIEW") {
    actions.push({ label: "Reject", url: moderate, body: { status: "REJECTED" }, askReason: "Why is this job rejected?" });
  }
  if (job.moderationStatus !== "ARCHIVED") {
    actions.push({ label: "Archive", url: moderate, body: { status: "ARCHIVED" }, askReason: "Why is this job being removed from the site?" });
  }
  actions.push({
    label: "Delete",
    method: "DELETE",
    url: `/api/admin/jobs/${job.id}`,
    confirm:
      job.source === "daraja"
        ? `Permanently delete "${job.title}"? This cannot be undone.`
        : `Permanently delete "${job.title}"? It came from ${job.source}, so the next scrape may add it again. Archive keeps it off the site for good.`,
    tone: "danger",
  });
  return actions;
}

export default async function AdminJobsPage({ searchParams }) {
  await requireAdminPage("/admin/jobs");
  const params = await searchParams;
  const prepareShare = params?.share === "whatsapp";
  const now = new Date();
  const shareJobs = prepareShare ? await prisma.job.findMany({
    where: { ...buildPublicJobWhere("active", now), createdAt: { gte: recentVacancyStart(now), lte: now } },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: 201,
    select: { id: true, slug: true, title: true, company: true, deadline: true, listingExpiresAt: true, active: true, moderationStatus: true, createdAt: true },
  }) : [];
  const q = String(params?.q || "").trim().slice(0, 120);
  const status = String(params?.status || "");
  const categories = await getCategoryNames();
  const category = String(params?.category || "").slice(0, 100);
  const source = String(params?.source || "").slice(0, 80);
  const page = pageNumber(params?.page);

  const where = {
    ...statusWhere(status),
    ...(category ? { category } : {}),
    ...(source ? { source } : {}),
    ...(q
      ? {
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { company: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, jobs, sources] = await Promise.all([
    prisma.job.count({ where }),
    prisma.job.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        slug: true,
        title: true,
        company: true,
        location: true,
        category: true,
        source: true,
        sourceUrl: true,
        applicationUrl: true,
        description: true,
        deadline: true,
        deadlineWording: true,
        listingExpiresAt: true,
        active: true,
        moderationStatus: true,
        adminEditedAt: true,
        createdAt: true,
      },
    }),
    prisma.job.groupBy({ by: ["source"], _count: { _all: true }, orderBy: { source: "asc" } }),
  ]);

  return (
    <>
      <PageHeader
        title="Jobs"
        description="Every vacancy on Daraja: scraped, employer-submitted and posted by you."
        actions={
          <>
            {!prepareShare && <Link className={styles.button} href="/admin/jobs?share=whatsapp" prefetch={false}>Prepare WhatsApp post</Link>}
            <Link className={styles.buttonPrimary} href="/admin/jobs/new">Post a job</Link>
          </>
        }
      />

      {prepareShare && (
        <Panel title="WhatsApp vacancy draft">
          <WhatsAppVacancyDraft jobs={shareJobs.slice(0, 200)} origin={SITE_ORIGIN} asOf={now.getTime()} truncated={shareJobs.length > 200} />
        </Panel>
      )}

      <Panel
        flush
        title={`${total} job${total === 1 ? "" : "s"}`}
        actions={
          <form className={styles.filters} method="get">
            <input className={styles.input} type="search" name="q" defaultValue={q} placeholder="Search title or company" aria-label="Search jobs" />
            <select className={styles.select} name="status" defaultValue={status} aria-label="Status">
              {STATUS_FILTERS.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
            <select className={styles.select} name="category" defaultValue={category} aria-label="Category">
              <option value="">All categories</option>
              {categories.map((value) => (
                <option key={value} value={value}>{value}</option>
              ))}
            </select>
            <select className={styles.select} name="source" defaultValue={source} aria-label="Source">
              <option value="">All sources</option>
              {sources.map((entry) => (
                <option key={entry.source} value={entry.source}>
                  {sourceName(entry.source)} ({entry._count._all})
                </option>
              ))}
            </select>
            <button className={styles.button} type="submit">Filter</button>
          </form>
        }
      >
        {jobs.length ? (
          <>
            <form id="bulk-jobs" hidden />
            <BulkActions
              formId="bulk-jobs"
              url="/api/admin/jobs"
              actions={[
                { label: "Archive", status: "ARCHIVED", askReason: "Why are these jobs being removed from the site?" },
                { label: "Reject", status: "REJECTED", askReason: "Why are these jobs rejected?" },
              ]}
            />
            <div className={styles.tableWrap}>
              <table className={`${styles.table} ${styles.stackOnMobile}`}>
                <thead>
                  <tr>
                    <th aria-label="Select" />
                    <th>Job</th>
                    <th>Category</th>
                    <th>Source</th>
                    <th>Deadline</th>
                    <th>Status</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {jobs.map((job) => (
                    <tr key={job.id}>
                      <td className={styles.selectCell}>
                        <input type="checkbox" name="ids" value={job.id} form="bulk-jobs" aria-label={`Select ${job.title}`} />
                      </td>
                      <td data-label="Job">
                        <Link className={styles.primaryCell} href={`/admin/jobs/${job.id}`}>{job.title}</Link>
                        <span className={styles.subtle}>
                          {job.company} · {job.location}
                          {job.adminEditedAt ? " · edited by admin" : ""}
                        </span>
                      </td>
                      <td data-label="Category">{job.category}</td>
                      <td data-label="Source">{sourceName(job.source)}</td>
                      <td data-label="Deadline">
                        {job.deadline ? (
                          formatDate(job.deadline)
                        ) : job.listingExpiresAt ? (
                          <>
                            {job.deadlineWording === "OPEN_UNTIL_FILLED" ? "Open until filled" : "Not specified"}
                            <span className={styles.subtle}>Listed until {formatDate(job.listingExpiresAt)}</span>
                          </>
                        ) : (
                          "Not specified"
                        )}
                      </td>
                      <td data-label="Status"><JobStatusBadge status={job.moderationStatus} active={job.active} /></td>
                      <td>
                        <AdminRowActions
                          actions={jobActions(job)}
                          links={[
                            { label: "Edit", href: `/admin/jobs/${job.id}` },
                            { label: "View on site", href: `/jobs/${job.slug}`, external: true },
                          ]}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p className={styles.empty}>No jobs match these filters.</p>
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} basePath="/admin/jobs" params={{ q, status, category, source }} />
      </Panel>
    </>
  );
}
