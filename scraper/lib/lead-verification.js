// Phase 3.5, slice 1: check a discovery lead (Fursa and similar boards) at the
// employer's own advert, automatically, before asking a person.
//
// A lead's application link is only used as an identifier. When it names a
// posting on a recruitment platform Daraja already reads (Workday, Greenhouse,
// SmartRecruiters), the posting is read from that platform's own public API,
// through the shared URL-safety guard, with the platform reader's own mapping
// (the same checks as a catalogue platform source: open, in Tanzania, on the
// employer's site). Nothing else a board supplies is followed. Readers:
// Workday, Greenhouse, SmartRecruiters, Oracle (slice 2), Workable (slice 3).
//
// Outcomes:
// - verified: the employer's advert is open and is the same role. The lead
//   takes the employer's facts (title, description, exact closing time,
//   official link) and its original-source evidence. It still goes to review
//   (the discovery source never publishes automatically): a person confirms,
//   but no longer has to find the advert or retype its facts.
// - closed: the platform says the posting is gone or no longer open. The
//   lead is closed (lifecycle; reversible).
// - mismatch: the posting is a different role or not in Tanzania; the lead
//   is left for a person.
// - unsupported: an email address, an employer website or another platform;
//   left for a person (later slices).
// - unreadable: the platform could not be read this run; left unchanged.

const urlSafety = require("../../lib/url-safety.cjs");
const { SCRAPER_USER_AGENT } = require("./runtime-config");
const workday = require("../sources/platforms/workday");
const greenhouse = require("../sources/platforms/greenhouse");
const smartrecruiters = require("../sources/platforms/smartrecruiters");
const oracle = require("../sources/platforms/oracle");
const workable = require("../sources/platforms/workable");
const { getJobPostingJson, pageIsClosed } = require("../sources/verified-agency");
const { aggregatorHostsFromCatalog, isIndependentEvidenceUrl } = require("../../lib/listing-expiry");
const { getSourceCatalog } = require("./source-settings");
const cheerio = require("cheerio");
const { cleanText, parseDeadline } = require("./jobs");

const REQUEST_TIMEOUT_MS = 20_000;
const DEFAULT_BUDGET = 20; // platform reads per run, shared by all leads
const DISCOVERY_REASON = /^secondary discovery lead|^source feed does not include/i;
const CLOSED_NOTE = "Archived automatically: the employer's own advert is closed.";

