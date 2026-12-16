// Vacancy listing expiry (owner decision, 3 December 2026, option B).
//
// An official employer deadline always wins. A vacancy published without one
// (only after an admin verified the official advert) stays listed until an
// internal listing expiry: the end of the Tanzania day 14 days after the
// original publication date, or the first verified discovery date when the
// publication date is unknown. The expiry is never shown as a deadline,
// scraping never moves it, and only an admin with fresh evidence extends it.
// Plain date arithmetic only: no AI, no guessing.

const urlSafety = require("./url-safety.cjs");

const LISTING_DAYS = 14;
const EXTENSION_DAYS = 14;
const OPEN_UNTIL_FILLED = "OPEN_UNTIL_FILLED";
const EAT_OFFSET_MS = 3 * 60 * 60 * 1000; // Africa/Dar_es_Salaam, UTC+3, no daylight saving

function toDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

// 23:59:59.999 in Tanzania on the calendar day of `date` + `days`.
function endOfTanzaniaDay(date, days = 0) {
  const start = toDate(date);
  if (!start) return null;
  const local = new Date(start.getTime() + EAT_OFFSET_MS);
  const endLocal = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + days, 23, 59, 59, 999);
  return new Date(endLocal - EAT_OFFSET_MS);
}

// The listing start: the original publication date when known and believable,
// otherwise the first verified discovery date (the job record's createdAt).
function listingStart({ publishedOn, discoveredAt }, now = new Date()) {
  const published = toDate(publishedOn);
  const discovered = toDate(discoveredAt) || now;
  if (published && published.getTime() <= now.getTime()) return published;
  return discovered;
}

function computeListingExpiry(start) {
  return endOfTanzaniaDay(start, LISTING_DAYS);
}

// When a vacancy stops being listed: the official deadline, else the
// internal listing expiry. null means it cannot be listed.
function closesAt(job) {
  if (!job) return null;
  return toDate(job.deadline) || toDate(job.listingExpiresAt);
}

function isListingOpen(job, now = new Date()) {
  const end = closesAt(job);
  return Boolean(end && end.getTime() >= now.getTime());
}

function hasOfficialDeadline(job) {
  return Boolean(toDate(job?.deadline));
}

// Prisma fragments. Keep them inside AND so callers can add their own OR.
function openListingWhere(now = new Date()) {
  return { OR: [{ deadline: { gte: now } }, { deadline: null, listingExpiresAt: { gte: now } }] };
}

function closedListingWhere(now = new Date()) {
  return { OR: [{ deadline: { lt: now } }, { deadline: null, listingExpiresAt: { lt: now } }] };
}

// A vacancy waiting for review without an official deadline can only be
// published inside its 14-day listing window (D-045). The window starts no
// later than the first discovery (the record's createdAt), so it has passed
// once the end of the Tanzania day 14 days after discovery is behind us; the
// publish step then refuses it ("more than 14 days old"). Same rule, same
// dates: these fragments only let the review queue and the lifecycle apply it.
// A record discovered before this instant is past its window.
function reviewWindowCutoff(now = new Date()) {
  return new Date(endOfTanzaniaDay(now, -15).getTime() + 1);
}

function reviewOpenWhere(now = new Date()) {
  return {
    OR: [
      { deadline: { gte: now } },
      { deadline: null, listingExpiresAt: { gte: now } },
      { deadline: null, listingExpiresAt: null, createdAt: { gte: reviewWindowCutoff(now) } },
    ],
  };
}

function reviewClosedWhere(now = new Date()) {
  return {
    OR: [
      { deadline: { lt: now } },
      { deadline: null, listingExpiresAt: { lt: now } },
      { deadline: null, listingExpiresAt: null, createdAt: { lt: reviewWindowCutoff(now) } },
    ],
  };
}

function listableWhere() {
  return { OR: [{ deadline: { not: null } }, { listingExpiresAt: { not: null } }] };
}

// An extension needs fresh evidence and always counts from today, so stale
// evidence can never push the listing further than 14 days from now.
function computeExtension(job, now = new Date()) {
  if (hasOfficialDeadline(job)) return { error: "This vacancy has an official deadline. Edit the deadline instead." };
  if (!toDate(job?.listingExpiresAt)) return { error: "This vacancy has no listing expiry to extend." };
  const next = endOfTanzaniaDay(now, EXTENSION_DAYS);
  if (next.getTime() <= new Date(job.listingExpiresAt).getTime()) {
    return { error: "The listing already runs at least 14 days from today." };
  }
  return { listingExpiresAt: next };
}

// Hosts that only repeat other people's adverts (job boards, social media,
// link shorteners). A page there is a discovery lead, never independent
// evidence. Government portals (*.go.tz) are official and stay allowed.
const NON_EVIDENCE_HOSTS = [
  ...urlSafety.SEARCH_AND_SHORTENER_HOSTS,
  ...urlSafety.SOCIAL_HOSTS,
  ...urlSafety.MESSAGING_HOSTS,
  ...urlSafety.JOB_BOARD_HOSTS,
  "daraja.co.tz",
];

function hostOf(url) {
  try {
    const parsed = new URL(String(url || ""));
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "";
    return parsed.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

// aggregatorHosts: hosts of the general job-board sources in the catalogue.
function isIndependentEvidenceUrl(url, aggregatorHosts = []) {
  const host = hostOf(url);
  if (!host || !String(url).startsWith("https://")) return false;
  if (host.endsWith(".go.tz")) return true;
  const blocked = [...NON_EVIDENCE_HOSTS, ...aggregatorHosts.map((value) => String(value).toLowerCase().replace(/^www\./, ""))];
  return !blocked.some((item) => item && (host === item || host.endsWith(`.${item}`)));
}

function aggregatorHostsFromCatalog(catalog = []) {
  return catalog
    .filter((source) => source?.category === "general_tanzania_job_websites")
    .map((source) => hostOf(source.url))
    .filter((host) => host && !host.endsWith(".go.tz"));
}

function noDeadlineLabel(job) {
  return job?.deadlineWording === OPEN_UNTIL_FILLED ? "Open until filled" : "Application deadline not specified";
}

module.exports = {
  LISTING_DAYS,
  EXTENSION_DAYS,
  OPEN_UNTIL_FILLED,
  endOfTanzaniaDay,
  listingStart,
  computeListingExpiry,
  closesAt,
  isListingOpen,
  hasOfficialDeadline,
  openListingWhere,
  closedListingWhere,
  reviewWindowCutoff,
  reviewOpenWhere,
  reviewClosedWhere,
  listableWhere,
  computeExtension,
  noDeadlineLabel,
  hostOf,
  isIndependentEvidenceUrl,
  aggregatorHostsFromCatalog,
};
