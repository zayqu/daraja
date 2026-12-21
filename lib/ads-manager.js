// Advertising Manager (Roadmap Batch C). One place for every ad network,
// configured in /admin/ads and stored in the existing SiteSetting table
// ("ads.manager"); no network, zone or script host is written in code.
//
// Safety rules (Batch C, owner rules of December 2026):
// - No unrestricted JavaScript from admin settings. An administrator pastes the
//   code an ad network gives them; Daraja reads only the known values out of it
//   (publisher ID, slot, zone, key, script address) and builds the tag itself.
//   The pasted code is never stored or run.
// - Only known formats. Pop-unders, on-click ads, redirects, push-notification
//   service workers and full-page interstitials are refused.
// - Ads load only on public pages (lib/sensitive-pages.js decides), never on
//   sign-in, account, CV, admin, employer, posting or apply pages.
// - One global switch, a switch per ad, and a Content Security Policy built
//   from the ads that are switched on (nothing extra is allowed while off).
// - Ads shown inside the page content (except Google's) run in an isolated
//   frame on Daraja's own address with its own narrow policy, so the ad code
//   cannot read the page, its cookies or a signed-in visitor's details.

const PLACEMENTS = {
  site: {
    label: "Whole site (floating or automatic ads)",
    help: "For formats that place themselves: Google Auto ads, In-Page Push, Vignette, Social Bar.",
  },
  "home-after-jobs": {
    label: "Home page, after the newest jobs",
    help: "A banner between the job lists and the categories.",
  },
  "jobs-list-bottom": {
    label: "Jobs list, below the results",
    help: "Under the page numbers, above job alerts.",
  },
  "job-page-bottom": {
    label: "Job page, after the job details",
    help: "Below the description and the apply box, never inside them.",
  },
};

const PAGE_SCOPES = {
  all: "All public pages",
  jobs: "Job pages only (/jobs and each job)",
};

// Each format: its network, where it can go, and whether it runs in the page
// itself ("page"), in an isolated Daraja frame ("frame") or is plain HTML.
const FORMATS = {
  "adsense-auto": { provider: "adsense", label: "Google AdSense: Auto ads", placements: ["site"], mode: "page" },
  "adsense-display": { provider: "adsense", label: "Google AdSense: display ad unit", placements: ["home-after-jobs", "jobs-list-bottom", "job-page-bottom"], mode: "page" },
  "monetag-in-page-push": { provider: "monetag", label: "Monetag: In-Page Push", placements: ["site"], mode: "page" },
  "monetag-vignette": { provider: "monetag", label: "Monetag: Vignette banner", placements: ["site"], mode: "page" },
  "adsterra-banner": { provider: "adsterra", label: "Adsterra: Banner", placements: ["home-after-jobs", "jobs-list-bottom", "job-page-bottom"], mode: "frame" },
  "adsterra-native": { provider: "adsterra", label: "Adsterra: Native Banner", placements: ["home-after-jobs", "jobs-list-bottom", "job-page-bottom"], mode: "frame" },
  "adsterra-social-bar": { provider: "adsterra", label: "Adsterra: Social Bar", placements: ["site"], mode: "page" },
  "direct-image": { provider: "direct", label: "Direct advertiser or Daraja promotion (image and link)", placements: ["home-after-jobs", "jobs-list-bottom", "job-page-bottom"], mode: "html" },
};

const PROVIDERS = {
  adsense: { label: "Google AdSense", consent: true },
  // Monetag and other non-Google networks show ads to every visitor (D-032;
  // the privacy policy says so). Google loads only after the visitor accepts.
  monetag: { label: "Monetag", consent: false },
  adsterra: { label: "Adsterra", consent: false },
  direct: { label: "Direct advertiser", consent: false },
};

const ADSENSE_HOSTS = {
  script: ["https://pagead2.googlesyndication.com", "https://*.googlesyndication.com", "https://*.googletagservices.com", "https://*.google.com", "https://*.doubleclick.net", "https://*.gstatic.com", "https://*.adtrafficquality.google"],
  connect: ["https://*.google.com", "https://*.doubleclick.net", "https://*.googlesyndication.com", "https://*.adtrafficquality.google"],
  frame: ["https://*.google.com", "https://*.doubleclick.net", "https://*.googlesyndication.com", "https://*.adtrafficquality.google"],
};
const ANALYTICS_HOSTS = {
  script: ["https://www.googletagmanager.com"],
  connect: ["https://*.google-analytics.com", "https://analytics.google.com", "https://www.googletagmanager.com"],
};

