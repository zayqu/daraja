"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useT } from "@/components/LanguageProvider";
import SignInPrompt from "@/components/auth/SignInPrompt";

// Saves a job to the signed-in user's "Saved jobs" (and removes it again).
// When `initialSaved` is not given (public job pages), the button asks the
// saved-jobs API once: it hides itself when the feature is switched off or the
// account has no "Saved jobs" page (admins, employers), and offers signed-out
// visitors the sign-in prompt (Figma 30h), coming back to this page after.
export default function SaveJobButton({
  jobId,
  initialSaved,
  className,
  refreshOnChange = false,
  savedLabel = "Saved ✓ (remove)",
  signInProviders = [],
}) {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const known = typeof initialSaved === "boolean";
  const [state, setState] = useState(known ? (initialSaved ? "saved" : "idle") : "checking");
  const [error, setError] = useState("");
  const [prompt, setPrompt] = useState(false);
  const returnTo = pathname || "/jobs";

  useEffect(() => {
    if (known) return undefined;
    let cancelled = false;
    fetch("/api/candidate/saved-jobs", { credentials: "same-origin" })
      .then(async (response) => {
        if (cancelled) return;
        if (response.status === 404) return setState("hidden");
        if (response.status === 401) return setState("signedOut");
        if (!response.ok) return setState("idle");
        const payload = await response.json();
        if (payload.canSave === false) return setState("hidden");
        const saved = (payload.savedJobs || []).some((item) => item.jobId === jobId);
        if (!cancelled) setState(saved ? "saved" : "idle");
      })
      .catch(() => {
        if (!cancelled) setState("idle");
      });
    return () => {
      cancelled = true;
    };
  }, [jobId, known]);

  async function toggle() {
    if (state === "signedOut") {
      setPrompt(true);
      return;
    }
    const saving = state !== "saved";
    setState("busy");
    setError("");
    try {
      const response = await fetch("/api/candidate/saved-jobs", {
        method: saving ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId }),
      });
      if (response.status === 401) {
        setState("signedOut");
        setPrompt(true);
        return;
      }
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Unable to update saved jobs");
      setState(saving ? "saved" : "idle");
      if (refreshOnChange) router.refresh();
    } catch (problem) {
      setError(problem.message);
      setState(saving ? "idle" : "saved");
    }
  }

  if (state === "hidden" || state === "checking") return null;

  return (
    <>
      <button
        type="button"
        className={className}
        onClick={toggle}
        disabled={state === "busy"}
        aria-pressed={state === "saved"}
      >
        {state === "busy" ? t("Saving…") : state === "saved" ? savedLabel : t("Save job")}
      </button>
      {error ? <span role="alert">{error}</span> : null}
      {state === "signedOut" ? (
        <SignInPrompt
          open={prompt}
          onClose={() => setPrompt(false)}
          reason="save"
          callbackUrl={returnTo}
          providers={signInProviders}
        />
      ) : null}
    </>
  );
}
