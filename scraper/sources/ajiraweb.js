const { SCRAPER_USER_AGENT } = require("../lib/runtime-config");
const cheerio = require("cheerio");

const { normalizeEmployerSubject } = require("../lib/applications");
const {
  cleanText,
  deduplicateJobs,
  mapEmploymentType,
} = require("../lib/jobs");
const {
  extractSourceMedia,
  extractSourcePageMetadata,
} = require("../lib/source-page");

const AJIRAWEB_FEED_URL = "https://ajiraweb.com/feed/";
const REQUEST_TIMEOUT_MS = 60000;
const OFFICIAL_PAGE_TIMEOUT_MS = 20000;

function extractDeadline(text) {
  const value = cleanText(text);
  const patterns = [
    /(?:application\s+deadline|closing\s+date|deadline(?:\s+for\s+(?:submitting\s+)?applications)?)\s*(?:is\s*)?:?\s*(\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]+\s+\d{4})/i,
    /(?:application\s+deadline|closing\s+date|deadline(?:\s+for\s+(?:submitting\s+)?applications)?)\s*(?:is\s*)?:?\s*([A-Za-z]+\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4})/i,
    /(?:application\s+deadline|closing\s+date|deadline(?:\s+for\s+(?:submitting\s+)?applications)?)\s*(?:is\s*)?:?\s*(\d{1,2}[./-]\d{1,2}[./-]\d{4})/i,
  ];
  return patterns.map((pattern) => value.match(pattern)?.[1]).find(Boolean) || null;
}

// "AKSHAR Mining Services Limited x11Vacancies August 2026" -> "AKSHAR Mining
// Services Limited"; "NCAA Volunteer Opportunities 2026: 36 Positions" ->
// "NCAA"; "Precision Air 20 Pilot Vacancies" -> "Precision Air". Only cuts
// words away from the article title, never adds any.
function companyFromArticleTitle(title) {
  return cleanText(title)
    .replace(/\s*x?\d+\s*(?=vacanc)/i, " ")
    .replace(/\b(vacancies|vacancy|careers?|jobs?|volunteer|opportunit(?:y|ies)|internships?|recruitment|positions?)\b.*$/i, "")
    .replace(/\s+\d{1,3}\s+[A-Za-z]+(?:\s+[A-Za-z]+)?\s*$/, "")
    .replace(/[\s:,–—-]+$/, "")
    .trim();
}

function extractCompany(title, categories = []) {
  const atCompany = cleanText(title).match(/\bat\s+(.+?)(?:\s+\|\s+|\s+[–—-]\s+|\s+\d{4}$|$)/i)?.[1];
  if (atCompany) return cleanText(atCompany);

  const vacancyCompany = companyFromArticleTitle(title);
  const category = categories.find(
    (value) => !/^jobs? in tanzania$/i.test(value) && !/^latest jobs$/i.test(value)
  );
  return vacancyCompany.length >= 3 ? vacancyCompany : category || "Employer in Tanzania";
}

function extractOfficialUrl(html, articleUrl) {
  const $ = cheerio.load(html || "");
  const articleHost = new URL(articleUrl).hostname.replace(/^www\./, "");
  const blockedHosts = [
    articleHost,
    "facebook.com",
    "twitter.com",
    "x.com",
    "instagram.com",
    "linkedin.com",
    "youtube.com",
    "whatsapp.com",
  ];

  const candidates = $("a[href]")
    .map((_, link) => $(link).attr("href"))
    .get()
    .filter(Boolean);

  for (const candidate of candidates) {
    try {
      const url = new URL(candidate, articleUrl);
      const host = url.hostname.replace(/^www\./, "");
      if (
        ["http:", "https:"].includes(url.protocol) &&
        !blockedHosts.some((blocked) => host === blocked || host.endsWith(`.${blocked}`)) &&
        !/google\.com|doubleclick\.net|googlesyndication\.com/.test(host)
      ) {
        return url.toString();
      }
    } catch {
      // Ignore malformed links and keep looking.
    }
  }
  return articleUrl;
}

