"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { CONSENT_EVENT, CONSENT_STORAGE_KEY } from "@/lib/google-services";
import { isSensitivePage } from "@/lib/sensitive-pages";

// The ads switched on in /admin/ads (lib/ads-manager.js publicAdsPlan), shared
// by the root layout with every public page.
const AdsContext = createContext([]);

export function AdsProvider({ plan = [], children }) {
  return <AdsContext.Provider value={plan}>{children}</AdsContext.Provider>;
}

// Whether an ad runs on this page (its page choice: all public pages or job
// pages only). Sensitive pages are excluded separately, always.
export function adInScope(unit, pathname = "/") {
  if (unit.pages !== "jobs") return true;
  return pathname === "/jobs" || pathname.startsWith("/jobs/");
}

function readConsent() {
  try {
    return window.localStorage.getItem(CONSENT_STORAGE_KEY);
  } catch {
    return null;
  }
}

function AdSenseUnit({ unit }) {
  const fixed = unit.params.size !== "responsive" ? unit.params.size.split("x").map(Number) : null;
  useEffect(() => {
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (error) {
      console.error("AdSense ad could not start", error);
    }
  }, []);
  return (
    <ins
      className="adsbygoogle"
      style={fixed ? { display: "inline-block", width: `${fixed[0]}px`, height: `${fixed[1]}px` } : { display: "block" }}
      data-ad-client={unit.params.client}
      data-ad-slot={unit.params.slot}
      {...(fixed ? {} : { "data-ad-format": "auto", "data-full-width-responsive": "true" })}
    />
  );
}

// A network's in-content ad runs in its own sandboxed frame on Daraja's
// address (app/ads/frame/[id]): without same-origin access it cannot read
// this page, its cookies or the visitor's details.
function FramedUnit({ unit }) {
  const size = unit.format === "adsterra-banner" ? { width: unit.params.width, height: unit.params.height } : { width: 728, height: 250 };
  return (
    <iframe
      src={`/ads/frame/${encodeURIComponent(unit.id)}`}
      title="Advertisement"
      width={size.width}
      height={size.height}
      loading="lazy"
      referrerPolicy="no-referrer"
      sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
      style={{ width: "100%", maxWidth: `${size.width}px` }}
    />
  );
}

function ImageUnit({ unit }) {
  return (
    <a href={unit.params.link} target="_blank" rel="sponsored noopener noreferrer">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={unit.params.image} alt={unit.params.alt} loading="lazy" />
    </a>
  );
}

export default function AdPlacement({ name }) {
  const plan = useContext(AdsContext);
  const units = plan.filter((unit) => unit.placement === name);
  const [state, setState] = useState({ ready: false, sensitive: true, consent: null, pathname: "/" });

  useEffect(() => {
    if (!units.length) return undefined;
    const update = () => setState({
      ready: true,
      sensitive: isSensitivePage(window.location.pathname, window.location.search),
      consent: readConsent(),
      pathname: window.location.pathname,
    });
    const timer = window.setTimeout(update, 0);
    window.addEventListener(CONSENT_EVENT, update);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(CONSENT_EVENT, update);
    };
  }, [units.length]);

  if (!units.length || !state.ready || state.sensitive) return null;
  const shown = units.filter((unit) => adInScope(unit, state.pathname) && (!unit.consent || state.consent === "accepted"));
  if (!shown.length) return null;

  return (
    <>
      {shown.map((unit) => (
        <aside key={unit.id} className="ad-placement" aria-label="Advertisement">
          <span className="ad-label" aria-hidden="true">Advertisements</span>
          {unit.format === "adsense-display" ? <AdSenseUnit unit={unit} /> : null}
          {unit.mode === "frame" ? <FramedUnit unit={unit} /> : null}
          {unit.format === "direct-image" ? <ImageUnit unit={unit} /> : null}
        </aside>
      ))}
    </>
  );
}
