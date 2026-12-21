// Workable postings (Phase 3.5, slice 3). Used to check one posting named by
// a discovery lead; it reads only Workable's public careers-page API, the same
// one an employer's Workable careers page uses (no sign-in, no token).
//
// Posting link: https://apply.workable.com/<account>/j/<shortcode>[/apply]
// Posting API:  https://apply.workable.com/api/v2/accounts/<account>/jobs/<shortcode>
// A removed posting answers 404 (the lead closes); Workable states no closing
// date, so a verified lead keeps no deadline unless a person adds the
// employer's own one.
const { cleanText, mapEmploymentType } = require("../../lib/jobs");
const { htmlToText } = require("./smartrecruiters");

// { account, shortcode } for a Workable posting link, or null.
function detectWorkablePosting(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.hostname.toLowerCase() !== "apply.workable.com" || url.port) return null;
    const match = url.pathname.match(/^\/([a-z0-9-]{2,80})\/j\/([A-Z0-9]{6,16})(?:\/(?:apply)?)?\/?$/i);
    return match ? { account: match[1].toLowerCase(), shortcode: match[2].toUpperCase() } : null;
  } catch {
    return null;
  }
}

function postingApiUrl({ account, shortcode }) {
  return `https://apply.workable.com/api/v2/accounts/${account}/jobs/${shortcode}`;
}

function postingPageUrl({ account, shortcode }) {
  return `https://apply.workable.com/${account}/j/${shortcode}/`;
}

// Whether Workable itself says the posting is no longer open.
function saysClosed(data) {
  return !data || (data.state && data.state !== "published");
}

// The posting as a Daraja vacancy, or null when it is not a Tanzania posting.
function mapPosting(data, target, { countryCode = "TZ", defaultCompanyName = "" } = {}) {
  if (!data || String(data.shortcode || "").toUpperCase() !== target.shortcode) return null;
  const places = [data.location, ...(Array.isArray(data.locations) ? data.locations : [])].filter(Boolean);
  const inCountry = places.some((place) => String(place.countryCode || "").toUpperCase() === countryCode);
  if (!inCountry || !cleanText(data.title)) return null;
  const place = places.find((entry) => String(entry.countryCode || "").toUpperCase() === countryCode) || {};
  const description = [data.description, data.requirements, data.benefits].map(htmlToText).filter(Boolean).join("\n\n");
  const sourceUrl = postingPageUrl(target);
  return {
    title: cleanText(data.title),
    company: defaultCompanyName,
    location: [place.city, place.region].map(cleanText).filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(", ") || "Tanzania",
    description,
    type: mapEmploymentType(data.type),
    sourceUrl,
    applicationUrl: sourceUrl,
    deadline: null,
    originalEvidence: { verified: true, deadlineVerified: false, originalUrl: sourceUrl },
  };
}

module.exports = { detectWorkablePosting, mapPosting, postingApiUrl, postingPageUrl, saysClosed };
