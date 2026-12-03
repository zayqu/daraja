"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import StatePanel from "@/components/ui/StatePanel";
import { useT } from "@/components/LanguageProvider";

// Figma "State · Error" and "State · No internet": shown when a page fails to
// render. When the device is offline it says so instead of blaming the site.
// Daraja does not cache pages for offline use, so the offline text does not
// promise that saved jobs or CVs open without a connection.
export default function PageError({ reset }) {
  const t = useT();
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const update = () => setOffline(typeof navigator !== "undefined" && navigator.onLine === false);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return (
    <StatePanel
      as="main"
      role="alert"
      mark={offline ? "public" : "error"}
      title={offline ? t("You are offline") : t("Something went wrong")}
      text={offline ? t("Check your data or Wi-Fi, then try again.") : t("It is our fault, not yours. Try again in a moment.")}
      actionLabel={t("Try again")}
      onAction={() => reset()}
      secondary={<Link href="/jobs">{t("Go to jobs")}</Link>}
    />
  );
}
