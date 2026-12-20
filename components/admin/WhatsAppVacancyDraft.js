"use client";

import { useState } from "react";
import { vacancyShareDraft } from "@/lib/vacancy-share.mjs";
import styles from "@/components/dashboard/dashboard.module.css";

const HISTORY_KEY = "daraja.admin.whatsapp-vacancy-drafts.v1";

export default function WhatsAppVacancyDraft({ jobs, origin, asOf, truncated }) {
  const [text, setText] = useState("");
  const [pending, setPending] = useState([]);
  const [status, setStatus] = useState("");
  const [saved, setSaved] = useState(false);

  function readHistory() {
    const history = JSON.parse(window.localStorage.getItem(HISTORY_KEY) ?? "[]");
    if (!Array.isArray(history) || history.some((entry) => typeof entry !== "string")) throw new Error("Invalid history");
    return history;
  }

  function prepare() {
    setText("");
    setPending([]);
    setStatus("");
    setSaved(false);
    if (Date.now() - asOf > 60_000) {
      setStatus("Refresh the jobs list before preparing this draft.");
      return;
    }
    try {
      const now = new Date();
      const draft = vacancyShareDraft(jobs, readHistory(), now, origin);
      setText(draft.text);
      setPending(draft.seen);
      if (!draft.text) setStatus(truncated
        ? "No unprepared vacancies in this batch. The list was limited; this is not a complete check."
        : "Hakuna nafasi mpya ambazo hazijaandaliwa kwenye browser hii.");
    } catch {
      setStatus("Could not read this browser’s preparation history. No draft was generated.");
    }
  }

  async function copy() {
    if (Date.now() - asOf > 60_000) {
      setStatus("Refresh the jobs list before copying this draft.");
      return;
    }
    // Re-evaluate elapsed deadlines and concurrent browser-local deduplication.
    try {
      const history = readHistory();
      if (text !== vacancyShareDraft(jobs, history, new Date(), origin).text) {
        setStatus("The draft is out of date. Prepare it again before copying.");
        return;
      }
      await navigator.clipboard.writeText(text);
      try {
        window.localStorage.setItem(HISTORY_KEY, JSON.stringify([...new Set([...history, ...pending])].slice(-800)));
        setSaved(true);
        setStatus("Copied and marked prepared in this browser. Nothing was sent.");
      } catch {
        setStatus("Copied, but this browser could not save the preparation history. Nothing was sent.");
      }
    } catch {
      setStatus("Could not copy or verify the preparation history. The draft is available below for manual copying.");
    }
  }

  return (
    <div>
      <p className={styles.subtle}>Uses open Daraja vacancies added today or yesterday. Nothing is sent. Preparation history is saved in this browser only.</p>
      <button className={styles.button} type="button" onClick={prepare}>Prepare draft</button>
      {text && (
        <div>
          <textarea className={styles.input} aria-label="WhatsApp vacancy draft" rows={12} value={text} readOnly />
          <button className={styles.buttonPrimary} type="button" onClick={copy} disabled={saved}>Copy WhatsApp draft</button>
        </div>
      )}
      <p role="status">{status}</p>
    </div>
  );
}