function getOfficialLinks(html, articleUrl) {
  const $ = cheerio.load(html || "");
  const articleHost = new URL(articleUrl).hostname.replace(/^www\./, "");
  return $("a[href]")
    .map((_, link) => $(link).attr("href"))
    .get()
    .filter(Boolean)
    .map((href) => {
      try {
        return new URL(href, articleUrl);
      } catch {
        return null;
      }
    })
    .filter(
      (url) =>
        url &&
        ["http:", "https:"].includes(url.protocol) &&
        url.hostname.replace(/^www\./, "") !== articleHost &&
        !/(facebook|twitter|instagram|linkedin|youtube|whatsapp|google|doubleclick)/i.test(
          url.hostname
        )
    )
    .map((url) => url.toString());
}

function discoverAjiraWebLinks(xml) {
  const $ = cheerio.load(xml, { xmlMode: true });
  const discoveries = [];

  $("item").each((_, item) => {
    const node = $(item);
    const categories = node.find("category").map((__, category) => cleanText($(category).text())).get();
    if (!categories.some((category) => /^jobs? in tanzania$/i.test(category))) return;

    const title = cleanText(node.find("title").first().text());
    const articleUrl = cleanText(node.find("link").first().text());
    const content = node.find("content\\:encoded").first().text() || node.find("description").first().text();
    if (!title || !articleUrl) return;

    for (const sourceUrl of getOfficialLinks(content, articleUrl)) {
      discoveries.push({
        articleTitle: title,
        articleUrl,
        sourceUrl,
      });
    }
  });

  return discoveries;
}

function htmlToText(value) {
  const $ = cheerio.load(value || "");
  $("script, style").remove();
  return cleanText($.text());
}

function getLabeledValue($, label) {
  const pattern = new RegExp(`^${label}\\s*:`, "i");
  for (const element of $("p, li").toArray()) {
    const text = cleanText($(element).text());
    if (pattern.test(text)) return text.replace(pattern, "").trim();
  }
  return "";
}

function isGroupedVacancyTitle(value) {
  const title = cleanText(value).replace(/^\d+\s*[.)-]\s*/, "");
  return (
    !title ||
    /(?:positions?|opportunities|vacancies|jobs?)(?:\s*[–—-]\s*\d+\s*posts?)?$/i.test(title) ||
    /^department\b/i.test(title) ||
    /^available\s+(?:positions?|opportunities|vacancies|jobs?)\b/i.test(title)
  );
}

function looksLikeRoleTitle(value) {
  const title = cleanText(value);
  return (
    title.length >= 3 &&
    title.length <= 160 &&
    !isGroupedVacancyTitle(title) &&
    /\b(?:lecturer|professor|auditor|bursar|officer|counsel|manager|director|assistant|engineer|accountant|driver|specialist|coordinator|executive|analyst|developer|designer|nurse|doctor|teacher|surveyor|technician|secretary|cashier|supervisor|consultant|advis(?:e|o)r|architect|pharmacist|scientist)\b/i.test(title)
  );
}

// Labels used in "label | value" job summary tables. These rows describe one
// vacancy and must never be published as vacancy titles themselves.
const SUMMARY_FIELDS = [
  ["title", /^(?:position|job\s*title|job\s*position|post|role|vacancy|title)$/i],
  ["company", /^(?:employer|company|organi[sz]ation|institution|hiring\s+organi[sz]ation)$/i],
  ["deadline", /^(?:(?:application\s+)?deadline|closing\s+date|last\s+date)$/i],
  ["location", /^(?:location|job\s+location|duty\s+station|work\s+station|region)$/i],
  ["other", /^(?:posts?|total|no\.?\s+of\s+posts?|number\s+of\s+posts?|application\s+(?:email|method|process|instructions?)|salary|qualifications?|minimum\s+qualifications?|education|experience|reports?\s+to|employment\s+type|job\s+type|contract|category|email|how\s+to\s+apply|industry|ref(?:erence)?(?:\s+no\.?)?)$/i],
];

function summaryFieldFor(label) {
  const value = cleanText(label).replace(/\s*:\s*$/, "");
  return SUMMARY_FIELDS.find(([, pattern]) => pattern.test(value))?.[0] || null;
}

function readSummaryTable($, table) {
  const rows = $(table)
    .find("tr")
    .map((_, row) =>
      [$(row).find("th, td").map((__, cell) => cleanText($(cell).text())).get()]
    )
    .get()
    .filter((cells) => cells.length === 2);
  const labelled = rows.filter(([label]) => summaryFieldFor(label));
  // Mixed tables can contain real job rows alongside metadata labels.
  // Treat a table as a summary only when every non-empty row is a field.
  if (!labelled.length || labelled.length !== rows.length) return null;
  const fields = {};
  for (const [label, value] of labelled) {
    const field = summaryFieldFor(label);
    if (field !== "other" && value && !fields[field]) fields[field] = value;
  }
  return fields;
}

