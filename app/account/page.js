import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { candidateCareerEnabled } from "@/lib/candidate-access";
import { employerPortalEnabled } from "@/lib/features";
import { roleHome } from "@/lib/platform-roles";
import {
  applicationState,
  candidateProfileSelect,
  profileProgress,
} from "@/lib/candidate-profile";
import {
  Badge,
  DaysLeftBadge,
  DonutCard,
  EmptyState,
  HighlightStats,
  ListCard,
  ListRow,
  ListRows,
  Notice,
  PageHeader,
  formatDate,
} from "@/components/dashboard/DashboardUi";
import dash from "@/components/dashboard/dashboard.module.css";
import prisma from "@/lib/prisma";
import { getServerT } from "@/lib/i18n-server";

export const metadata = {
  title: "My account",
  description: "Your Daraja job search dashboard: applications, saved jobs, CVs and alerts.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const JOB_FIELDS = { id: true, slug: true, title: true, company: true, location: true, deadline: true, active: true };
const jobHref = (job) => `/jobs/${job.slug || job.id}`;

async function loadCandidateDashboard(userId, now) {
  const profile = await prisma.jobSeeker.findUnique({
    where: { userId },
    select: candidateProfileSelect,
  });
  const [applications, statusCounts, savedJobs, savedCount, closingSoon, cvCount] = await Promise.all([
    profile
      ? prisma.application.findMany({
          where: { jobSeekerId: profile.id },
          orderBy: { createdAt: "desc" },
          take: 5,
          select: { id: true, status: true, createdAt: true, job: { select: JOB_FIELDS } },
        })
      : [],
    profile
      ? prisma.application.groupBy({
          by: ["status"],
          where: { jobSeekerId: profile.id },
          _count: { _all: true },
        })
      : [],
    prisma.savedJob.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, job: { select: JOB_FIELDS } },
    }),
    prisma.savedJob.count({ where: { userId } }),
    prisma.savedJob.findMany({
      where: { userId, job: { active: true, deadline: { gte: now } } },
      orderBy: { job: { deadline: "asc" } },
      take: 3,
      select: { id: true, job: { select: JOB_FIELDS } },
    }),
    profile ? prisma.candidateCv.count({ where: { jobSeekerId: profile.id } }) : 0,
  ]);
  return { profile, applications, statusCounts, savedJobs, savedCount, closingSoon, cvCount };
}

