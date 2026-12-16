const { SCRAPER_USER_AGENT } = require("../../lib/runtime-config");
const cheerio = require("cheerio");

const {
  cleanText,
  deduplicateJobs,
  mapEmploymentType,
} = require("../../lib/jobs");
const { extractSourceMedia, fetchSourcePageMetadata } = require("../../lib/source-page");

// Reusable reader for employers whose careers site runs on SmartRecruiters
// (Phase 3.3, HC-04). Everything employer-specific comes from the source's
// `platform` settings in the catalogue:
//   company            SmartRecruiters company identifier (in the jobs URL)
//   country            ISO country code of the postings to keep (default "tz")
//   defaultCompanyName employer name when a posting has no company code
//   sourceIdPrefix     prefix for stable vacancy IDs (default: source id)
// It reads the public postings API only, and keeps only postings whose
// posting and apply links are on SmartRecruiters itself.
const PAGE_SIZE = 100;
const MAX_POSTINGS = 500;
const REQUEST_TIMEOUT_MS = 20_000;

function requestOptions() {
  return {
    headers: {
      Accept: "application/json",
      "User-Agent": SCRAPER_USER_AGENT,
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  };
}

function apiRoot(company) {
  if (!/^[A-Za-z0-9_-]{2,80}$/.test(String(company || ""))) {
    throw new Error("SmartRecruiters source needs a valid platform.company");
  }
  return `https://api.smartrecruiters.com/v1/companies/${company}/postings`;
}

async function fetchJson(url, fetchFn, label) {
  const response = await fetchFn(url, requestOptions());
  if (!response.ok) {
    throw new Error(`${label} returned HTTP ${response.status}.`);
  }
  return response.json();
}

function htmlToText(value) {
  if (!value) return "";
  const $ = cheerio.load(`<main>${value}</main>`);
  $("br").replaceWith("\n");
  $("li").each((_, element) => {
    $(element).prepend("• ").append("\n");
  });
  $("p, h1, h2, h3, h4").each((_, element) => {
    $(element).append("\n");
  });
  return $("main")
    .text()
    .split(/\n+/)
    .map(cleanText)
    .filter(Boolean)
    .join("\n\n");
}


function getCompanyName(posting, defaultCompanyName) {
  const companyCode = posting.customField?.find(
    (field) => field.fieldLabel === "Company Code"
  )?.valueLabel;
  return cleanText(companyCode) || cleanText(defaultCompanyName) || cleanText(posting.company?.name) || "";
}

function isOfficialSmartRecruitersUrl(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return (
      url.protocol === "https:" &&
      (
        host === "jobs.smartrecruiters.com" ||
        host === "www.smartrecruiters.com" ||
        host === "smartrecruiters.com"
      )
    );
  } catch {
    return false;
  }
}

function getOfficialApplyUrl(posting) {
  return isOfficialSmartRecruitersUrl(posting?.applyUrl)
    ? new URL(posting.applyUrl).toString()
    : null;
}

function getOfficialPostingUrl(posting) {
  if (isOfficialSmartRecruitersUrl(posting?.postingUrl)) {
    return new URL(posting.postingUrl).toString();
  }
  if (isOfficialSmartRecruitersUrl(posting?.applyUrl)) {
    const url = new URL(posting.applyUrl);
    url.searchParams.delete("oga");
    return url.toString();
  }
  return null;
}