function extractEmailApplicationJobs(articleTitle, articleUrl, html) {
  const $ = cheerio.load(html || "");
  const emailHref = $('a[href^="mailto:"]').first().attr("href") || "";
  let employerSubject = "";
  try {
    employerSubject = new URL(emailHref).searchParams.get("subject") || "";
  } catch {
    // A plain email link is still valid.
  }
  employerSubject =
    employerSubject ||
    getLabeledValue($, "Email Subject") ||
    getLabeledValue($, "Subject Line") ||
    getLabeledValue($, "Subject");

  const email = emailHref.replace(/^mailto:/i, "").split("?")[0].trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return [];

  const summaryTables = new Set();
  const summary = {};
  for (const table of $("table").toArray()) {
    const fields = readSummaryTable($, table);
    if (!fields) continue;
    summaryTables.add(table);
    for (const [key, value] of Object.entries(fields)) summary[key] = summary[key] || value;
  }

  const company =
    getLabeledValue($, "Organization") ||
    summary.company ||
    extractCompany(articleTitle);
  const location = getLabeledValue($, "Location") || summary.location || "Tanzania";
  const deadline =
    getLabeledValue($, "Application Deadline") ||
    extractDeadline(summary.deadline ? `Deadline: ${summary.deadline}` : "") ||
    extractDeadline(htmlToText(html));
  const jobs = [];
  const seenTitles = new Set();
  const media = extractSourceMedia(html, articleUrl);
  function emailApplicationUrlFor(title) {
    const subject = normalizeEmployerSubject(employerSubject, title);
    return `mailto:${email}?subject=${encodeURIComponent(subject)}`;
  }
  function addJob(title, description) {
    const cleanTitle = cleanText(title);
    const key = cleanTitle.toLowerCase();
    if (!cleanTitle || summaryFieldFor(cleanTitle) || isGroupedVacancyTitle(cleanTitle) || seenTitles.has(key)) return;
    seenTitles.add(key);
    jobs.push({
      sourceId: `email-${email.toLowerCase()}-${cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      title: cleanTitle,
      company,
      location,
      description: cleanText(description) || `Apply for the ${cleanTitle} position at ${company}.`,
      deadline,
      sourceUrl: articleUrl,
      applicationUrl: emailApplicationUrlFor(cleanTitle),
      companyLogo: media.companyLogo,
      representativeImage: media.representativeImage,
    });
  }

  // Multi-position articles often use a table under a group heading. Each row is
  // a real vacancy and must become its own Daraja job instead of publishing the
  // group heading as one misleading position.
  for (const row of $("table tr").toArray()) {
    if (summaryTables.has($(row).closest("table")[0])) continue;
    const cells = $(row)
      .find("td")
      .map((_, cell) => cleanText($(cell).text()))
      .get();
    if (cells.length < 2) continue;
    const [title, posts, qualification] = cells;
    const details = [
      posts ? `Posts: ${posts}` : "",
      qualification ? `Minimum qualification: ${qualification}` : "",
    ].filter(Boolean);
    addJob(title, details.join("\n"));
  }

  // Some articles list individual vacancies as bold role names under department
  // headings rather than using one heading per vacancy.
  for (const strong of $("strong").toArray()) {
    if ($(strong).closest("table").length) continue;
    const title = cleanText($(strong).text());
    if (!looksLikeRoleTitle(title)) continue;

    const details = [];
    let current = $(strong).parent().next();
    while (current.length && details.length < 3) {
      const tag = String(current[0]?.tagName || "").toLowerCase();
      if (/^h[1-6]$/.test(tag)) break;
      const nextStrong = current.find("strong").first();
      if (nextStrong.length && looksLikeRoleTitle(cleanText(nextStrong.text()))) break;
      const text = cleanText(current.text());
      if (text && !/^(?:application requirements?|how to apply|salary|deadline)\b/i.test(text)) {
        details.push(text);
      }
      current = current.next();
    }
    addJob(title, details.join("\n"));
  }

  for (const heading of $("h3, h4").toArray()) {
    const headingText = cleanText($(heading).text());
    if (!/^\d+\s*[.)-]\s*/.test(headingText)) continue;
    const title = headingText.replace(/^\d+\s*[.)-]\s*/, "").trim();
    if (isGroupedVacancyTitle(title)) continue;
    const details = [];
    let current = $(heading).next();
    while (current.length && !/^h[1-4]$/i.test(current[0].tagName)) {
      const text = cleanText(current.text());
      if (text) details.push(text);
      current = current.next();
    }
    addJob(title, details.join("\n\n"));
  }

  if (!jobs.length && summary.title) addJob(summary.title, "");

  if (jobs.length) return jobs;

  const availableLabel = $("strong")
    .filter((_, element) => /^Available Positions\s*:?$/i.test(cleanText($(element).text())))
    .first();
  const list = availableLabel.parent().next("ul, ol");
  return list
    .find("li")
    .map((_, item) => {
      const title = cleanText($(item).text());
      return {
        sourceId: `email-${email.toLowerCase()}-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        title,
        company,
        location,
        description: `Apply for the ${title} position at ${company}.`,
        deadline,
        sourceUrl: articleUrl,
        applicationUrl: emailApplicationUrlFor(title),
        companyLogo: media.companyLogo,
        representativeImage: media.representativeImage,
      };
    })
    .get()
    .filter((job) => job.title);
}

