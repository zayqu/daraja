const cheerio = require("cheerio");
const { SCRAPER_USER_AGENT } = require("../../lib/runtime-config");
const urlSafety = require("../../../lib/url-safety.cjs");
const { cleanText, deduplicateJobs, mapEmploymentType } = require("../../lib/jobs");
const { extractDeadlineText } = require("../verified-agency");
const { htmlToText } = require("./smartrecruiters");

// Reusable reader for employers whose job board runs on Greenhouse
// (Phase 3.3, HC-04). Everything employer-specific comes from the source's
// `platform` settings in the catalogue:
//   board              Greenhouse board token (in job-boards.greenhouse.io/<board>)
//   countryName        country a posting's stated location must name (default "Tanzania")
//   defaultCompanyName employer name when a posting names none
//   companyNames       optional map from Greenhouse's company label to the public name
//   sourceIdPrefix     prefix for stable vacancy IDs (default: source id)
// It reads the public Job Board API only, through the shared URL-safety guard.
const API_HOST = "https://boards-api.greenhouse.io";
const BOARD_HOSTS = new Set(["job-boards.greenhouse.io", "boards.greenhouse.io"]);
const REQUEST_TIMEOUT_MS = 20_000;

function boardToken(value) {
  const board = String(value || "");
  if (!/^[A-Za-z0-9_-]{2,100}$/.test(board)) {
    throw new Error("Greenhouse source needs a valid platform.board");
  }
  return board;
}

function platformSettings(source = {}) {
  const platform = source.platform || {};
  const board = boardToken(platform.board);
  return {
    board,
    apiUrl: `${API_HOST}/v1/boards/${board}/jobs?content=true`,
    boardUrl: `https://job-boards.greenhouse.io/${board}`,
    countryName: platform.countryName || "Tanzania",
    defaultCompanyName: platform.defaultCompanyName || "",
    companyNames: platform.companyNames && typeof platform.companyNames === "object" ? platform.companyNames : {},
    sourceIdPrefix: platform.sourceIdPrefix || source.id || "greenhouse",
    label: source.name || "Greenhouse careers",
  };
}

// Greenhouse returns the advert as entity-escaped HTML.
function decodeContent(value) {
  if (!value) return "";
  return cheerio.load(`<main>${value}</main>`)("main").text();
}