function mapPosting(posting, { country = "tz", defaultCompanyName = "", sourceIdPrefix = "smartrecruiters" } = {}) {
  if (
    !posting?.active ||
    posting.location?.country?.toLowerCase() !== String(country).toLowerCase()
  ) {
    return null;
  }

  const sourceUrl = getOfficialPostingUrl(posting);
  const applicationUrl = getOfficialApplyUrl(posting);
  if (!sourceUrl || !applicationUrl) return null;

  const sections = posting.jobAd?.sections || {};
  const description = [
    sections.jobDescription?.text,
    sections.qualifications?.text,
    sections.additionalInformation?.text,
  ]
    .map(htmlToText)
    .filter(Boolean)
    .join("\n\n");

  const companyDescriptionHtml =
    posting.jobAd?.sections?.companyDescription?.text || "";
  const media = extractSourceMedia(companyDescriptionHtml, sourceUrl);
  const companyLogo =
    cleanText(posting.company?.logoUrl) ||
    cleanText(posting.company?.logo) ||
    media.companyLogo ||
    null;

  return {
    sourceId: `${sourceIdPrefix}-${posting.id}`,
    title: posting.name,
    company: getCompanyName(posting, defaultCompanyName),
    location:
      cleanText(posting.location?.city) ||
      cleanText(posting.location?.fullLocation) ||
      "Tanzania",
    description,
    type: mapEmploymentType(posting.typeOfEmployment?.label),
    sourceUrl,
    applicationUrl,
    deadline: posting.validThrough || null,
    originalEvidence: {
      verified: true,
      deadlineVerified: Boolean(posting.validThrough),
      originalUrl: sourceUrl,
    },
    companyLogo,
    representativeImage: media.representativeImage,
    language: posting.language?.code || "en",
  };
}

function platformSettings(source = {}) {
  const platform = source.platform || {};
  return {
    company: platform.company,
    country: platform.country || "tz",
    defaultCompanyName: platform.defaultCompanyName || "",
    sourceIdPrefix: platform.sourceIdPrefix || source.id || "smartrecruiters",
    label: source.name || "SmartRecruiters careers",
  };
}

async function collectPostingSummaries(root, fetchFn, label) {
  const postings = [];

  for (let offset = 0; offset < MAX_POSTINGS; offset += PAGE_SIZE) {
    const page = await fetchJson(`${root}?limit=${PAGE_SIZE}&offset=${offset}`, fetchFn, label);
    if (!Array.isArray(page.content)) {
      throw new Error(`${label} returned malformed data.`);
    }

    postings.push(...page.content);
    if (
      page.content.length < PAGE_SIZE ||
      postings.length >= Number(page.totalFound || 0)
    ) {
      postings.complete = true;
      break;
    }
  }

  return postings;
}

async function collectSmartRecruitersJobs(source, { fetchFn = fetch } = {}) {
  const settings = platformSettings(source);
  const root = apiRoot(settings.company);
  const summaries = await collectPostingSummaries(root, fetchFn, settings.label);
  const local = summaries.filter(
    (posting) => posting.location?.country?.toLowerCase() === settings.country.toLowerCase()
  );
  const detailed = [];
  // Every local posting was identified by SmartRecruiters' own country code;
  // one that cannot be mapped is unread, not closed.
  let skipped = 0;

  for (const posting of local) {
    const detail = await fetchJson(`${root}/${posting.id}`, fetchFn, settings.label);
    const job = mapPosting(detail, settings);
    if (job) detailed.push(job);
    else skipped += 1;
  }

  if (detailed.length && detailed.some((job) => !job.companyLogo)) {
    const officialPosting = detailed.find((job) => job.sourceUrl)?.sourceUrl;
    if (officialPosting) {
      const pageMedia = await fetchSourcePageMetadata(officialPosting, {
        fetchFn,
      });
      if (pageMedia.companyLogo || pageMedia.representativeImage) {
        for (const job of detailed) {
          job.companyLogo = job.companyLogo || pageMedia.companyLogo;
          job.representativeImage =
            job.representativeImage || pageMedia.representativeImage;
        }
      }
    }
  }

  const result = deduplicateJobs(detailed, {
    source: source.id,
    baseUrl: `https://jobs.smartrecruiters.com/${settings.company}`,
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
function detectSmartRecruiters(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || !["jobs.smartrecruiters.com", "careers.smartrecruiters.com"].includes(host)) return null;
    const company = url.pathname.split("/").filter(Boolean)[0];
    return company && /^[A-Za-z0-9_-]{2,80}$/.test(company) ? { adapter: "smartrecruiters", platform: { company } } : null;
  } catch {
    return null;
  }
}

module.exports = {
  apiRoot,
  collectSmartRecruitersJobs,
  detectSmartRecruiters,
  getOfficialApplyUrl,
  getOfficialPostingUrl,
  htmlToText,
  mapPosting,
  platformSettings,
};
