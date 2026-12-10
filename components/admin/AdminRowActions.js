"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import styles from "@/components/dashboard/dashboard.module.css";
import useDialog from "@/components/ui/useDialog";

// The checks an editor confirms before a vacancy goes live (D-029). The
// server still refuses publication unless `sourceReviewed` is sent.
const SOURCE_CHECKS = [
  "The original advert is from the employer or an official source",
  "Employer name and job title match the original advert",
  "The closing date matches the original advert",
  "The application email or link is the employer's own",
];

// No official deadline (owner decision, 3 Dec 2026): the listing closes 14
// days after the advert date, never shown as a deadline (lib/listing-expiry.js).
const NO_DEADLINE_CHECKS = [
  "The original advert is from the employer or an official source",
  "Employer name and job title match the original advert",
  "The original advert gives no closing date",
  "The application email or link is the employer's own",
];

// Buttons that call an admin API, optionally after a confirmation or a typed
// reason, then refresh the server-rendered list.
//
// actions: [{ label, method, url, body, confirm, askReason, verifySource, review, tone }]
// `review` ({ title, company, deadline, source, sourceUrl, applicationUrl,
// needsDescription, editUrl })
// is shown in the publish check so the editor sees the evidence in one place.
export default function AdminRowActions({ actions, links = [] }) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [dialog, ask] = useDialog();

  async function run(action) {
    if (busy) return;
    let body = action.body || {};
    if (action.confirm) {
      const { confirmed } = await ask({
        title: action.label,
        message: action.confirm,
        confirmLabel: action.label,
        tone: action.tone === "danger" ? "danger" : "primary",
      });
      if (!confirmed) return;
    }
    if (action.verifySource) {
      const review = action.review || {};
      const noDeadline = !review.deadline;
      const employerLink = /^https:\/\//.test(review.applicationUrl || "") ? review.applicationUrl : "";
      const { confirmed, values } = await ask({
        title: "Review and publish",
        message: noDeadline
          ? "No official closing date. It stays listed for 14 days from the advert date, then closes automatically. Add the employer's own advert as evidence."
          : "Open the original advert and confirm each check. The vacancy goes live as soon as you publish.",
        details: [
          ["Job", review.title],
          ["Employer", review.company],
          ["Closing date", review.deadline || "Application deadline not specified"],
          ["Source", review.source],
          ["Apply via", review.applicationUrl],
        ],
        link: review.sourceUrl ? { href: review.sourceUrl, label: "Open the original advert" } : null,
        checks: noDeadline ? NO_DEADLINE_CHECKS : SOURCE_CHECKS,
        fields: noDeadline
          ? [
              {
                name: "evidenceUrl",
                label: "Employer's own advert (link)",
                type: "url",
                required: true,
                initial: employerLink,
                hint: "Job boards and social media are not accepted.",
              },
              { name: "publishedOn", label: "Date on the advert", type: "date", hint: "Leave empty if the advert has no date: the listing then counts from when Daraja first found it." },
              { name: "openUntilFilled", label: "The advert says \"Open until filled\"", type: "checkbox" },
            ]
          : undefined,
        confirmLabel: "Publish",
      });
      if (!confirmed) return;
      body = {
        ...body,
        sourceReviewed: true,
        note: "Administrator verified official source, original Ajira content, deadline and application method",
        ...(noDeadline
          ? {
              noDeadlineConfirmed: true,
              evidenceUrl: values.evidenceUrl,
              publishedOn: values.publishedOn || undefined,
              openUntilFilled: values.openUntilFilled === true,
            }
          : {}),
      };
    }
    if (action.extendListing) {
      const { confirmed, values, reason } = await ask({
        title: "Extend listing by 14 days",
        message: `This vacancy has no official closing date. It is listed until ${action.extendListing.until}. Extend only if the employer's advert is still open today.`,
        fields: [
          { name: "evidenceUrl", label: "Employer's advert, checked today (link)", type: "url", required: true },
          { name: "stillOpen", label: "I opened the advert today and it is still accepting applications", type: "checkbox", required: true },
        ],
        reason: { label: "Note (optional)", required: false },
        confirmLabel: "Extend",
      });
      if (!confirmed) return;
      body = { evidenceUrl: values.evidenceUrl, stillOpenConfirmed: values.stillOpen === true, note: reason };
    }
    if (action.askReason) {
      const { confirmed, reason } = await ask({
        title: action.label,
        reason: { label: action.askReason, required: true },
        confirmLabel: action.label,
        tone: action.tone === "danger" ? "danger" : "primary",
      });
      if (!confirmed) return;
      body = { ...body, note: reason, reason };
    }
    setBusy(action.label);
    setError("");
    try {
      const response = await fetch(action.url, {
        method: action.method || "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "That did not work. Please try again.");
      if (action.redirectTo) router.push(action.redirectTo);
      router.refresh();
    } catch (actionError) {
      setError(actionError.message);
    } finally {
      setBusy("");
    }
  }

  const toneClass = { danger: styles.buttonDanger, primary: styles.buttonPrimary };
  // One visible button (the primary action, if any) and the rest in a menu,
  // so rows stay readable on phones. `links` are extra menu entries (Edit, View).
  const primary = actions.find((action) => action.tone === "primary");
  const rest = actions.filter((action) => action !== primary);
  return (
    <div>
      <div className={styles.rowActions}>
        {primary?.verifySource && primary.review?.needsDescription ? (
          <a className={toneClass.primary} href={primary.review.editUrl}>
            Complete description
          </a>
        ) : primary ? (
          <button
            type="button"
            className={toneClass.primary}
            disabled={Boolean(busy)}
            onClick={() => run(primary)}
          >
            {busy === primary.label ? "Working…" : primary.label}
          </button>
        ) : null}
        {rest.length || links.length ? (
          <details className={styles.menu}>
            <summary className={styles.menuButton} aria-label="More actions">⋯</summary>
            <div className={styles.menuList}>
              {links.map((link) => (
                <a key={link.href} href={link.href} target={link.external ? "_blank" : undefined} rel={link.external ? "noreferrer" : undefined}>
                  {link.label}
                </a>
              ))}
              {rest.map((action) => (
                <button
                  key={action.label}
                  type="button"
                  className={action.tone === "danger" ? styles.menuDanger : undefined}
                  disabled={Boolean(busy)}
                  onClick={(event) => {
                    event.currentTarget.closest("details")?.removeAttribute("open");
                    run(action);
                  }}
                >
                  {busy === action.label ? "Working…" : action.label}
                </button>
              ))}
            </div>
          </details>
        ) : null}
      </div>
      {error ? <p className={styles.errorText} role="alert">{error}</p> : null}
      {dialog}
    </div>
  );
}

// Bulk bar for a list whose rows carry <input type="checkbox" name="ids"
// form={formId}>. Applies one moderation status to every ticked row.
export function BulkActions({ formId, url, actions }) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [count, setCount] = useState(0);
  const [dialog, ask] = useDialog();
  const recount = () => setCount(selectedIds().length);

  // Keep "N selected" in step with the row checkboxes, wherever they are.
  useEffect(() => {
    const onChange = (event) => {
      if (event.target?.name === "ids" && event.target.getAttribute("form") === formId) recount();
    };
    document.addEventListener("change", onChange);
    return () => document.removeEventListener("change", onChange);
  });

  function selectedIds() {
    return [...document.querySelectorAll(`input[name="ids"][form="${formId}"]:checked`)].map((input) => input.value);
  }

  async function run(action) {
    const ids = selectedIds();
    if (!ids.length) {
      setMessage("Tick the jobs first.");
      return;
    }
    let note = "";
    const plural = `${ids.length} job${ids.length === 1 ? "" : "s"}`;
    if (action.askReason) {
      const answer = await ask({
        title: `${action.label} ${plural}`,
        reason: { label: action.askReason, required: true },
        confirmLabel: action.label,
        tone: "danger",
      });
      if (!answer.confirmed) return;
      note = answer.reason;
    } else {
      const answer = await ask({ title: `${action.label} ${plural}?`, confirmLabel: action.label });
      if (!answer.confirmed) return;
    }
    setBusy(action.label);
    setMessage("");
    try {
      const response = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids, status: action.status, note }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "That did not work.");
      setMessage(`Updated ${payload.updated}${payload.skipped ? `, skipped ${payload.skipped} (employer not verified)` : ""}.`);
      router.refresh();
      setCount(0);
    } catch (actionError) {
      setMessage(actionError.message);
    } finally {
      setBusy("");
    }
  }

  return (
    <div className={styles.bulkBar}>
      <label className={styles.bulkAll}>
        <input
          type="checkbox"
          onChange={(event) => {
            for (const input of document.querySelectorAll(`input[name="ids"][form="${formId}"]`)) {
              input.checked = event.target.checked;
            }
            recount();
          }}
        />{" "}
        Select all on this page
      </label>
      <span className={styles.subtle} aria-live="polite">{count ? `${count} selected` : ""}</span>
      {actions.map((action) => (
        <button
          key={action.label}
          type="button"
          className={action.tone === "primary" ? styles.buttonPrimary : styles.button}
          disabled={Boolean(busy)}
          onClick={() => run(action)}
        >
          {busy === action.label ? "Working…" : action.label}
        </button>
      ))}
      {message ? <span className={styles.subtle} role="status">{message}</span> : null}
      {dialog}
    </div>
  );
}
