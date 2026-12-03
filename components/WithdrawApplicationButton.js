"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import styles from "@/components/dashboard/dashboard.module.css";
import { useT } from "@/components/LanguageProvider";
import useDialog from "@/components/ui/useDialog";

// Lets a candidate withdraw a Daraja-managed application that is still being
// considered (the API only allows "Sent" and "In review" applications).
export default function WithdrawApplicationButton({ applicationId, title }) {
  const [dialog, ask] = useDialog();
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function withdraw() {
    if (!(await ask({ title: t("Withdraw your application for \"{title}\"?", { title }), message: t("The employer will no longer see it. You can apply again while the job is open."), confirmLabel: t("Withdraw"), tone: "danger" })).confirmed) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/candidate/applications/${applicationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "WITHDRAWN" }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Unable to withdraw this application");
      router.refresh();
    } catch (problem) {
      setError(problem.message);
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className={styles.buttonGhost} onClick={withdraw} disabled={busy}>
        {busy ? t("Withdrawing…") : t("Withdraw")}
      </button>
      {error ? <span className={styles.errorText} role="alert">{error}</span> : null}
      {dialog}
    </>
  );
}
