const catalog = require("../config/source-catalog.json");
const bankCatalog = require("../config/bank-source-catalog.json");

// Single owner of the ingestion publication decision described in
// docs/JOB-SOURCE-POLICY.md: which scraped vacancies publish automatically,
// which wait for an administrator, and which are blocked outright.

let SOURCE_CONFIG = new Map(
  [...catalog.sources, ...bankCatalog.sources].map((source) => [source.id, source])
);

// Admin-managed rules (Site settings): phrases that block a vacancy outright
// and phrases that hold it for review. They add to the built-in rules below,
// which cannot be switched off.
let EXTRA_BLOCK = [];
let EXTRA_HOLD = [];

function cleanPhrases(list) {
  return (Array.isArray(list) ? list : [])
    .map((phrase) => String(phrase || "").trim().toLowerCase())
    .filter((phrase) => phrase.length >= 3)
    .slice(0, 200);
}

// Called at the start of a scraper run with the merged source catalogue
// (files + /admin/sources) and the review rules from /admin/settings.
function configurePolicy({ sources, blockPhrases, holdPhrases } = {}) {
  if (Array.isArray(sources) && sources.length) {
    SOURCE_CONFIG = new Map(sources.map((source) => [source.id, source]));
  }
  EXTRA_BLOCK = cleanPhrases(blockPhrases);
  EXTRA_HOLD = cleanPhrases(holdPhrases);
}

function matchedPhrase(text, phrases) {
  const lower = text.toLowerCase();
  return phrases.find((phrase) => lower.includes(phrase)) || null;
}

// Lower number = more authoritative (policy "Source precedence").
const PRECEDENCE = {
  daraja: 1,
  government: 2,
  official: 4,
  agency: 5,
  board: 6,
  unknown: 7,
};

function sourcePolicy(sourceId) {
  const config = SOURCE_CONFIG.get(sourceId);
  const explicit = Number(config?.publishPolicy?.precedence);
  let precedence = PRECEDENCE.unknown;
  if (sourceId === "daraja") precedence = PRECEDENCE.daraja;
  else if (Number.isInteger(explicit) && explicit > 0) precedence = explicit;
  else if (config?.adapter === "verified-agency") precedence = PRECEDENCE.agency;
  else if (config?.category === "general_tanzania_job_websites") precedence = PRECEDENCE.board;
  else if (config) precedence = PRECEDENCE.official;

  return {
    autoPublish: config?.publishPolicy?.autoPublish === true,
    precedence,
  };
}

// Per-source collection settings from the catalogue and /admin/sources
// overrides (HC-06): no source IDs in shared code.
//   authoritativeSnapshot    a run lists every open vacancy, so records
//                            missing from it are archived
//   sourceIdAliases          other source IDs whose records are the same
//                            vacancies (legacy IDs, earlier copies)
//   applicationResolverHosts hosts the apply route may read to find the
//                            employer's application page
//   searchEmployerWebsite    false: do not look up employer websites
//   deniedStatuses           HTTP statuses that mean "this source refused the
//                            runner this time": keep its vacancies, warn, retry
function sourceCollection(sourceId) {
  const collection = SOURCE_CONFIG.get(sourceId)?.collection || {};
  const list = (value) => (Array.isArray(value) ? value.map((item) => String(item)).filter(Boolean) : []);
  return {
    authoritativeSnapshot: collection.authoritativeSnapshot === true,
    sourceIdAliases: list(collection.sourceIdAliases),
    applicationResolverHosts: list(collection.applicationResolverHosts).map((host) => host.toLowerCase()),
    searchEmployerWebsite: collection.searchEmployerWebsite !== false,
    deniedStatuses: (Array.isArray(collection.deniedStatuses) ? collection.deniedStatuses : [])
      .map(Number)
      .filter((status) => Number.isInteger(status) && status >= 400 && status <= 599),
  };
}

const NEGATION =
  /\b(?:no|not|never|free\s+of|without|zero|hakuna|bila|hatutozi|haitozi|hatulipishi|haitakiwi)\b[^.!?\n]{0,40}$/i;

const AMOUNT = String.raw`(?:tsh|tzs|shs?\b|shilingi|shillings|\d{1,3}(?:,\d{3})+|\d{4,})`;
const WALLET = String.raw`(?:m-?pesa|tigo\s*pesa|mixx\s*by\s*yas|airtel\s*money|halo\s*pesa)`;
const FEE_TERM = String.raw`\b(?:application|registration|processing|medical|training|interview|placement|uniform|form|booking|screening|verification)\s+(?:fee|fees|charge|charges)\b`;
const PAYER_CUE = String.raw`\b(?:pay|paid|pays|send|deposit|transfer|candidates?|applicants?|required\s+to|must)\b`;

