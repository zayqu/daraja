// Built-in seed. The live list and extra keywords come from the Category table
// (managed in /admin/categories) via configureCategories() at run start.
const CATEGORIES = [
  "Government",
  "NGO & Development",
  "Banking & Finance",
  "Technology",
  "Creative, Design & Media",
  "Health",
  "Education",
  "Engineering",
  "Sales & Marketing",
  "Accounting & Audit",
  "HR & Administration",
  "Legal",
  "Logistics & Transport",
  "Hospitality & Tourism",
  "Agriculture",
  "Mining, Energy, Oil & Gas",
  "Manufacturing",
  "Construction & Real Estate",
  "Security & Protective Services",
  "Internships & Graduate Programs",
  "General",
];

const BUILT_IN_RULES = [
  ["Internships & Graduate Programs", /\b(intern(ship)?|graduate trainee|management trainee|volunteer|mafunzo kwa vitendo)\b/i],
  ["Creative, Design & Media", /\b(graphic|designer|creative|art director|copywriter|content creator|photograph|videograph|animator|illustrator|media|journalist|editor|broadcast|ubunifu|mwandishi|mpiga picha)\w*/i],
  ["Technology", /\b(software|developer|programmer|data scientist|data analyst|cyber|information technology|information,? (?:and |& )?communications? (?:and |& )?technolog(?:y|ies)|\bit\b|ict|tehama|network|telecommunications?|fib(?:re|er) (?:optic|installation)|systems? administrator|digital|programu|mifumo ya kompyuta)\b/i],
  ["Health", /\b(doctor|nurse|medical|clinical|pharmac|health|laborator|nutrition|radiolog|dentist|midwi|daktari|tabibu|muuguzi|afya|mfamasia|maabara)\w*/i],
  ["Education", /\b(teacher|lecturer|tutor|professor|education|academic|school|university|research|mwalimu|mhadhiri|mkufunzi|elimu|mtafiti|utafiti)\b/i],
  ["Engineering", /\b(engineer|engineering|architect|surveyor|technician|mechanic|electrician|maintenance|workshop|tyre|fitter|water treatment|mhandisi|msanifu|mpima|fundi)\w*/i],
  ["Accounting & Audit", /\b(accountant|accounting|auditor|audit|bookkeep|treasurer|mhasibu|uhasibu|mkaguzi|ukaguzi|hazina)\w*/i],
  ["HR & Administration", /\b(human resources?|\bhr\b|administrat|office manager|receptionist|secretar|office attendant|messenger|rasilimali watu|utawala|katibu|mapokezi)\w*/i],
  ["Legal", /\b(legal|lawyer|attorney|advocate|compliance|counsel|sheria|mwanasheria|wakili)\b/i],
  ["Sales & Marketing", /\b(sales|marketing|business development|brand|communications?|public relations|customer service|cashiers?|shop attendants?|merchandisers?|mauzo|masoko|mawasiliano|huduma kwa wateja|keshia|muuzaji)\b/i],
  ["Logistics & Transport", /\b(logistics|transport|drivers?|fleet|warehouse|supply chain|procurement|aviation|shipping|couriers?|delivery riders?|loaders?|forklift|store ?keepers?|stores? (?:clerks?|assistants?|supervisors?|officers?)|dereva|usafiri|ugavi|ununuzi|ghala|mtunza stoo)\b/i],
  ["Hospitality & Tourism", /\b(hotel|hospitality|tourism|chef|cook|restaurant|housekeep|travel|waiter|waitress|bartender|barista|lounge|bar supervisor|bar attendant|cleaner|cleaning|hoteli|utalii|mpishi|mhudumu|msafishaji)\w*/i],
  ["Agriculture", /\b(agricultur|agronom|farmer|farm worker|farm hand|farm attendant|farm manager|livestock|veterinar|fisher|forestry|horticultur|irrigation|gardener|landscap|aquaculture|kilimo|mifugo|uvuvi|misitu|shamba)\w*/i],
  ["Mining, Energy, Oil & Gas", /\b(mining|mine|energy|petroleum|oil|gas|geolog|solar|renewable|jumbo operator|longhole|drill(?:ing|er)? operator|blaster|madini|mgodi|nishati|mafuta|jiolojia)\w*/i],
  ["Manufacturing", /\b(manufactur|production|factory|plant operator|machine operator|packaging|packer|quality control|tailor|seamstress|kiwanda|uzalishaji|udhibiti ubora|mshonaji)\w*/i],
  ["Construction & Real Estate", /\b(construction|quantity survey|site manager|property|real estate|facilities manager|estate officer|excavator|grader operator|dumper|bulldozer|dozer operator|roller operator|heavy equipment|plumber|mason|carpenter|welder|steel fixer|tiler|fundi (?:bomba|seremala|uashi|ujenzi)|mwashi|ujenzi|mali isiyohamishika)\w*/i],
  ["Security & Protective Services", /\b(security officer|security guard|watchman|loss prevention|firefighter|protective services|hse|ehs|health,? (?:and |& )?safety|occupational (?:health,? (?:and |& )?)?safety|safety (?:officer|advisor|adviser|attendant|inspector|coordinator|manager|supervisor|specialist|officers)|usalama|mlinzi|askari|zimamoto)\w*/i],
  ["Banking & Finance", /\b(bank|banking|finance|financial|credit|loan|insurance|investment|microfinance|fintech|benki|fedha|mikopo|bima|uwekezaji)\b/i],
  ["NGO & Development", /\b(ngo|non-government|humanitarian|development|united nations|\bun\b|foundation|charity|relief|programme officer|monitoring,? (?:and |& )?evaluation|m&e|meal|merl|maendeleo|kibinadamu|hisani)\b/i],
  ["Government", /\b(government|ministry|municipal|council|authority|public service|taasisi|halmashauri|wizara|serikali|manispaa)\b/i],
];

