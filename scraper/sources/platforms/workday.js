const { SCRAPER_USER_AGENT } = require("../../lib/runtime-config");
const urlSafety = require("../../../lib/url-safety.cjs");
const { cleanText, deduplicateJobs, mapEmploymentType } = require("../../lib/jobs");
const { htmlToText } = require("./smartrecruiters");

// Reusable reader for employers whose careers site runs on Workday
// (Phase 3.3, HC-04). Everything employer-specific comes from the source's
// `platform` settings in the catalogue:
//   tenant             Workday tenant (first part of the host)
//   instance           Workday data centre, e.g. "wd1" or "wd3"
//   site               careers site name (first part of the path)
//   countryName        country to keep, as Workday names it (default "Tanzania")
//   closingUtcOffset   offset of the employer's closing time (default "+03:00")
//   defaultCompanyName employer name when a posting names none
//   companyNames       optional map from Workday's employer label to the public name
//   sourceIdPrefix     prefix for stable vacancy IDs (default: source id)
// It reads the public careers-site API only, through the shared URL-safety
// guard, and keeps only postings whose page is on the same Workday site.
const PAGE_SIZE = 20; // Workday's own maximum
const MAX_POSTINGS = 200;
const REQUEST_TIMEOUT_MS = 20_000;

function siteSettings(platform = {}) {
  const tenant = String(platform.tenant || "");
  const instance = String(platform.instance || "");
  const site = String(platform.site || "");
  if (
    !/^[a-z0-9-]{2,63}$/.test(tenant) ||
    !/^wd\d{1,3}$/.test(instance) ||
    !/^[A-Za-z0-9_-]{2,100}$/.test(site)
  ) {
    throw new Error("Workday source needs valid platform.tenant, platform.instance and platform.site");
  }
  const origin = `https://${tenant}.${instance}.myworkdayjobs.com`;
  return { origin, siteUrl: `${origin}/${site}`, apiRoot: `${origin}/wday/cxs/${tenant}/${site}` };
}

function platformSettings(source = {}) {
  const platform = source.platform || {};
  return {
    ...siteSettings(platform),
    countryName: platform.countryName || "Tanzania",
    closingUtcOffset: /^[+-]\d{2}:\d{2}$/.test(platform.closingUtcOffset || "") ? platform.closingUtcOffset : "+03:00",
    defaultCompanyName: platform.defaultCompanyName || "",
    companyNames: platform.companyNames && typeof platform.companyNames === "object" ? platform.companyNames : {},
    sourceIdPrefix: platform.sourceIdPrefix || source.id || "workday",
    label: source.name || "Workday careers",
  };
}