// Which platform posting a lead's link names: { adapter, url, settings } or null.
function postingTarget(link) {
  let url;
  try {
    url = new URL(String(link || ""));
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const found = workday.detectWorkday(url.toString());
  if (found) {
    const at = url.pathname.indexOf("/job/");
    const path = at >= 0 ? url.pathname.slice(at) : "";
    if (!/^\/job\/[^?#]+$/.test(path) || path.includes("..")) return null;
    const settings = workday.platformSettings({ platform: found.platform });
    return { adapter: "workday", url: `${settings.apiRoot}${path}`, settings };
  }
  const board = greenhouse.detectGreenhouse(url.toString());
  if (board) {
    const id = url.pathname.match(/\/jobs\/(\d{1,15})(?:\/|$)/)?.[1] || url.searchParams.get("gh_jid");
    if (!/^\d{1,15}$/.test(id || "")) return null;
    const settings = greenhouse.platformSettings({ platform: board.platform });
    return { adapter: "greenhouse", url: `https://boards-api.greenhouse.io/v1/boards/${settings.board}/jobs/${id}?content=true`, settings };
  }
  if (url.hostname.toLowerCase() === "jobs.smartrecruiters.com") {
    const [company, posting] = url.pathname.split("/").filter(Boolean);
    // Posting links carry the id alone or followed by a title slug.
    const id = String(posting || "").match(/^(\d{6,20})(?:-[A-Za-z0-9-]+)?$/)?.[1];
    if (!/^[A-Za-z0-9_-]{2,100}$/.test(company || "") || !id) return null;
    return { adapter: "smartrecruiters", url: `${smartrecruiters.apiRoot(company)}/${id}`, settings: { company } };
  }
  const oraclePosting = oracle.detectOraclePosting(url.toString());
  if (oraclePosting) return { adapter: "oracle", url: oracle.postingApiUrl(oraclePosting), settings: oraclePosting };
  const workablePosting = workable.detectWorkablePosting(url.toString());
  if (workablePosting) return { adapter: "workable", url: workable.postingApiUrl(workablePosting), settings: workablePosting };
  return null;
}

// An employer's own website page (Phase 3.5 slice 2): https, not a job board,
// social network, messaging app, link shortener or a recruitment platform
// Daraja has no reader for. The same evidence rule as the publish step.
let aggregatorHosts = null;
function websiteTarget(link) {
  let url;
  try {
    url = new URL(String(link || ""));
  } catch {
    return null;
  }
  aggregatorHosts ||= aggregatorHostsFromCatalog(getSourceCatalog());
  if (url.protocol !== "https:" || !isIndependentEvidenceUrl(url.toString(), aggregatorHosts)) return null;
  if (urlSafety.hostMatches(url.hostname.toLowerCase().replace(/^www\./, ""), urlSafety.RECRUITMENT_PLATFORM_HOSTS)) return null;
  return url.toString();
}

// Recruitment platforms whose adverts carry no structured data, but whose
// page says plainly when an advert was removed (Phase 3.5 slice 3). Such a
// page can only close a lead, never verify one. Only the identifying
// parameters are kept when the page is requested.
const CLOSED_ONLY_PAGES = [
  {
    // SAP SuccessFactors career pages (6 Fursa leads in 75 days, 21 Dec 2026).
    host: /^career\d{0,2}\.successfactors\.(?:eu|com)$/,
    paths: { "/career": "career_job_req_id", "/sfcareer/jobreqcareer": "jobId" },
    closed: /this job cannot be viewed at the moment[\s\S]{0,200}deleted or is no longer available/i,
  },
];

function closedOnlyTarget(link) {
  let url;
  try {
    url = new URL(String(link || ""));
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.port) return null;
  const host = url.hostname.toLowerCase();
  const entry = CLOSED_ONLY_PAGES.find((candidate) => candidate.host.test(host));
  const idParam = entry?.paths[url.pathname];
  const id = idParam && url.searchParams.get(idParam);
  const company = url.searchParams.get("company");
  if (!/^\d{1,12}$/.test(id || "") || !/^[A-Za-z0-9_-]{2,60}$/.test(company || "")) return null;
  const clean = new URL(`https://${host}${url.pathname}`);
  if (url.pathname === "/career") clean.searchParams.set("career_ns", "job_listing");
  clean.searchParams.set("company", company);
  clean.searchParams.set(idParam, id);
  return { url: clean.toString(), closed: entry.closed };
}

async function checkClosedOnly(target, { fetchFn, budget }) {
  if (budget.remaining <= 0) return { status: "unreadable", reason: "budget" };
  budget.remaining -= 1;
  try {
    const response = await urlSafety.safeFetch(target.url, {
      fetchFn,
      httpsOnly: true,
      timeoutMs: REQUEST_TIMEOUT_MS,
      headers: { Accept: "text/html,application/xhtml+xml", "User-Agent": SCRAPER_USER_AGENT },
    });
    if (!response.ok) return { status: "unreadable" };
    const html = String(await response.text()).slice(0, 1_500_000);
    // An open advert still needs a person: the page has no structured facts.
    return target.closed.test(cheerio.load(html).text()) ? { status: "closed" } : { status: "unsupported", reason: "no structured advert" };
  } catch {
    return { status: "unreadable" };
  }
}

// The advert's structured job posting (schema.org JobPosting, as JSON-LD or
// microdata), reduced to the facts used here. null when the page has none.
function structuredPosting(html) {
  const json = getJobPostingJson(html);
  if (json) {
    const org = json.hiringOrganization;
    const place = [].concat(json.jobLocation || []).map((entry) => entry?.address || {})[0] || {};
    return {
      title: cleanText(json.title),
      company: cleanText(typeof org === "string" ? org : org?.name),
      country: cleanText(typeof place.addressCountry === "string" ? place.addressCountry : place.addressCountry?.name),
      locality: cleanText(place.addressLocality),
      validThrough: cleanText(json.validThrough),
      description: htmlToText(json.description),
    };
  }
  const $ = cheerio.load(html || "");
  const scope = $('[itemtype*="schema.org/JobPosting"]').first();
  const root = scope.length ? scope : $.root();
  const prop = (name) => {
    const node = root.find(`[itemprop="${name}"]`).first();
    return cleanText(node.attr("content") || node.attr("datetime") || node.text());
  };
  const title = prop("title");
  if (!title || !(scope.length || prop("validThrough") || prop("hiringOrganization"))) return null;
  const orgNode = root.find('[itemprop="hiringOrganization"]').first();
  return {
    title,
    company: cleanText(orgNode.find('[itemprop="name"]').first().text() || orgNode.attr("content") || orgNode.text()),
    country: prop("addressCountry"),
    locality: prop("addressLocality"),
    validThrough: prop("validThrough"),
    description: htmlToText(root.find('[itemprop="description"]').first().html() || ""),
  };
}

function htmlToText(value) {
  return smartrecruiters.htmlToText(value || "");
}

// A stated closing time: with an explicit zone it is kept exactly; a bare
// date is the end of that Tanzania day (the collection step's rule).
function closingTime(value) {
  if (!value) return null;
  if (/(?:UTC|GMT|Z|[+-]\d{2}:?\d{2})\s*(?:\d{4})?$/i.test(value) || /T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:?\d{2})$/.test(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date;
  }
  return parseDeadline(value);
}

function sameEmployer(a, b) {
  const left = words(a);
  const right = words(b);
  if (!left.size || !right.size) return false;
  for (const word of left) if (right.has(word)) return true;
  return false;
}

function words(value) {
  return new Set(String(value || "").toLowerCase().replace(/\([^)]*\)/g, " ")
    .split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2 && !["and", "the", "for", "job", "vacancy", "post", "posts"].includes(word)));
}
// The same role: most of the shorter title's words appear in the other.
function sameRole(a, b) {
  const left = words(a);
  const right = words(b);
  const [small, large] = left.size <= right.size ? [left, right] : [right, left];
  if (!small.size) return false;
  let shared = 0;
  for (const word of small) if (large.has(word)) shared += 1;
  return shared / small.size >= 0.6;
}

function mapFor(target, data, lead) {
  if (target.adapter === "oracle") return oracle.mapPosting(data, target.settings, { defaultCompanyName: lead.company });
  if (target.adapter === "workable") return workable.mapPosting(data, target.settings, { defaultCompanyName: lead.company });
  if (target.adapter === "workday") return workday.mapPosting(data, { ...target.settings, defaultCompanyName: lead.company });
  if (target.adapter === "greenhouse") return greenhouse.mapPosting(data, { ...target.settings, defaultCompanyName: lead.company });
  return smartrecruiters.mapPosting(data, { country: "tz", defaultCompanyName: lead.company, sourceIdPrefix: "lead" });
}

// Whether the platform itself says the posting is no longer open.
function saysClosed(target, data) {
  if (target.adapter === "workday") {
    const info = data?.jobPostingInfo;
    return !info || info.posted === false || info.canApply === false;
  }
  if (target.adapter === "smartrecruiters") return data?.active === false;
  // Oracle answers an unposted requisition with no items.
  if (target.adapter === "oracle") return Array.isArray(data?.items) && data.items.length === 0;
  if (target.adapter === "workable") return workable.saysClosed(data);
  return false;
}

async function verifyAtWebsite(lead, page, { fetchFn, budget }) {
  if (budget.remaining <= 0) return { status: "unreadable", reason: "budget" };
  budget.remaining -= 1;
  let html;
  try {
    const response = await urlSafety.safeFetch(page, {
      fetchFn,
      httpsOnly: true,
      timeoutMs: REQUEST_TIMEOUT_MS,
      headers: { Accept: "text/html,application/xhtml+xml", "User-Agent": SCRAPER_USER_AGENT },
    });
    if (!response.ok) return { status: "unreadable" };
    const type = response.headers?.get?.("content-type") || "";
    if (type && !/text\/html|application\/xhtml\+xml/i.test(type)) return { status: "unsupported", reason: "not a web page" };
    html = String(await response.text()).slice(0, 1_500_000);
  } catch {
    return { status: "unreadable" };
  }
  if (pageIsClosed(cheerio.load(html).text())) return { status: "closed" };
  const posting = structuredPosting(html);
  // Without a structured job posting the page proves nothing on its own; a
  // person checks it (the employer's domain alone is never evidence).
  if (!posting) return { status: "unsupported", reason: "no structured advert" };
  if (!sameRole(lead.title, posting.title) || !sameEmployer(lead.company, posting.company)) return { status: "mismatch" };
  const place = `${posting.country} ${posting.locality}`;
  if (posting.country && !/\b(?:tz|tza|tanzania)\b/i.test(place)) return { status: "mismatch" };
  const deadline = closingTime(posting.validThrough);
  if (deadline && deadline.getTime() < Date.now()) return { status: "closed" };
  return {
    status: "verified",
    advert: {
      title: posting.title,
      company: posting.company,
      location: posting.locality || lead.location,
      description: posting.description.length >= 80 ? posting.description : lead.description,
      deadline,
      applicationUrl: page,
      originalEvidence: { verified: true, deadlineVerified: Boolean(deadline), originalUrl: page },
    },
  };
}

async function verifyLead(lead, { fetchFn, budget }) {
  const target = postingTarget(lead.applicationUrl);
  if (!target) {
    const closedOnly = closedOnlyTarget(lead.applicationUrl);
    if (closedOnly) return checkClosedOnly(closedOnly, { fetchFn, budget });
    const page = websiteTarget(lead.applicationUrl);
    return page ? verifyAtWebsite(lead, page, { fetchFn, budget }) : { status: "unsupported" };
  }
  if (budget.remaining <= 0) return { status: "unreadable", reason: "budget" };
  budget.remaining -= 1;
  let response;
  try {
    response = await urlSafety.safeFetch(target.url, {
      fetchFn,
      httpsOnly: true,
      maxRedirects: 0,
      timeoutMs: REQUEST_TIMEOUT_MS,
      headers: { Accept: "application/json", "User-Agent": SCRAPER_USER_AGENT },
    });
  } catch {
    return { status: "unreadable" };
  }
  if (response.status === 404 || response.status === 410) return { status: "closed" };
  if (!response.ok) return { status: "unreadable" };
  let data;
  try {
    data = await response.json();
  } catch {
    return { status: "unreadable" };
  }
  if (saysClosed(target, data)) return { status: "closed" };
  const advert = mapFor(target, data, lead);
  if (!advert || !sameRole(lead.title, advert.title)) return { status: "mismatch" };
  return { status: "verified", advert };
}

// Checks each lead in place. Returns { checked, verified, closed, mismatch,
// unsupported, unreadable, closedSourceIds }.
async function verifyLeadsAtEmployers(leads, { fetchFn, budget = { remaining: DEFAULT_BUDGET } } = {}) {
  const summary = { checked: 0, verified: 0, closed: 0, mismatch: 0, unsupported: 0, unreadable: 0, closedSourceIds: [] };
  for (const lead of leads) {
    const result = await verifyLead(lead, { fetchFn, budget });
    summary[result.status] += 1;
    if (result.status !== "unsupported") summary.checked += 1;
    if (result.status === "closed") summary.closedSourceIds.push(lead.sourceId);
    if (result.status !== "verified") continue;
    const { advert } = result;
    Object.assign(lead, {
      title: advert.title,
      company: advert.company || lead.company,
      location: advert.location || lead.location,
      description: advert.description,
      // The employer's exact closing time, parsed as the collection step does.
      deadline: advert.deadline instanceof Date ? advert.deadline : parseDeadline(advert.deadline),
      type: advert.type || lead.type,
      applicationUrl: advert.applicationUrl,
      originalEvidence: { ...advert.originalEvidence, verifiedFromLead: true },
      reviewReasons: (lead.reviewReasons || []).filter((reason) => !DISCOVERY_REASON.test(reason)),
    });
  }
  return summary;
}

module.exports = { CLOSED_NOTE, closedOnlyTarget, closingTime, postingTarget, sameRole, structuredPosting, verifyLeadsAtEmployers, websiteTarget };
