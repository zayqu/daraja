// Phase 3.5, slice 1: check a discovery lead (Fursa and similar boards) at the
// employer's own advert, automatically, before asking a person.
//
// A lead's application link is only used as an identifier. When it names a
// posting on a recruitment platform Daraja already reads (Workday, Greenhouse,
// SmartRecruiters), the posting is read from that platform's own public API,
// through the shared URL-safety guard, with the platform reader's own mapping
// (the same checks as a catalogue platform source: open, in Tanzania, on the
// employer's site). Nothing else a board supplies is followed.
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
const { parseDeadline } = require("./jobs");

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
    const [company, id] = url.pathname.split("/").filter(Boolean);
    if (!/^[A-Za-z0-9_-]{2,100}$/.test(company || "") || !/^\d{6,20}$/.test(id || "")) return null;
    return { adapter: "smartrecruiters", url: `${smartrecruiters.apiRoot(company)}/${id}`, settings: { company } };
  }
  return null;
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
  return false;
}

async function verifyLead(lead, { fetchFn, budget }) {
  const target = postingTarget(lead.applicationUrl);
  if (!target) return { status: "unsupported" };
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
      deadline: parseDeadline(advert.deadline),
      type: advert.type || lead.type,
      applicationUrl: advert.applicationUrl,
      originalEvidence: { ...advert.originalEvidence, verifiedFromLead: true },
      reviewReasons: (lead.reviewReasons || []).filter((reason) => !DISCOVERY_REASON.test(reason)),
    });
  }
  return summary;
}

module.exports = { CLOSED_NOTE, postingTarget, sameRole, verifyLeadsAtEmployers };
