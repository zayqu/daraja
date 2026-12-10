import Link from "next/link";
import { notFound } from "next/navigation";
import AdminRowActions from "@/components/admin/AdminRowActions";
import JobForm from "@/components/admin/JobForm";
import { JobStatusBadge, PageHeader, Panel, formatDate } from "@/components/dashboard/DashboardUi";
import styles from "@/components/dashboard/dashboard.module.css";
import { requireAdminPage } from "@/lib/admin-guard";
import { applicationFields, deadlineInputValue } from "@/lib/admin-job-input";
import { getCategoryNames } from "@/lib/public-jobs";
import prisma from "@/lib/prisma";
import { viewTotalsByJob } from "@/lib/job-views";
import { hasInternalReviewText } from "@/lib/job-text";

export const dynamic = "force-dynamic";

export default async function AdminEditJobPage({ params, searchParams }) {
  const { id } = await params;
  await requireAdminPage(`/admin/jobs/${id}`);
  const created = (await searchParams)?.created === "1";
  const job = await prisma.job.findUnique({
    where: { id },
    include: {
      employer: { select: { companyName: true, verificationStatus: true } },
      _count: { select: { applications: true, savedBy: true } },
      listingExtensions: {
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true, previousExpiresAt: true, newExpiresAt: true, evidenceUrl: true, evidenceNote: true, createdAt: true,
          actor: { select: { name: true, email: true } },
        },
      },
    },
  });
  if (!job) notFound();
  const viewsByJob = await viewTotalsByJob([job.id]);

  const moderate = `/api/admin/jobs/${job.id}/moderate`;
  const listedWithoutDeadline = !job.deadline && job.listingExpiresAt && job.moderationStatus === "PUBLISHED";
  const statusActions = [
    ...(listedWithoutDeadline
      ? [{
          label: "Extend 14 days",
          method: "POST",
          url: `/api/admin/jobs/${job.id}/extend`,
          extendListing: { until: formatDate(job.listingExpiresAt) },
          tone: job.active ? undefined : "primary",
        }]
      : []),
    ...(!listedWithoutDeadline && (job.moderationStatus !== "PUBLISHED" || !job.active)
      ? [{
          label: "Review & publish",
          url: moderate,
          body: { status: "PUBLISHED" },
          verifySource: true,
          review: {
            title: job.title,
            company: job.company,
            deadline: job.deadline ? formatDate(job.deadline) : "",
            source: job.source,
            sourceUrl: job.sourceUrl || "",
            applicationUrl: (job.applicationUrl || "").replace(/^mailto:/, ""),
            needsDescription: hasInternalReviewText(job.description),
            editUrl: "#job-description",
          },
          tone: "primary",
        }]
      : []),
    ...(job.moderationStatus !== "ARCHIVED"
      ? [{ label: "Archive", url: moderate, body: { status: "ARCHIVED" }, askReason: "Why is this job being removed from the site?" }]
      : []),
    {
      label: "Delete permanently",
      method: "DELETE",
      url: `/api/admin/jobs/${job.id}`,
      confirm: `Permanently delete "${job.title}"? This cannot be undone.`,
      tone: "danger",
      redirectTo: "/admin/jobs",
    },
  ];

  return (
    <>
      <PageHeader
        title={job.title}
        description={`${job.company} · ${job.location}`}
        actions={
          <>
            <Link className={styles.button} href="/admin/jobs">Back to jobs</Link>
            <a className={styles.button} href={`/jobs/${job.slug}`} target="_blank" rel="noreferrer">View on site</a>
          </>
        }
      />
      {created ? <p className={styles.notice} role="status">Job saved.</p> : null}

      <Panel title="Status" actions={<AdminRowActions actions={statusActions} />}>
        <div className={styles.stats} style={{ marginBottom: 0 }}>
          <div className={styles.stat}><span>Status</span><strong style={{ fontSize: "1rem" }}><JobStatusBadge status={job.moderationStatus} active={job.active} /></strong>{job.moderationNote ? <em>{job.moderationNote}</em> : null}</div>
          <div className={styles.stat}><span>Source</span><strong style={{ fontSize: "1rem" }}>{job.source}</strong>{job.sourceUrl ? <em><a href={job.sourceUrl} target="_blank" rel="noreferrer nofollow">Original page</a></em> : null}</div>
          {!job.deadline && job.listingExpiresAt ? (
            <div className={styles.stat}>
              <span>Closing date</span>
              <strong style={{ fontSize: "1rem" }}>{job.deadlineWording === "OPEN_UNTIL_FILLED" ? "Open until filled" : "Not specified"}</strong>
              <em>Listed until {formatDate(job.listingExpiresAt)} (internal, not shown as a deadline)</em>
            </div>
          ) : null}
          <div className={styles.stat}><span>Added</span><strong style={{ fontSize: "1rem" }}>{formatDate(job.createdAt)}</strong>{job.adminEditedAt ? <em>Edited by admin {formatDate(job.adminEditedAt)}</em> : null}</div>
          <div className={styles.stat}><span>Interest</span><strong style={{ fontSize: "1rem" }}>{(viewsByJob[job.id] || 0).toLocaleString("en-GB")} views · {job._count.savedBy} saved · {job._count.applications} applied</strong></div>
        </div>
      </Panel>

      {job.listingExtensions.length ? (
        <Panel title="Listing extensions">
          <ul style={{ margin: 0, paddingLeft: "1.1rem", display: "grid", gap: "0.4rem", fontSize: "0.88rem" }}>
            {job.listingExtensions.map((item) => (
              <li key={item.id}>
                {formatDate(item.createdAt)}: {formatDate(item.previousExpiresAt)} → {formatDate(item.newExpiresAt)} by {item.actor?.name || item.actor?.email || "a removed admin"}.{" "}
                <a href={item.evidenceUrl} target="_blank" rel="noreferrer nofollow">Evidence</a>
                {item.evidenceNote ? ` · ${item.evidenceNote}` : ""}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      <Panel title="Edit job">
        <JobForm
          categories={await getCategoryNames()}
          job={{
            id: job.id,
            title: job.title,
            company: job.company,
            location: job.location,
            category: job.category,
            type: job.type || "",
            salary: job.salary || "",
            deadline: deadlineInputValue(job.deadline),
            featuredUntil: job.featured ? deadlineInputValue(job.featuredUntil) : "",
            description: job.description,
            ...applicationFields(job.applicationUrl),
          }}
        />
      </Panel>
    </>
  );
}