function parseEmailJobsFromFeed(xml) {
  const $ = cheerio.load(xml, { xmlMode: true });
  const jobs = [];
  $("item").each((_, item) => {
    const node = $(item);
    const categories = node
      .find("category")
      .map((__, category) => cleanText($(category).text()))
      .get();
    if (!categories.some((category) => /^jobs? in tanzania$/i.test(category))) return;
    const articleTitle = cleanText(node.find("title").first().text());
    const articleUrl = cleanText(node.find("link").first().text());
    const content =
      node.find("content\\:encoded").first().text() ||
      node.find("description").first().text();
    jobs.push(...extractEmailApplicationJobs(articleTitle, articleUrl, content));
  });
  return jobs;
}


function getJobPostingJson(html) {
  const $ = cheerio.load(html || "");
  for (const script of $('script[type="application/ld+json"]').toArray()) {
    try {
      const value = JSON.parse($(script).text());
      const candidates = Array.isArray(value) ? value : value["@graph"] || [value];
      const posting = candidates.find((item) => item?.["@type"] === "JobPosting");
      if (posting) return posting;
    } catch {
      // Ignore malformed structured data.
    }
  }
  return null;
}

async function fetchStandardBankJob(sourceUrl, fetchFn) {
  const url = new URL(sourceUrl);
  const jobId = url.searchParams.get("jobID");
  if (!jobId || !/^\d+$/.test(jobId)) return null;

  const apiUrl = `https://api.smartrecruiters.com/v1/companies/StandardBankGroup/postings/${jobId}`;
  const response = await fetchFn(apiUrl, {
    headers: { Accept: "application/json", "User-Agent": "DarajaJobsBot/1.0" },
    signal: AbortSignal.timeout(OFFICIAL_PAGE_TIMEOUT_MS),
  });
  if (!response.ok) return null;

  const posting = await response.json();
  if (!posting.active || posting.location?.country?.toLowerCase() !== "tz") return null;

  const sections = posting.jobAd?.sections || {};
  const description = [
    sections.jobDescription?.text,
    sections.qualifications?.text,
    sections.additionalInformation?.text,
  ]
    .map(htmlToText)
    .filter(Boolean)
    .join("\n\n");

  const sourceJobUrl = posting.postingUrl || url.toString();
  const media = extractSourceMedia(
    sections.companyDescription?.text || "",
    sourceJobUrl
  );

  return {
    sourceId: `standardbank-${posting.id}`,
    title: posting.name,
    company: "Stanbic Bank Tanzania",
    location: posting.location?.fullLocation || "Tanzania",
    description,
    type: mapEmploymentType(posting.typeOfEmployment?.label),
    sourceUrl: sourceJobUrl,
    applicationUrl: posting.applyUrl || null,
    deadline: posting.validThrough || null,
    originalEvidence: { verified: true, deadlineVerified: Boolean(posting.validThrough), originalUrl: sourceJobUrl },
    companyLogo:
      cleanText(posting.company?.logoUrl) ||
      cleanText(posting.company?.logo) ||
      media.companyLogo ||
      null,
    representativeImage: media.representativeImage,
  };
}

