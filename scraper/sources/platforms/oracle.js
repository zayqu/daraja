// Oracle Recruiting Cloud (Oracle Fusion HCM "Candidate Experience") postings.
// Phase 3.5: the most common recruitment platform behind Tanzanian discovery
// leads not yet read by Daraja (43 Fursa leads in 45 days, 16 Dec 2026). Used
// to check one posting named by a lead; it reads only the employer's own
// public Candidate Experience API on its Oracle host.
//
// Posting link: https://<pod>.fa.<region>.oraclecloud.com/hcmUI/CandidateExperience/<lang>/sites/<site>/job/<id>
// Posting API:  https://<pod>.fa.<region>.oraclecloud.com/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails
//               ?expand=all&onlyData=true&finder=ById;Id="<id>",siteNumber=<site>
const { cleanText, mapEmploymentType } = require("../../lib/jobs");
const { htmlToText } = require("./smartrecruiters");

const HOST = /^[a-z0-9-]{2,63}\.fa\.[a-z0-9-]{2,30}\.oraclecloud\.com$/;

// { host, site, id } for an Oracle Candidate Experience posting link, or null.
function detectOraclePosting(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || !HOST.test(host)) return null;
    const match = url.pathname.match(/^\/hcmUI\/CandidateExperience\/[a-z]{2}(?:-[A-Z]{2})?\/sites\/([A-Za-z0-9_]{2,40})\/(?:job|requisitions\/preview)\/(\d{1,12})(?:\/|$)/);
    return match ? { host, site: match[1], id: match[2] } : null;
  } catch {
    return null;
  }
}

function postingApiUrl({ host, site, id }) {
  return `https://${host}/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails` +
    `?expand=all&onlyData=true&finder=ById;Id=%22${id}%22,siteNumber=${site}`;
}

function postingPageUrl({ host, site, id }) {
  return `https://${host}/hcmUI/CandidateExperience/en/sites/${site}/job/${id}`;
}

// The posting as a Daraja vacancy, or null when it is not an open Tanzania
// posting. The closing time is the one Oracle states, with its own offset.
function mapPosting(data, target, { countryCode = "TZ", defaultCompanyName = "" } = {}) {
  const item = Array.isArray(data?.items) ? data.items[0] : null;
  if (!item || String(item.Id) !== String(target.id)) return null;
  const inCountry = String(item.PrimaryLocationCountry || "").toUpperCase() === countryCode ||
    (item.secondaryLocations || []).some((place) => String(place?.CountryCode || "").toUpperCase() === countryCode);
  if (!inCountry || !cleanText(item.Title)) return null;
  const end = item.ExternalPostedEndDate ? new Date(item.ExternalPostedEndDate) : null;
  const deadline = end && !Number.isNaN(end.getTime()) && /[zZ]|[+-]\d{2}:?\d{2}$/.test(item.ExternalPostedEndDate) ? end : null;
  const description = [item.ExternalDescriptionStr, item.ExternalResponsibilitiesStr, item.ExternalQualificationsStr]
    .map(htmlToText).filter(Boolean).join("\n\n");
  const sourceUrl = postingPageUrl(target);
  return {
    title: cleanText(item.Title),
    company: cleanText(item.LegalEmployer) || defaultCompanyName,
    location: cleanText(item.PrimaryLocation) || "Tanzania",
    description,
    type: mapEmploymentType(item.JobSchedule),
    sourceUrl,
    applicationUrl: sourceUrl,
    deadline,
    originalEvidence: { verified: true, deadlineVerified: Boolean(deadline), originalUrl: sourceUrl },
  };
}

module.exports = { detectOraclePosting, mapPosting, postingApiUrl, postingPageUrl };