function slugOf(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Live state; starts as the built-in seed. PRIORITY_RULES are decided by
// first match before any other rule: the administrator's own keywords and
// the kind of opportunity (internship, graduate or trainee programme).
const LEVEL_CATEGORY = "Internships & Graduate Programs";
let RULES = BUILT_IN_RULES;
let PRIORITY_RULES = BUILT_IN_RULES.filter(([name]) => name === LEVEL_CATEGORY);
let FALLBACK = "General";
let ACTIVE = new Set(CATEGORIES);

// Apply the admin-managed categories: built-in keyword rules follow a renamed
// category through its stable slug, inactive categories stop matching, and
// each category's own keywords become an extra rule (checked first).
function configureCategories(rows = []) {
  const live = rows.filter((row) => row && row.name && row.active !== false);
  if (!live.length) {
    RULES = BUILT_IN_RULES;
    PRIORITY_RULES = BUILT_IN_RULES.filter(([name]) => name === LEVEL_CATEGORY);
    FALLBACK = "General";
    ACTIVE = new Set(CATEGORIES);
    return;
  }
  const bySlug = new Map(live.map((row) => [row.slug || slugOf(row.name), row.name]));
  const keywordRules = live
    .filter((row) => !row.isFallback && Array.isArray(row.keywords) && row.keywords.length)
    .map((row) => [
      row.name,
      new RegExp(
        `\\b(${row.keywords
          .map((keyword) => escapeRegExp(String(keyword).trim()))
          .filter(Boolean)
          .join("|")})\\w*`,
        "i"
      ),
    ]);
  const builtIn = BUILT_IN_RULES.map(([name, pattern]) => [bySlug.get(slugOf(name)), pattern]).filter(
    ([name]) => name
  );
  RULES = [...keywordRules, ...builtIn];
  const levelName = bySlug.get(slugOf(LEVEL_CATEGORY));
  PRIORITY_RULES = [...keywordRules, ...builtIn.filter(([name]) => name === levelName)];
  FALLBACK = (live.find((row) => row.isFallback) || {}).name || "General";
  ACTIVE = new Set(live.map((row) => row.name));
}

async function loadCategories(prisma) {
  if (!prisma?.category) return;
  try {
    configureCategories(
      await prisma.category.findMany({
        select: { name: true, slug: true, keywords: true, active: true, isFallback: true },
      })
    );
  } catch (error) {
    console.error("Categories unavailable; using the built-in list:", error.message);
  }
}

// The category whose matching term in the text is the most specific (the
// longest match) wins; ties keep the rule order. A short generic word such as
// "communication" or "research" therefore no longer outranks a fuller phrase
// such as "information communication & technology" or "monitoring,
// evaluation". Priority rules still decide first.
function mostSpecificRule(text) {
  const priority = PRIORITY_RULES.find(([, pattern]) => pattern.test(text));
  if (priority) return priority;
  let best = null;
  for (const rule of RULES) {
    const matches = text.match(new RegExp(rule[1].source, "gi")) || [];
    const length = Math.max(0, ...matches.map((match) => match.trim().length));
    if (length && (!best || length > best.length)) best = { rule, length };
  }
  return best?.rule || null;
}

function classifyJob(job = {}) {
  const title = job.title || "";
  const titleRule = mostSpecificRule(title);
  if (titleRule) {
    return {
      category: titleRule[0],
      confidence: 0.98,
      evidence: "title",
    };
  }

  const company = job.company || "";
  const companyRule = mostSpecificRule(company);
  if (companyRule) {
    return {
      category: companyRule[0],
      confidence: 0.8,
      evidence: "company",
    };
  }

  // A single passing word in a description ("financial health") is not
  // evidence of a sector; require the strongest rule to match repeatedly.
  const description = job.description || "";
  let best = null;
  for (const [category, pattern] of RULES) {
    const hits = (description.match(new RegExp(pattern.source, "gi")) || []).length;
    if (hits >= 2 && (!best || hits > best.hits)) best = { category, hits };
  }
  if (best) {
    return {
      category: best.category,
      confidence: 0.72,
      evidence: "context",
    };
  }
  return { category: FALLBACK, confidence: 0.2, evidence: "fallback" };
}

function categorizeJob(job = {}) {
  return classifyJob(job).category;
}

function acceptAssistedClassification(deterministic, suggestion = {}) {
  const category = String(suggestion.category || "").trim();
  const confidence = Number(suggestion.confidence);
  if (
    deterministic.category !== FALLBACK ||
    !ACTIVE.has(category) ||
    category === FALLBACK ||
    !Number.isFinite(confidence) ||
    confidence < 0.9
  ) {
    return deterministic;
  }
  return {
    category,
    confidence: Math.min(confidence, 0.95),
    evidence: "reviewed-assistance",
  };
}

function summarizeClassifications(jobs = []) {
  const distribution = {};
  const review = [];
  for (const job of jobs) {
    const result = classifyJob(job);
    distribution[result.category] = (distribution[result.category] || 0) + 1;
    if (result.confidence < 0.7) {
      review.push({
        sourceId: String(job.sourceId || "").slice(0, 120) || null,
        title: String(job.title || "").slice(0, 160),
        category: result.category,
        confidence: result.confidence,
      });
    }
  }
  return {
    total: jobs.length,
    distribution,
    needsReview: review.length,
    review: review.slice(0, 20),
  };
}

module.exports = {
  CATEGORIES,
  acceptAssistedClassification,
  configureCategories,
  loadCategories,
  categorizeJob,
  classifyJob,
  summarizeClassifications,
};