// A posting is kept only when its stated location (or one of its offices)
// names the configured country. Template placeholders never count.
function localLocation(posting, countryName) {
  const pattern = new RegExp(`\\b${countryName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
  const named = cleanText(posting?.location?.name);
  if (named && !/\{\{|\}\}/.test(named) && pattern.test(named)) return named;
  for (const office of posting?.offices || []) {
    const text = [office?.name, office?.location].map(cleanText).filter(Boolean).join(", ");
    if (text && !/\{\{|\}\}/.test(text) && pattern.test(text)) {
      return named && !/\{\{|\}\}/.test(named) ? `${named}, ${countryName}` : countryName;
    }
  }
  return null;
}

// "Clearly elsewhere" means a location written as "place, country" (as in
// "Muramvya, Burundi"). An empty value, a template placeholder or a bare
// name such as "Head Office" does not say where the job is.
function placeWithCountry(value) {
  const text = cleanText(value);
  return Boolean(text) && !/\{\{|\}\}/.test(text) && /,\s*[A-Za-z][A-Za-z .'-]+$/.test(text);
}
function namesAnyPlace(posting) {
  return placeWithCountry(posting?.location?.name) ||
    (posting?.offices || []).some((office) => placeWithCountry(office?.location) || placeWithCountry(office?.name));
}

const TIME = /^\s*(?:,|at|by|before|-)?\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.|hrs|h)?\b(\s*(?:EAT|East Africa(?:n)? Time))?/i;
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

function isoDay(dateText) {
  const text = cleanText(dateText).replace(/,/g, " ");
  let day;
  let month;
  let year;
  let match = text.match(/^(?:[A-Za-z]+\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+)\s+(\d{4})$/);
  if (match) [, day, month, year] = match;
  else if ((match = text.match(/^([A-Za-z]+)\s+(\d{1,2})\s+(\d{4})$/))) [, month, day, year] = match;
  else return null;
  const index = MONTHS.findIndex((name) => name.startsWith(String(month).toLowerCase().slice(0, 3)));
  if (index < 0) return null;
  return `${year}-${String(index + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// The employer's stated deadline: the structured field first, otherwise an
// explicitly labelled date in the advert ("Application Deadline 14 February
// 2027"). A stated time is kept exactly (Tanzania time unless another zone is
// given); a time that cannot be read means no deadline is claimed.
function statedDeadline(posting, text) {
  if (posting?.application_deadline) {
    const structured = new Date(posting.application_deadline);
    return Number.isNaN(structured.getTime()) ? null : posting.application_deadline;
  }
  const date = extractDeadlineText(text);
  if (!date) return null;
  const after = text.slice(text.indexOf(date) + date.length, text.indexOf(date) + date.length + 40);
  const time = after.match(TIME);
  const stated = time && (time[2] || time[3]);
  if (!stated) return date;
  // A time in another zone is not converted by guesswork.
  if (/^\s*(?:GMT|UTC|CAT|WAT|SAST|CET|BST|EST|EDT|PST|PDT|[+-]\d{1,2})/i.test(after.slice(time[0].length))) return null;
  const day = isoDay(date);
  if (!day) return null;
  let hour = Number(time[1]);
  const minute = Number(time[2] || 0);
  const meridiem = String(time[3] || "").toLowerCase().replace(/\./g, "");
  if (meridiem === "pm" && hour < 12) hour += 12;
  if (meridiem === "am" && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;
  return `${day}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00+03:00`;
}

function officialUrl(posting, settings) {
  try {
    const url = new URL(posting?.absolute_url);
    if (url.protocol === "https:" && BOARD_HOSTS.has(url.hostname.toLowerCase())) {
      url.search = "";
      url.hash = "";
      return url.toString();
    }
  } catch {
    // fall through to the board's own job page
  }
  return /^\d{1,15}$/.test(String(posting?.id)) ? `${settings.boardUrl}/jobs/${posting.id}` : null;
}

function companyName(posting, settings) {
  const label = cleanText(posting?.company_name);
  if (label && settings.companyNames[label]) return settings.companyNames[label];
  return label || settings.defaultCompanyName;
}

function mapPosting(posting, settings) {
  const location = localLocation(posting, settings.countryName);
  if (!location) return null;
  const sourceUrl = officialUrl(posting, settings);
  if (!sourceUrl || !cleanText(posting?.title)) return null;
  const description = htmlToText(decodeContent(posting.content));
  const deadline = statedDeadline(posting, description);
  const employmentType = (posting.metadata || []).find((field) => /employment type/i.test(field?.name || ""))?.value;
  return {
    sourceId: `${settings.sourceIdPrefix}-${posting.id}`,
    title: posting.title,
    company: companyName(posting, settings),
    location,
    description,
    type: mapEmploymentType(Array.isArray(employmentType) ? employmentType.join(" ") : employmentType),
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
    language: posting.language || "en",
  };
}

async function collectGreenhouseJobs(source, { fetchFn } = {}) {
  const settings = platformSettings(source);
  const response = await urlSafety.safeFetch(settings.apiUrl, {
    fetchFn,
    httpsOnly: true,
    maxRedirects: 0,
    timeoutMs: REQUEST_TIMEOUT_MS,
    headers: { Accept: "application/json", "User-Agent": SCRAPER_USER_AGENT },
  });
  if (!response.ok) throw new Error(`${settings.label} returned HTTP ${response.status}.`);
  const data = await response.json();
  if (!Array.isArray(data?.jobs)) throw new Error(`${settings.label} returned malformed data.`);
  const jobs = [];
  // A posting whose location names no country at all (empty, or a template
  // placeholder with no office) is unread, not closed. A posting that clearly
  // names another country is simply not ours.
  let skipped = 0;
  for (const posting of data.jobs) {
    const job = mapPosting(posting, settings);
    if (job) jobs.push(job);
    else if (!namesAnyPlace(posting)) skipped += 1;
  }
  const result = deduplicateJobs(jobs, {
    source: source.id,
    baseUrl: settings.boardUrl,
    company: settings.defaultCompanyName,
  });
  if (skipped) result.health = { incompleteSnapshot: true, skipped };
  return result;
}

// Detector: proposes this platform for a pasted job-board URL.
function detectGreenhouse(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !BOARD_HOSTS.has(url.hostname.toLowerCase())) return null;
    const board = url.pathname.split("/").filter(Boolean)[0];
    return board && /^[A-Za-z0-9_-]{2,100}$/.test(board) ? { adapter: "greenhouse", platform: { board } } : null;
  } catch {
    return null;
  }
}

module.exports = {
  collectGreenhouseJobs,
  detectGreenhouse,
  mapPosting,
  platformSettings,
  statedDeadline,
};
