"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useT } from "@/components/LanguageProvider";
import NavIcon from "@/components/ui/NavIcon";
import LastUsed from "./LastUsed";
import ProviderButton from "./ProviderButton";
import styles from "./SignInPrompt.module.css";

// Owner rule D-041: Google and Apple first, then LinkedIn. Only providers
// configured on the server are passed in, so Apple stays hidden until enabled.
const SOCIAL_ORDER = ["google", "apple", "linkedin"];

const COPY = {
  save: {
    title: "Save this job",
    text: "Create a free account to keep jobs, apply in one tap and get a reminder before they close.",
  },
  apply: {
    title: "Apply in one tap",
    text: "Create a free account to send your CV, track applications and get alerts.",
  },
};

// Figma "30h. Sign-in prompt (on save or apply)" content: the one-tap sign-in
// choices shown to a signed-out visitor who tries to save or apply.
export function SignInChoices({ reason = "save", callbackUrl, providers = [], onDismiss = null, headingId }) {
  const t = useT();
  const copy = COPY[reason] || COPY.save;
  const social = SOCIAL_ORDER.filter((provider) => providers.includes(provider));
  const back = encodeURIComponent(callbackUrl);

  return (
    <div className={styles.choices}>
      <span className={styles.mark} aria-hidden="true">
        <NavIcon name={reason === "apply" ? "cv" : "bookmark"} size={28} />
      </span>
      <h2 id={headingId}>{t(copy.title)}</h2>
      <p>{t(copy.text)}</p>
      <div className={styles.methods}>
        {social.map((provider) => (
          <ProviderButton key={provider} provider={provider} callbackUrl={callbackUrl} />
        ))}
        <LastUsed method="email">
          <Link className={styles.email} href={`/auth/signin?callbackUrl=${back}&method=email`}>
            {t("Use email instead")}
          </Link>
        </LastUsed>
      </div>
      {onDismiss ? (
        <button type="button" className={styles.dismiss} onClick={onDismiss}>
          {t("Not now, keep exploring")}
        </button>
      ) : null}
      <p className={styles.note}>
        {t("Free. No CV needed to start.")}{" "}
        <Link href={`/auth/signup?callbackUrl=${back}`}>{t("Create a free account")}</Link>
      </p>
    </div>
  );
}

// The prompt itself: a centred dialog on wide screens and a bottom sheet on
// phones (native <dialog>, so focus stays inside and Esc closes it).
export default function SignInPrompt({ open, onClose, reason = "save", callbackUrl, providers }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby="sign-in-prompt-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {open ? (
        <div className={styles.panel}>
          <span className={styles.handle} aria-hidden="true" />
          <SignInChoices
            reason={reason}
            callbackUrl={callbackUrl}
            providers={providers}
            onDismiss={onClose}
            headingId="sign-in-prompt-title"
          />
        </div>
      ) : null}
    </dialog>
  );
}