export default async function AccountPage() {
  const session = await auth();
  const { t } = await getServerT();
  if (!session?.user?.id) {
    redirect("/auth/signin?callbackUrl=/account");
  }

  // Admins and employers have their own dashboards.
  const home = roleHome(session.user.role, { employerPortal: employerPortalEnabled() });
  if (home !== "/account") redirect(home);

  const careerEnabled = candidateCareerEnabled();
  const alert = await prisma.jobAlertSubscriber.findUnique({
    where: { userId: session.user.id },
    select: { active: true },
  });

  if (!careerEnabled) {
    return (
      <>
        <PageHeader title={t("Dashboard")} description={t("Manage your job alerts and account.")} />
        <div className={dash.overviewBottom}>
          <ListCard title={t("Job alerts")} footer={<Link href="/account/alerts">{t("Manage job alerts →")}</Link>}>
            <EmptyState
              title={alert?.active ? t("Your job alerts are on") : t("Job alerts are off")}
              text={t("Choose the kinds of jobs Daraja should email you about.")}
            />
          </ListCard>
          <ListCard title={t("Account")} footer={<Link href="/account/settings">{t("Settings →")}</Link>}>
            <EmptyState title={session.user.email} text={t("Update your password, download your data or sign out.")} />
          </ListCard>
        </div>
      </>
    );
  }

  const now = new Date();
  const data = await loadCandidateDashboard(session.user.id, now);
  const progress = profileProgress(data.profile);
  const firstName = (data.profile?.fullName || session.user.name || "").trim().split(/\s+/)[0];
  const groups = { review: 0, shortlisted: 0, closed: 0, withdrawn: 0 };
  let applicationTotal = 0;
  for (const row of data.statusCounts) {
    groups[applicationState(row.status).group] += row._count._all;
    applicationTotal += row._count._all;
  }

  return (
    <>
      <PageHeader
        title={t("Dashboard")}
        description={`${firstName ? `${t("Habari, {name}.", { name: firstName })} ` : ""}${t("Here is your job search at a glance.")}`}
        actions={<Link className={dash.buttonPrimary} href="/jobs">{t("Find jobs")}</Link>}
      />

      {progress.complete < progress.total ? (
        <Notice
          tone="info"
          title={t("Your profile is {done} of {total} complete", { done: progress.complete, total: progress.total })}
          action={<Link className={dash.linkArrow} href="/account/profile">{t("Complete your profile →")}</Link>}
        >
          {t("A complete profile fills your CV for you and helps employers understand you when you apply.")}
        </Notice>
      ) : null}

      <div className={dash.overviewTop}>
        <HighlightStats
          items={[
            { icon: "document", value: applicationTotal, label: t("Applications sent"), href: "/account/jobs?tab=applied" },
            { icon: "bookmark", value: data.savedCount, label: t("Saved jobs"), href: "/account/jobs?tab=saved" },
          ]}
        />
        <DonutCard
          title={t("Your applications")}
          segments={[
            { label: t("In review"), value: groups.review, tone: "amber" },
            { label: t("Shortlisted"), value: groups.shortlisted, tone: "teal" },
            { label: t("Not selected"), value: groups.closed, tone: "red" },
            { label: t("Withdrawn"), value: groups.withdrawn, tone: "gray" },
          ]}
          footer={<Link href="/account/jobs?tab=applied">{t("View all applications →")}</Link>}
        />
        <ListCard title={t("Closing soon")} footer={<Link href="/account/jobs?tab=saved">{t("Saved jobs →")}</Link>}>
          {data.closingSoon.length ? (
            <ListRows>
              {data.closingSoon.map(({ id, job }) => (
                <ListRow
                  key={id}
                  title={job.title}
                  href={jobHref(job)}
                  subtitle={job.company}
                  badge={<DaysLeftBadge date={job.deadline} now={now} t={t} />}
                />
              ))}
            </ListRows>
          ) : (
            <EmptyState title={t("Nothing closing soon")} text={t("Save jobs to see their closing dates here.")} />
          )}
        </ListCard>
      </div>

      <div className={dash.overviewBottom}>
        <ListCard title={t("Recent applications")} footer={<Link href="/account/jobs?tab=applied">{t("View all applications →")}</Link>}>
          {data.applications.length ? (
            <ListRows>
              {data.applications.map((application) => {
                const state = applicationState(application.status);
                return (
                  <ListRow
                    key={application.id}
                    title={application.job.title}
                    href={jobHref(application.job)}
                    subtitle={application.job.company}
                    meta={[application.job.location, t("Applied {date}", { date: formatDate(application.createdAt) })]}
                    badge={<Badge tone={state.tone}>{t(state.label)}</Badge>}
                  />
                );
              })}
            </ListRows>
          ) : (
            <EmptyState
              title={t("No applications on Daraja yet")}
              text={t("Applications you send through Daraja appear here with their status. Many vacancies take you to the employer's own application page instead.")}
              action={<Link className={dash.button} href="/jobs">{t("Browse jobs")}</Link>}
            />
          )}
        </ListCard>

        <ListCard title={t("Saved jobs")} footer={<Link href="/account/jobs?tab=saved">{t("View saved jobs →")}</Link>}>
          {data.savedJobs.length ? (
            <ListRows>
              {data.savedJobs.map(({ id, job }) => (
                <ListRow
                  key={id}
                  title={job.title}
                  href={jobHref(job)}
                  subtitle={job.company}
                  meta={[job.location]}
                  badge={job.active ? <DaysLeftBadge date={job.deadline} now={now} t={t} /> : <Badge tone="gray">{t("Closed")}</Badge>}
                />
              ))}
            </ListRows>
          ) : (
            <EmptyState
              title={t("No saved jobs yet")}
              text={t("Tap Save on any job to keep it here and see when it closes.")}
              action={<Link className={dash.button} href="/jobs">{t("Browse jobs")}</Link>}
            />
          )}
        </ListCard>
      </div>

      <div className={dash.overviewBottom}>
        <ListCard title={t("CV Builder")} footer={<Link href="/account/career/cv">{t("Open CV Builder →")}</Link>}>
          <EmptyState
            title={data.cvCount ? t(data.cvCount === 1 ? "1 CV ready" : "{n} CVs ready", { n: data.cvCount }) : t("Build your first CV")}
            text={t("Create an ATS-ready CV from your profile and tailor a copy for each job.")}
          />
        </ListCard>
        <ListCard title={t("Job alerts")} footer={<Link href="/account/alerts">{t("Manage job alerts →")}</Link>}>
          <EmptyState
            title={alert?.active ? t("Your job alerts are on") : t("Job alerts are off")}
            text={t("Choose the kinds of jobs Daraja should email you about, and pause them whenever you like.")}
          />
        </ListCard>
      </div>
    </>
  );
}