async function fetchStructuredJob(sourceUrl, fetchFn) {
  const response = await fetchFn(sourceUrl, {
    headers: {
      Accept: "text/html,application/xhtml+xml",
      "User-Agent": SCRAPER_USER_AGENT,
    },
    signal: AbortSignal.timeout(OFFICIAL_PAGE_TIMEOUT_MS),
  });
  if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) {
    return null;
  }

  const html = await response.text();
  const posting = getJobPostingJson(html);
  if (!posting?.title || !posting?.description) return null;
  const sourceMetadata = extractSourcePageMetadata(html, sourceUrl);

  const country =
    posting.jobLocation?.address?.addressCountry ||
    posting.applicantLocationRequirements?.name ||
    "";
  if (country && !/tanzania|\btz\b/i.test(String(country))) return null;

  const location = [
    posting.jobLocation?.address?.addressLocality,
    posting.jobLocation?.address?.addressRegion,
    country,
  ]
    .filter(Boolean)
    .join(", ");

  return {
    sourceId: cleanText(posting.identifier?.value) || sourceUrl,
    title: cleanText(posting.title),
    company: cleanText(posting.hiringOrganization?.name) || "Employer in Tanzania",
    location: location || "Tanzania",
    description: htmlToText(posting.description),
    deadline: posting.validThrough || null,
    originalEvidence: { verified: true, deadlineVerified: Boolean(posting.validThrough), originalUrl: sourceUrl },
    type: mapEmploymentType(posting.employmentType),
    sourceUrl,
    applicationUrl: sourceMetadata.applicationUrl,
    companyLogo: sourceMetadata.companyLogo,
    representativeImage: sourceMetadata.representativeImage,
  };
}

async function fetchOfficialJob(discovery, fetchFn = fetch) {
  const host = new URL(discovery.sourceUrl).hostname.replace(/^www\./, "");
  if (host === "standardbank.com") {
    return fetchStandardBankJob(discovery.sourceUrl, fetchFn);
  }
  return fetchStructuredJob(discovery.sourceUrl, fetchFn);
}

async function parseAjiraWebFeed(xml, { fetchFn = fetch } = {}) {
  const discoveries = discoverAjiraWebLinks(xml);
  const results = await Promise.allSettled(
    discoveries.map((discovery) => fetchOfficialJob(discovery, fetchFn))
  );
  let unresolved = 0;
  const rawJobs = results
    .map((result, index) => {
      if (result.status === "fulfilled") return result.value;
      unresolved += 1;
      console.warn(
        `Could not resolve official vacancy ${discoveries[index].sourceUrl}: ${result.reason.message}`
      );
      return null;
    })
    .filter(Boolean);
  rawJobs.push(...parseEmailJobsFromFeed(xml));

  const jobs = deduplicateJobs(rawJobs, {
    source: "ajiraweb",
    baseUrl: AJIRAWEB_FEED_URL,
    location: "Tanzania",
  });
  Object.defineProperty(jobs, "health", {
    enumerable: false,
    value: {
      discovered: discoveries.length,
      unresolved,
    },
  });
  return jobs;
}

async function collectAjiraWebJobs({
  fetchFn = fetch,
  signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS),
} = {}) {
  const response = await fetchFn(AJIRAWEB_FEED_URL, {
    headers: {
      Accept: "application/rss+xml, application/xml;q=0.9, text/xml;q=0.8",
      "User-Agent": SCRAPER_USER_AGENT,
    },
    signal,
  });
  if (!response.ok) throw new Error(`AjiraWeb feed returned HTTP ${response.status}.`);

  const jobs = await parseAjiraWebFeed(await response.text(), { fetchFn });
  console.log(`AjiraWeb discovery: ${jobs.length} verified official vacancies`);
  if (!jobs.length) {
    jobs.health.preserveExisting = true;
  }
  return jobs;
}

module.exports = {
  AJIRAWEB_FEED_URL,
  collectAjiraWebJobs,
  companyFromArticleTitle,
  extractCompany,
  extractDeadline,
  extractOfficialUrl,
  extractEmailApplicationJobs,
  discoverAjiraWebLinks,
  fetchOfficialJob,
  fetchStandardBankJob,
  getJobPostingJson,
  parseEmailJobsFromFeed,
  parseAjiraWebFeed,
};