// Each pattern describes a candidate being asked to pay. A fee term alone is
// not enough (bank roles mention "processing fees" as duties), so English fee
// terms need a payer cue or an amount next to them.
const FEE_PATTERNS = [
  new RegExp(`${PAYER_CUE}[^.!?\n]{0,40}${FEE_TERM}`, "i"),
  new RegExp(`${FEE_TERM}[^.!?\n]{0,20}${AMOUNT}`, "i"),
  new RegExp(String.raw`\b(?:pay|send|deposit|transfer)\s+(?:a\s+|the\s+)?`+AMOUNT, "i"),
  new RegExp(`${WALLET}[^.!?\n]{0,40}\b(?:pay|send|lipa|tuma)\b`, "i"),
  new RegExp(String.raw`\b(?:pay|send|lipa|tuma)\b[^.!?\n]{0,40}`+WALLET, "i"),
  /\b(?:ada|gharama|malipo)\s+ya\s+(?:maombi|usajili|fomu|mafunzo|matibabu|usaili|kuomba)\b/i,
  new RegExp(String.raw`\b(?:lipa|tuma|utalipa|watalipa|kulipa)\s+(?:(?:pesa|kiasi|cha)\s+){0,3}`+AMOUNT, "i"),
];

function feeSignal(text) {
  for (const pattern of FEE_PATTERNS) {
    const global = new RegExp(pattern.source, "gi");
    for (const match of text.matchAll(global)) {
      const before = text.slice(Math.max(0, match.index - 60), match.index);
      if (!NEGATION.test(before) && !NEGATION.test(match[0])) {
        return match[0].trim();
      }
    }
  }
  return null;
}

const { MESSAGING_HOSTS, hostMatches } = require("../../lib/url-safety.cjs");

function messagingOnlyApplication(job) {
  if (!job.applicationUrl) return false;
  try {
    return hostMatches(new URL(job.applicationUrl).hostname, MESSAGING_HOSTS);
  } catch {
    return false;
  }
}

// A title that is only a field label ("Employer", "Position", "Deadline") means
// the source page was mis-read; never publish it as a vacancy.
const FIELD_LABEL_TITLE =
  /^(?:employer|company|organi[sz]ation|position|job\s*(?:title|position|location|type)|title|posts?|total|deadline|application\s*(?:deadline|email|method|process|instructions?)|closing\s+date|location|duty\s+station|work\s+station|salary|qualifications?|email|employment\s+type|industry|category|experience|education|reference(?:\s+no\.?)?|how\s+to\s+apply)\s*:?$/i;

function isFieldLabelTitle(title) {
  return FIELD_LABEL_TITLE.test(String(title || "").trim());
}

// Returns { status, note } where status is a JobModerationStatus value.
function decidePublication(job, sourceId) {
  const text = [job.title, job.description].filter(Boolean).join("\n");
  const fee = feeSignal(text);
  if (fee) {
    return {
      status: "REJECTED",
      note: `Automatically blocked: vacancy asks candidates to pay ("${fee.slice(0, 80)}").`,
    };
  }

  const blocked = matchedPhrase(text, EXTRA_BLOCK);
  if (blocked) {
    return { status: "REJECTED", note: `Automatically blocked by an admin rule ("${blocked}").` };
  }

  const reasons = [];
  const held = matchedPhrase(text, EXTRA_HOLD);
  if (held) reasons.push(`it mentions "${held}" (admin review rule)`);
  if (!sourcePolicy(sourceId).autoPublish) {
    reasons.push("source has not been approved for automatic publication");
  }
  if (isFieldLabelTitle(job.title)) {
    return { status: "REJECTED", note: `Automatically blocked: title "${job.title}" is a field label, not a job position.` };
  }
  if (messagingOnlyApplication(job)) {
    reasons.push("applications go only through a messaging app");
  }
  reasons.push(...(job.reviewReasons || []));

  return reasons.length
    ? { status: "PENDING_REVIEW", note: `Needs review: ${reasons.join("; ")}.` }
    : { status: "PUBLISHED", note: null };
}

module.exports = {
  configurePolicy,
  decidePublication,
  feeSignal,
  isFieldLabelTitle,
  sourceCollection,
  sourcePolicy,
};