const REFUSED = /(popunder|pop-under|onclick|on-click|apu\.php|serviceWorker|sw\.js|importScripts|interstitial|window\.open|location\.(?:href|replace|assign)\s*=?|document\.write)/i;
const HOSTNAME = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
const BANNER_SIZES = ["300x250", "320x50", "728x90", "468x60", "160x300", "160x600"];

function hostname(value) {
  const host = String(value || "").toLowerCase().replace(/\.$/, "");
  if (!HOSTNAME.test(host) || /^\d+(?:\.\d+){3}$/.test(host)) return null;
  // Never this site, its own domain or a local name.
  if (/(?:^|\.)daraja\.co\.tz$|(?:^|\.)localhost$|\.local$|\.internal$/.test(host)) return null;
  return host;
}

// A script address from pasted code: https (or protocol-relative), a public
// host name, a plain path and no query parameters beyond simple ones.
function scriptUrl(value) {
  const raw = String(value || "").trim().replace(/^\/\//, "https://");
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  const host = hostname(url.hostname);
  if (!host || !/^\/[A-Za-z0-9/._-]{1,200}$/.test(url.pathname) || url.hash) return null;
  if (url.search && !/^\?[A-Za-z0-9=&._-]{1,200}$/.test(url.search)) return null;
  return { host, url: `https://${host}${url.pathname}${url.search}` };
}

function srcs(code) {
  return [...String(code).matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi)].map((match) => match[1]);
}
function attribute(code, name) {
  return String(code).match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`, "i"))?.[1] || "";
}

// Reads the known values out of an ad network's code. Returns
// { format, params } or { error }. `format` may be given to choose between
// formats whose code looks alike (Adsterra Social Bar).
function parseAdCode(code, { format: wanted = "" } = {}) {
  const text = String(code || "").slice(0, 8000);
  if (!text.trim()) return { error: "Paste the code your ad network gave you." };
  if (REFUSED.test(text) || /popunder|onclick/i.test(wanted)) {
    return { error: "This looks like a pop-under, on-click, redirect, push or interstitial ad. Daraja does not run these formats." };
  }
  const sources = srcs(text);

  // Google AdSense: the adsbygoogle loader, with or without an ad unit.
  const loader = sources.find((src) => /pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/i.test(src));
  if (loader || /class\s*=\s*["']adsbygoogle/i.test(text)) {
    const client = (loader && new URL(loader.replace(/^\/\//, "https://")).searchParams.get("client")) || attribute(text, "data-ad-client");
    if (!/^ca-pub-\d{16}$/.test(client || "")) return { error: "The AdSense code has no valid publisher ID (ca-pub- followed by 16 digits)." };
    const slot = attribute(text, "data-ad-slot");
    if (/class\s*=\s*["']adsbygoogle/i.test(text)) {
      if (!/^\d{6,20}$/.test(slot)) return { error: "The AdSense ad unit has no valid data-ad-slot number." };
      const style = attribute(text, "style");
      const fixed = style.match(/width:\s*(\d{2,4})px;\s*height:\s*(\d{2,4})px/i);
      return { format: "adsense-display", params: { client, slot, size: fixed ? `${fixed[1]}x${fixed[2]}` : "responsive" } };
    }
    return { format: "adsense-auto", params: { client } };
  }

  // Monetag: a tag with data-zone loading tag.min.js (In-Page Push) or
  // vignette.min.js (Vignette).
  const zone = attribute(text, "data-zone");
  const zoned = sources.map(scriptUrl).find(Boolean);
  if (zone && zoned) {
    if (!/^\d{5,10}$/.test(zone)) return { error: "The Monetag code has no valid zone number." };
    const path = new URL(zoned.url).pathname;
    if (/\/vignette\.min\.js$/i.test(path)) return { format: "monetag-vignette", params: { zone, host: zoned.host, src: zoned.url } };
    if (/\/tag\.min\.js$/i.test(path)) return { format: "monetag-in-page-push", params: { zone, host: zoned.host, src: zoned.url } };
    return { error: "Only Monetag In-Page Push and Vignette tags are supported." };
  }
  if (/\(function\s*\(\s*d\s*,\s*z\s*,\s*s\s*\)/.test(text)) {
    return { error: "Use the Monetag tag that loads a script with data-zone (In-Page Push or Vignette), not the inline loader." };
  }

  // Adsterra Banner: atOptions with key, width and height, then invoke.js.
  const key = text.match(/['"]key['"]\s*:\s*['"]([a-f0-9]{32})['"]/i)?.[1];
  const invoke = sources.map(scriptUrl).find((src) => src && /\/[a-f0-9]{32}\/invoke\.js$/i.test(new URL(src.url).pathname));
  if (key && invoke) {
    const width = Number(text.match(/['"]width['"]\s*:\s*(\d{2,4})/i)?.[1]);
    const height = Number(text.match(/['"]height['"]\s*:\s*(\d{2,4})/i)?.[1]);
    if (!BANNER_SIZES.includes(`${width}x${height}`)) return { error: `Adsterra banner size must be one of ${BANNER_SIZES.join(", ")}.` };
    if (!invoke.url.includes(key)) return { error: "The Adsterra banner key and its script do not match." };
    return { format: "adsterra-banner", params: { key, width, height, host: invoke.host, src: invoke.url } };
  }
  // Adsterra Native Banner: invoke.js plus <div id="container-KEY">.
  const container = text.match(/id\s*=\s*["']container-([a-f0-9]{32})["']/i)?.[1];
  if (container && invoke) {
    if (!invoke.url.includes(container)) return { error: "The Adsterra native banner container and script do not match." };
    return { format: "adsterra-native", params: { key: container, host: invoke.host, src: invoke.url } };
  }
  // Adsterra Social Bar: a single script whose code looks like a Popunder's.
  // The administrator must say it is a Social Bar.
  const single = sources.map(scriptUrl).filter(Boolean);
  if (single.length === 1 && /\/[a-z0-9]{2}\/[a-z0-9]{2}\/[a-z0-9]{2}\/[a-f0-9]{32}\.js$/i.test(new URL(single[0].url).pathname)) {
    if (wanted !== "adsterra-social-bar") {
      return { error: "This Adsterra code can be a Social Bar or a Popunder. Choose \"Adsterra: Social Bar\" if it is a Social Bar; Popunders are not allowed.", needsFormat: ["adsterra-social-bar"] };
    }
    return { format: "adsterra-social-bar", params: { host: single[0].host, src: single[0].url } };
  }

  return { error: "Daraja does not recognise this code. Supported: Google AdSense (Auto ads, display units), Monetag (In-Page Push, Vignette), Adsterra (Banner, Native Banner, Social Bar), or an image ad." };
}

function httpsLink(value) {
  try {
    const url = new URL(String(value || "").trim());
    if (url.protocol !== "https:" || url.username || url.password) return null;
    // A public host, or one of Daraja's own pages (internal promotions).
    const ok = hostname(url.hostname) !== null || /(?:^|\.)daraja\.co\.tz$/.test(url.hostname.toLowerCase());
    return ok ? url.toString().slice(0, 500) : null;
  } catch {
    return null;
  }
}

function text(value, max) {
  return String(value || "").replace(/[<>"`]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
}

