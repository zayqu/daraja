"use client";

import Link from "next/link";
import Script from "next/script";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  CONSENT_EVENT,
  CONSENT_STORAGE_KEY,
  PRIVACY_SETTINGS_EVENT,
  isValidGoogleAnalyticsId,
} from "@/lib/google-services";
import { adInScope } from "@/components/AdPlacement";
import { COOKIE_DOMAIN } from "@/lib/site-config";
import { isSensitivePage, THIRD_PARTY_FLAG } from "@/lib/sensitive-pages";
import { useT } from "@/components/LanguageProvider";
import "./PrivacyControls.css";

function readConsent() {
  if (typeof window === "undefined") return null;

  try {
    const value = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (value === "accepted" || value === "rejected") return value;
  } catch {}

  const cookie = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith(`${CONSENT_STORAGE_KEY}=`));
  const value = cookie?.split("=")[1];
  return value === "accepted" || value === "rejected" ? value : null;
}

function AnalyticsPageViews({ measurementId }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (!window.gtag) return;
    const query = searchParams.toString();
    window.gtag("config", measurementId, {
      page_path: `${pathname}${query ? `?${query}` : ""}`,
    });
  }, [measurementId, pathname, searchParams]);

  return null;
}

// Ads come from the Ads page (adsPlan, built by lib/ads-manager.js): only
// switched-on ads, only public values. Ads that place themselves (Google
// Auto ads, In-Page Push, Vignette, Social Bar) load here; ads inside the page
// content load in components/AdPlacement.js.
export default function PrivacyControls({ analyticsId, adsPlan = [] }) {
  const t = useT();
  const [consent, setConsent] = useState(null);
  const [hasLoadedConsent, setHasLoadedConsent] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const analyticsEnabled = isValidGoogleAnalyticsId(analyticsId);
  const pathname = usePathname();
  // One AdSense loader serves every AdSense ad (Auto ads and display units).
  const adsenseClient = adsPlan.find((unit) => unit.provider === "adsense")?.params.client || null;
  const adsEnabled = Boolean(adsenseClient) && adsPlan.some((unit) => unit.provider === "adsense" && adInScope(unit, pathname));
  // Other networks' self-placing formats, for this page.
  const pageScripts = adsPlan.filter((unit) => unit.mode === "page" && unit.provider !== "adsense" && adInScope(unit, pathname));
  const servicesEnabled = analyticsEnabled || adsPlan.length > 0;
  // Unknown until the browser tells us the exact URL: load nothing until then.
  const [sensitive, setSensitive] = useState(true);
  const markLoaded = () => {
    window[THIRD_PARTY_FLAG] = true;
  };

  // Remove the old third-party push worker from browsers that installed it.
  useEffect(() => {
    navigator.serviceWorker?.getRegistrations?.()
      .then((registrations) => registrations
        .filter((registration) => /\/sw\.js$/.test((registration.active || registration.waiting || registration.installing)?.scriptURL || ""))
        .forEach((registration) => registration.unregister()))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const isSensitive = isSensitivePage(window.location.pathname, window.location.search);
    // Ad or analytics code already running in this page cannot be unloaded:
    // reload so the sensitive page starts clean.
    if (isSensitive && window[THIRD_PARTY_FLAG]) {
      window.location.reload();
      return;
    }
    const timer = window.setTimeout(() => setSensitive(isSensitive), 0);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setConsent(readConsent());
      setHasLoadedConsent(true);
    }, 0);

    function openPrivacySettings() {
      setIsOpen(true);
    }

    window.addEventListener(PRIVACY_SETTINGS_EVENT, openPrivacySettings);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(PRIVACY_SETTINGS_EVENT, openPrivacySettings);
    };
  }, []);

  function saveConsent(value) {
    try {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, value);
    } catch {}

    document.cookie = `${CONSENT_STORAGE_KEY}=${value}; Max-Age=31536000; Path=/; Domain=${COOKIE_DOMAIN}; SameSite=Lax; Secure`;
    if (typeof window.gtag === "function") {
      const permission = value === "accepted" ? "granted" : "denied";
      window.gtag("consent", "update", {
        ad_storage: permission,
        analytics_storage: permission,
        ad_user_data: permission,
        ad_personalization: permission,
      });
    }
    setConsent(value);
    setIsOpen(false);
    window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: value }));
  }

  if (!servicesEnabled) return null;

  return (
    <>
      <Script id="google-consent-default" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          window.gtag = window.gtag || gtag;
          gtag('consent', 'default', {
            ad_storage: 'denied',
            analytics_storage: 'denied',
            ad_user_data: 'denied',
            ad_personalization: 'denied',
            wait_for_update: 500
          });
        `}
      </Script>

      {!sensitive && consent === "accepted" && analyticsEnabled && (
        <>
          <Script
            id="google-analytics-library"
            strategy="afterInteractive"
            src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(analyticsId)}`}
            onLoad={markLoaded}
          />
          <Script id="google-analytics-config" strategy="afterInteractive">
            {`
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              window.gtag = gtag;
              gtag('consent', 'update', {
                ad_storage: 'granted',
                analytics_storage: 'granted',
                ad_user_data: 'granted',
                ad_personalization: 'granted'
              });
              gtag('js', new Date());
              gtag('config', '${analyticsId}', { anonymize_ip: true });
            `}
          </Script>
          <Suspense fallback={null}>
            <AnalyticsPageViews measurementId={analyticsId} />
          </Suspense>
        </>
      )}

      {!sensitive && consent === "accepted" && adsEnabled && (
        <Script
          id="google-adsense"
          async
          strategy="afterInteractive"
          crossOrigin="anonymous"
          src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(adsenseClient)}`}
          onLoad={markLoaded}
        />
      )}

      {/* Non-Google networks fund free posting and load for every visitor
          (D-032); Google ads only after the visitor accepts (above). */}
      {!sensitive && hasLoadedConsent && pageScripts.map((unit) => (
        (!unit.consent || consent === "accepted") ? (
          <Script
            key={unit.id}
            id={`ad-${unit.id}`}
            strategy="afterInteractive"
            src={unit.params.src}
            data-zone={unit.params.zone || undefined}
            data-cfasync="false"
            onLoad={markLoaded}
          />
        ) : null
      ))}

      {hasLoadedConsent && (consent === null || isOpen) && (
        <section className="privacy-banner" aria-labelledby="privacy-title">
          <div className="privacy-copy">
            <h2 id="privacy-title">{t("Privacy choices")}</h2>
            <p>
              <span className="privacy-more">{t("Ads keep Daraja free for job seekers and employers.")} </span>
              {t("Accept to also allow analytics and Google ads.")}
              <span className="privacy-more"> {t("Job search and applications work either way.")}</span>{" "}
              <Link href="/privacy">{t("Privacy policy")}</Link>.
            </p>
          </div>
          <div className="privacy-actions">
            <button type="button" className="privacy-secondary" onClick={() => saveConsent("rejected")}>
              {t("Decline")}
            </button>
            <button type="button" className="privacy-primary" onClick={() => saveConsent("accepted")}>
              {t("Accept")}
            </button>
          </div>
        </section>
      )}
    </>
  );
}