async function requestJson(url, label, { fetchFn, body } = {}) {
  const response = await urlSafety.safeFetch(url, {
    fetchFn,
    httpsOnly: true,
    maxRedirects: 0,
    timeoutMs: REQUEST_TIMEOUT_MS,
    method: body ? "POST" : "GET",
    headers: {
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
      "User-Agent": SCRAPER_USER_AGENT,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) throw new Error(`${label} returned HTTP ${response.status}.`);
  return response.json();
}

// Workday lists a "locationCountry" filter (top level or inside
// "locationMainGroup"). Returns the filter id for the configured country,
// null when that country has no postings, and throws when the filter is gone.
function countryFacetId(facets, countryName) {
  const groups = [];
  const walk = (items) => {
    for (const item of items || []) {
      if (item?.facetParameter === "locationCountry") groups.push(item);
      else if (item?.facetParameter) walk(item.values);
    }
  };
  walk(facets);
  if (!groups.length) return undefined;
  const wanted = countryName.toLowerCase();
  for (const group of groups) {
    const match = (group.values || []).find((value) => cleanText(value.descriptor).toLowerCase() === wanted);
    if (match?.id) return match.id;
  }
  return null;
}

async function collectSummaries(settings, fetchFn) {
  const url = `${settings.apiRoot}/jobs`;
  const first = await requestJson(url, settings.label, {
    fetchFn,
    body: { appliedFacets: {}, limit: PAGE_SIZE, offset: 0, searchText: "" },
  });
  const facetId = countryFacetId(first.facets, settings.countryName);
  if (facetId === undefined) throw new Error(`${settings.label} returned no country filter.`);
  if (facetId === null) return Object.assign([], { complete: true });

  const postings = [];
  for (let offset = 0; offset < MAX_POSTINGS; offset += PAGE_SIZE) {
    const page = await requestJson(url, settings.label, {
      fetchFn,
      body: { appliedFacets: { locationCountry: [facetId] }, limit: PAGE_SIZE, offset, searchText: "" },
    });
    if (!Array.isArray(page.jobPostings)) throw new Error(`${settings.label} returned malformed data.`);
    postings.push(...page.jobPostings);
    if (page.jobPostings.length < PAGE_SIZE || postings.length >= Number(page.total || 0)) {
      postings.complete = true;
      break;
    }
  }
  return postings;
}

// Workday unposts a job "after 23:59 on the previous day" (00:00 on the end
// date) in the time zone of the job's primary location (Workday admin guide,
// "Job Posting End Date and Time Left to Apply"). The last day to apply is the
// day before; stored as that day's last second in the primary location's zone.
function closingTime(endDate, utcOffset = "+03:00") {
  const match = String(endDate || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const takenDown = new Date(`${match[1]}-${match[2]}-${match[3]}T00:00:00${utcOffset}`);
  if (Number.isNaN(takenDown.getTime())) return null;
  return new Date(takenDown.getTime() - 1000).toISOString();
}

function isOnSite(value, settings) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.origin === settings.origin && url.pathname.startsWith(`${new URL(settings.siteUrl).pathname}/`);
  } catch {
    return false;
  }
}

function localLocation(info, countryName) {
  const pattern = new RegExp(`\\b${countryName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
  if (cleanText(info.country?.descriptor).toLowerCase() === countryName.toLowerCase()) {
    return cleanText(info.location) || countryName;
  }
  const extra = (info.additionalLocations || []).map(cleanText).find((value) => pattern.test(value));
  return extra || null;
}

function companyName(hiringOrganization, settings) {
  // Workday prefixes the legal entity with an internal number ("5445 Absa ...").
  const label = cleanText(hiringOrganization?.name).replace(/^\d+\s+/, "");
  if (label && settings.companyNames[label]) return settings.companyNames[label];
  if (!label || /not yet known/i.test(label)) return settings.defaultCompanyName;
  return label;
}

function mapPosting(detail, settings) {
  const info = detail?.jobPostingInfo;
  if (!info || info.posted === false || info.canApply === false) return null;
  const location = localLocation(info, settings.countryName);
  if (!location) return null;
  if (!isOnSite(info.externalUrl, settings)) return null;
  const reference = cleanText(info.jobReqId || info.id);
  if (!reference) return null;

  const sourceUrl = new URL(info.externalUrl).toString();
  // The configured offset is only known to be right when the primary location
  // is in the configured country. Otherwise the zone is unknown: no closing
  // time is guessed (the snapshot still removes the job when Workday unposts it).
  const primaryIsLocal = cleanText(info.country?.descriptor).toLowerCase() === settings.countryName.toLowerCase();
  const deadline = primaryIsLocal ? closingTime(info.endDate, settings.closingUtcOffset) : null;
  return {
    sourceId: `${settings.sourceIdPrefix}-${reference}`,
    title: info.title,
    company: companyName(detail.hiringOrganization, settings),
    location,
    description: htmlToText(info.jobDescription),
    type: mapEmploymentType(info.timeType),
    sourceUrl,
    applicationUrl: sourceUrl,
    deadline,
    originalEvidence: {
      verified: true,
      deadlineVerified: Boolean(deadline),
      originalUrl: sourceUrl,
    },
    companyLogo: null,
    representativeImage: null,
    language: "en",
  };
}

async function collectWorkdayJobs(source, { fetchFn } = {}) {
  const settings = platformSettings(source);
  const summaries = await collectSummaries(settings, fetchFn);
  const jobs = [];
  // Every summary passed Workday's own country filter, so one that cannot be
  // read or mapped is an unread posting, not a closed one.
  let skipped = 0;
  for (const summary of summaries) {
    const path = String(summary?.externalPath || "");
    if (!/^\/job\/[^?#]+$/.test(path) || path.includes("..")) {
      skipped += 1;
      continue;
    }
    const detail = await requestJson(`${settings.apiRoot}${path}`, settings.label, { fetchFn });
    const job = mapPosting(detail, settings);
    if (job) jobs.push(job);
    else skipped += 1;
  }
  const result = deduplicateJobs(jobs, {
    source: source.id,
    baseUrl: settings.siteUrl,
    company: settings.defaultCompanyName,
  });
  skipped += result.rejected || 0;
  // Complete only when every advert on the board was listed and read.
  if (skipped || summaries.complete !== true) {
    result.health = { incompleteSnapshot: true, skipped, ...(summaries.complete !== true && { truncated: true }) };
  } else {
    result.health = { completeSnapshot: true };
  }
  return result;
}

// Detector: proposes this platform for a pasted careers URL.
function detectWorkday(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().match(/^([a-z0-9-]{2,63})\.(wd\d{1,3})\.myworkdayjobs\.com$/);
    if (url.protocol !== "https:" || !host) return null;
    const parts = url.pathname.split("/").filter(Boolean);
    const site = /^[a-z]{2}-[A-Z]{2}$/.test(parts[0] || "") ? parts[1] : parts[0];
    return site && /^[A-Za-z0-9_-]{2,100}$/.test(site)
      ? { adapter: "workday", platform: { tenant: host[1], instance: host[2], site } }
      : null;
  } catch {
    return null;
  }
}

module.exports = {
  closingTime,
  collectWorkdayJobs,
  countryFacetId,
  detectWorkday,
  mapPosting,
  platformSettings,
};