// Validates one ad as saved by an administrator. Returns { unit } or { error }.
function validateUnit(input = {}, { now = new Date(), id } = {}) {
  const format = FORMATS[input.format];
  if (!format) return { error: "Choose a supported ad format." };
  const placement = String(input.placement || "");
  if (!format.placements.includes(placement)) return { error: `${format.label} can only go on: ${format.placements.map((key) => PLACEMENTS[key].label).join(", ")}.` };
  const name = text(input.name, 80) || format.label;
  const pages = Object.hasOwn(PAGE_SCOPES, input.pages) ? input.pages : "all";
  const params = input.params || {};
  let clean;
  if (format.provider === "direct") {
    const image = httpsLink(params.image);
    const link = httpsLink(params.link);
    if (!image || !/\.(?:png|jpe?g|webp|gif|avif)(?:\?|$)/i.test(image)) return { error: "Add the https address of the ad image (png, jpg, webp, gif or avif)." };
    if (!link) return { error: "Add the https address the ad opens." };
    const alt = text(params.alt, 120);
    if (!alt) return { error: "Describe the ad image for people who cannot see it." };
    clean = { image, link, alt, advertiser: text(params.advertiser, 80) };
  } else {
    // Re-check the values through the parser's own rules.
    const check = { ...params };
    if (format.provider === "adsense") {
      if (!/^ca-pub-\d{16}$/.test(check.client || "")) return { error: "Invalid AdSense publisher ID." };
      if (input.format === "adsense-display" && !/^\d{6,20}$/.test(check.slot || "")) return { error: "Invalid AdSense slot." };
      const size = input.format === "adsense-display" ? (check.size === "responsive" || /^\d{2,4}x\d{2,4}$/.test(check.size || "") ? check.size : null) : undefined;
      if (input.format === "adsense-display" && !size) return { error: "Invalid AdSense size." };
      clean = input.format === "adsense-display" ? { client: check.client, slot: check.slot, size } : { client: check.client };
    } else {
      const src = scriptUrl(check.src);
      if (!src || src.host !== check.host) return { error: "Invalid ad script address." };
      if (format.provider === "monetag" && !/^\d{5,10}$/.test(check.zone || "")) return { error: "Invalid Monetag zone." };
      if (/^adsterra-(banner|native)$/.test(input.format) && !/^[a-f0-9]{32}$/i.test(check.key || "")) return { error: "Invalid Adsterra key." };
      if (input.format === "adsterra-banner" && !BANNER_SIZES.includes(`${check.width}x${check.height}`)) return { error: "Invalid Adsterra banner size." };
      clean = { host: src.host, src: src.url };
      if (check.zone) clean.zone = String(check.zone);
      if (check.key) clean.key = String(check.key).toLowerCase();
      if (input.format === "adsterra-banner") Object.assign(clean, { width: Number(check.width), height: Number(check.height) });
    }
    // Extra domains a network loads from after its first script (it rotates
    // them). Host names only, at most five; they only widen this ad's policy.
    const extra = [...new Set((Array.isArray(input.extraHosts) ? input.extraHosts : String(input.extraHosts || "").split(/[\s,]+/))
      .map((value) => hostname(String(value).replace(/^https?:\/\//, "").replace(/\/.*$/, ""))).filter(Boolean))].slice(0, 5);
    if (format.provider !== "adsense") clean.extraHosts = extra;
  }
  return {
    unit: {
      id: id || input.id || `ad_${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
      name,
      format: input.format,
      provider: format.provider,
      placement,
      pages: placement === "site" ? pages : "all",
      enabled: input.enabled === true,
      params: clean,
      updatedAt: now.toISOString(),
    },
  };
}

const ADS_TXT_LINE = /^[a-z0-9.-]{3,100}\s*,\s*[A-Za-z0-9_.-]{1,80}\s*,\s*(?:DIRECT|RESELLER)(?:\s*,\s*[A-Za-z0-9]{1,40})?$/i;

function validateVerification(input = {}) {
  const adsenseAccount = String(input.adsenseAccount || "").trim();
  const monetag = String(input.monetag || "").trim();
  if (adsenseAccount && !/^ca-pub-\d{16}$/.test(adsenseAccount)) return { error: "AdSense account must look like ca-pub- followed by 16 digits." };
  if (monetag && !/^[a-f0-9]{16,64}$/i.test(monetag)) return { error: "Monetag verification code must be letters a-f and digits." };
  return { verification: { adsenseAccount, monetag } };
}

function validateAdsTxt(value) {
  const lines = (Array.isArray(value) ? value : String(value || "").split("\n")).map((line) => String(line).trim()).filter(Boolean);
  const bad = lines.find((line) => !line.startsWith("#") && !ADS_TXT_LINE.test(line));
  if (bad) return { error: `Not an ads.txt line: "${bad.slice(0, 80)}". Use: domain, account ID, DIRECT or RESELLER, optional ID.` };
  if (lines.length > 100) return { error: "Up to 100 ads.txt lines." };
  return { adsTxt: lines.map((line) => line.slice(0, 200)) };
}

// Until an administrator saves the Ads page: everything off, no network.
// The AdSense account meta tag and ads.txt line keep the site's existing
// AdSense verification (the production watchdog checks both).
function defaultAdsConfig() {
  return {
    enabled: false,
    units: [],
    verification: { adsenseAccount: "ca-pub-5101856964689063", monetag: "" },
    adsTxt: ["google.com, pub-5101856964689063, DIRECT, f08c47fec0942fa0"],
  };
}

function normalizeConfig(raw) {
  const base = defaultAdsConfig();
  if (!raw || typeof raw !== "object") return base;
  const units = (Array.isArray(raw.units) ? raw.units : [])
    .map((unit) => validateUnit(unit, { id: unit?.id, now: unit?.updatedAt ? new Date(unit.updatedAt) : new Date() }).unit)
    .filter(Boolean);
  const verification = validateVerification(raw.verification || base.verification).verification || base.verification;
  const adsTxt = validateAdsTxt(raw.adsTxt ?? base.adsTxt).adsTxt || base.adsTxt;
  return { enabled: raw.enabled === true, units, verification, adsTxt };
}

// What the public pages need: only switched-on ads, only while the global
// switch is on, only public values (IDs, addresses).
function publicAdsPlan(config) {
  const normalized = normalizeConfig(config);
  if (!normalized.enabled) return [];
  return normalized.units.filter((unit) => unit.enabled).map((unit) => ({
    id: unit.id,
    format: unit.format,
    provider: unit.provider,
    placement: unit.placement,
    pages: unit.pages,
    consent: PROVIDERS[unit.provider].consent,
    mode: FORMATS[unit.format].mode,
    params: unit.params,
  }));
}

// Content Security Policy for the main pages: the site's own needs, Google
// Analytics, plus the hosts of the ads that run in the page itself.
function contentSecurityPolicy(plan = [], { sensitive = false } = {}) {
  const script = ["'self'", "'unsafe-inline'", ...ANALYTICS_HOSTS.script];
  const connect = ["'self'", ...ANALYTICS_HOSTS.connect];
  const frame = ["'self'"];
  if (!sensitive) {
    for (const unit of plan) {
      if (unit.provider === "adsense") {
        script.push(...ADSENSE_HOSTS.script);
        connect.push(...ADSENSE_HOSTS.connect);
        frame.push(...ADSENSE_HOSTS.frame);
      } else if (unit.mode === "page") {
        const hosts = [unit.params.host, ...(unit.params.extraHosts || [])].map((host) => `https://${host}`);
        script.push(...hosts);
        connect.push(...hosts);
        frame.push(...hosts);
      }
    }
  }
  const unique = (list) => [...new Set(list)].join(" ");
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data: https://fonts.gstatic.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    `script-src ${unique(script)}`,
    `connect-src ${unique(connect)}`,
    `frame-src ${unique(frame)}`,
    "worker-src 'self' blob:",
    "upgrade-insecure-requests",
  ].join("; ");
}

// The isolated frame for an in-content network ad (Adsterra): its own page on
// Daraja's address, shown in a sandboxed iframe without same-origin access.
function frameDocument(unit) {
  const p = unit.params;
  const hosts = [p.host, ...(p.extraHosts || [])].map((host) => `https://${host}`).join(" ");
  const csp = [
    "default-src 'none'",
    `script-src 'unsafe-inline' ${hosts}`,
    `connect-src ${hosts}`,
    `frame-src ${hosts}`,
    "img-src https: data:",
    "style-src 'unsafe-inline'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
  const json = (value) => JSON.stringify(value).replace(/</g, "\\u003c");
  const body = unit.format === "adsterra-banner"
    ? `<script>atOptions = ${json({ key: p.key, format: "iframe", height: p.height, width: p.width, params: {} })};</script><script src="${p.src}"></script>`
    : `<script async data-cfasync="false" src="${p.src}"></script><div id="container-${p.key}"></div>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><style>html,body{margin:0;padding:0;background:transparent;overflow:hidden}</style></head><body>${body}</body></html>`;
  return { html, csp };
}

function frameSize(unit) {
  if (unit.format === "adsterra-banner") return { width: unit.params.width, height: unit.params.height };
  return { width: 728, height: 250 };
}

module.exports = {
  BANNER_SIZES,
  FORMATS,
  PAGE_SCOPES,
  PLACEMENTS,
  PROVIDERS,
  contentSecurityPolicy,
  defaultAdsConfig,
  frameDocument,
  frameSize,
  normalizeConfig,
  parseAdCode,
  publicAdsPlan,
  validateAdsTxt,
  validateUnit,
  validateVerification,
};
