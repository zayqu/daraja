"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./AdminJobReviewQueue.module.css";
import { hasInternalReviewText } from "@/lib/job-text";

function formatDate(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function initials(text) {
  const words = String(text || "?").replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] || "?") + (words[1]?.[0] || "")).toUpperCase();
}

function ago(value) {
  if (!value) return null;
  const minutes = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 60) return minutes <= 1 ? "Just now" : `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "Yesterday" : `${days} days ago`;
}

// One waiting vacancy (Figma Admin overview row). "Review" opens the
// editor checks; publishing still needs the source confirmation below.
function ReviewItem({ job, onDone }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [sourceReviewed, setSourceReviewed] = useState(false);
  const [state, setState] = useState("idle");
  const [error, setError] = useState("");
  const deadline = formatDate(job.deadline);
  const needsDescription = hasInternalReviewText(job.description);

  async function decide(status) {
    setState("saving");
    setError("");
    try {
      const response = await fetch(`/api/admin/jobs/${job.id}/moderate`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          note: status === "PUBLISHED"
            ? "Editor confirmed original source, job details, closing date, original writing, and application destination"
            : reason,
          sourceReviewed: status === "PUBLISHED" ? sourceReviewed : undefined,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Decision was not saved");
      onDone(job.id);
    } catch (decisionError) {
      setError(decisionError.message);
      setState("idle");
    }
  }

  const origin = job.source === "daraja" ? "Employer submission" : "Imported from source";
  const panelId = `review-${job.id}`;

  return (
    <li className={`${styles.item} ${open ? styles.itemOpen : ""}`}>
      <div className={styles.row}>
        <span className={styles.mark} aria-hidden="true">{initials(job.company)}</span>
        <div className={styles.heading}>
          <h3>{job.title}</h3>
          <p>{[job.company, origin, ago(job.createdAt)].filter(Boolean).join(" · ")}</p>
        </div>
        <span className={styles.rowActions}>
          <button
            type="button"
            className={open ? styles.reviewActive : styles.review}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? "Close" : "Review"}
          </button>
          {needsDescription ? (
            <a className={styles.approve} href={`/admin/jobs/${job.id}#job-description`}>
              Complete description
            </a>
          ) : !open ? (
            <button
              type="button"
              className={styles.approve}
              aria-controls={panelId}
              onClick={() => {
                setOpen(true);
                window.setTimeout(() => document.getElementById(`${panelId}-check`)?.focus(), 0);
              }}
            >
              Approve
            </button>
          ) : null}
        </span>
      </div>

      {open ? (
      <div className={styles.panel} id={panelId}>
      <p className={styles.place}>{job.location || "Location not stated"}</p>

      {job.moderationNote && <p className={styles.reason}>{job.moderationNote}</p>}

      <dl className={styles.facts}>
        <div>
          <dt>Source</dt>
          <dd>{job.source}</dd>
        </div>
        <div>
          <dt>Deadline</dt>
          <dd>{deadline || "Not stated"}</dd>
        </div>
      </dl>

      {job.description && <p className={styles.excerpt}>{job.description.slice(0, 280)}</p>}

      {needsDescription ? (
        <p className={styles.reason}>Add the employer&apos;s verified job description before publishing.</p>
      ) : null}

      {job.sourceUrl && (
        <a className={styles.original} href={job.sourceUrl} target="_blank" rel="noopener noreferrer nofollow">
          Open original vacancy
        </a>
      )}

      <label>
        <input
          id={`${panelId}-check`}
          type="checkbox"
          checked={sourceReviewed}
          disabled={needsDescription}
          onChange={(event) => setSourceReviewed(event.target.checked)}
        />
        I checked the original vacancy, deadline, application destination and the accuracy/originality of this Ajira description.
      </label>
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.publish}
          disabled={state === "saving" || needsDescription || !sourceReviewed || (job.source !== "daraja" && !job.sourceUrl) || !deadline}
          onClick={() => decide("PUBLISHED")}
        >
          Approve and publish
        </button>
        <input
          type="text"
          value={reason}
          maxLength={300}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Reason to reject"
          aria-label={`Reason to reject ${job.title}`}
        />
        <button
          type="button"
          className={styles.reject}
          disabled={state === "saving" || !reason.trim()}
          onClick={() => decide("REJECTED")}
        >
          Reject
        </button>
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
      </div>
      ) : null}
    </li>
  );
}

// Vacancies waiting for an administrator's decision (overview page).
export default function AdminJobReviewQueue({ jobs }) {
  const router = useRouter();
  const [items, setItems] = useState(jobs);

  if (!items.length) {
    return <p className={styles.empty}>No vacancies are waiting for review.</p>;
  }

  return (
    <ul className={styles.list}>
      {items.map((job) => (
        <ReviewItem
          key={job.id}
          job={job}
          onDone={(id) => {
            setItems((current) => current.filter((item) => item.id !== id));
            // Keep the overview header, counts and live-vacancy card in step.
            router.refresh();
          }}
        />
      ))}
    </ul>
  );
}
