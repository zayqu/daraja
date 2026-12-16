// Work levels (Phase 3.4, D-047 inclusive opportunity platform). A derived
// label, never stored: it is worked out from what an advert already says (its
// title, stated qualification and years of experience), the same way the
// category is. It lets each run report how many vacancies it found at every
// level, so gaps in coverage are visible. No vacancy is published, held or
// hidden because of its level, and nothing is guessed: an advert that gives
// no signal is "unclassified".
//
// Levels, from the advert's own words:
// - professional: management and roles needing a degree or professional
//   qualification;
// - entry-level: internships, graduate trainees, attachments, roles asking
//   for no or little experience at certificate/diploma/degree level;
// - vocational: trades that need a vocational (VETA) certificate;
// - skilled: hands-on operational roles that need skill or experience but no
//   degree (operators, storekeepers, cashiers, supervisors, drivers);
// - casual: daily, temporary, seasonal or piece work;
// - no-formal-qualification: roles open without formal qualifications
//   (cleaners, guards, labourers, house help) or saying so explicitly.

const LEVELS = ["professional", "entry-level", "vocational", "skilled", "casual", "no-formal-qualification"];

const TITLE_RULES = [
  ["casual", /\b(casual|daily[- ]paid|day labou?rer|temporary workers?|seasonal|piece[- ]?work|kibarua|vibarua|ajira za muda|vibarua wa kila siku)\b/i],
  ["entry-level", /\b(intern(ship)?s?|graduate trainees?|management trainees?|trainee|apprentice(ship)?|attachment|volunteer|mafunzo kwa vitendo|wahitimu)\b/i],
  // Supervising a team, or operating equipment, is skilled work even when the
  // team or the machine has a no-qualification name ("Gardener Team Lead",
  // "Wheel Loader Operator").
  ["skilled", /\b(supervisors?|team lead(?:er)?s?|foreman|forem[ae]n|operators?)\b/i],
  ["no-formal-qualification", /\b(cleaners?|(?:safety|pump|fuel|parking|laundry|ward|toilet) attendants?|(?:warehouse|factory|production|plantation|construction|site) workers?|cleaning attendants?|security guards?|watchm[ae]n|askari|mlinzi|walinzi|house ?help|housemaid|nanny|gardeners?|messengers?|office attendants?|general workers?|general labou?rers?|labou?rers?|loaders?|porters?|packers?|car wash|farm (?:workers?|hands?)|kitchen (?:helpers?|porters?)|msafishaji|wasafishaji|mfanyakazi wa ndani|mtunza bustani|mbeba mizigo)\b/i],
  ["vocational", /\b(electricians?|plumbers?|mechanics?|welders?|fabricators?|carpenters?|masons?|tilers?|painters?|steel fixers?|technicians?|tailors?|seamstress|hairdressers?|barbers?|beauticians?|chefs?|cooks?|bakers?|butchers?|fitters?|auto ?electricians?|panel beaters?|fundi|mpishi|mshonaji|seremala|mwashi)\b/i],
  ["skilled", /\b(drivers?|operators?|storekeepers?|store ?keepers?|stores? (?:clerks?|assistants?)|cashiers?|tellers?|supervisors?|foreman|forem[ae]n|waiters?|waitress(?:es)?|bartenders?|baristas?|receptionists?|shop attendants?|sales (?:representatives?|agents?|persons?)|merchandisers?|clerks?|data entry|customer service|call centre|riders?|couriers?|dereva|keshia|muuzaji|mhudumu)\b/i],
  ["professional", /\b(managers?|directors?|heads? of|chief|officers?|specialists?|analysts?|engineers?|accountants?|auditors?|lawyers?|advocates?|doctors?|nurses?|pharmacists?|lecturers?|teachers?|consultants?|coordinators?|advisors?|advisers?|architects?|economists?|scientists?|developers?|associates?|executives?|controllers?|meneja|mkurugenzi|afisa|mhandisi|mhasibu|mwalimu|daktari)\b/i],
];

const NO_QUALIFICATION = /\b(no (?:formal )?(?:education|qualifications?|experience) (?:is )?(?:required|needed)|standard (?:seven|vii|7)|darasa la saba|elimu ya msingi|primary (?:school|education) (?:leaver|certificate|level))\b/i;
const VOCATIONAL_CERT = /\b(veta|trade test|nva level|vocational (?:training|certificate)|grade (?:i|ii|iii) (?:trade|certificate))\b/i;
const DEGREE = /\b(bachelor|degree|master'?s|phd|cpa|acca|professional qualification|shahada)\b/i;

function workLevel(job = {}) {
  const title = String(job.title || "");
  const description = String(job.description || "");
  const minYears = Number.isInteger(job.experienceMinYears) ? job.experienceMinYears : null;

  // The title is the strongest evidence: the first matching rule decides,
  // in the order above (a "casual cleaner" is casual work).
  const titleRule = TITLE_RULES.find(([, pattern]) => pattern.test(title));
  if (titleRule) {
    // An officer or associate post that asks for no experience is entry level.
    if (titleRule[0] === "professional" && minYears === 0 && !/\b(senior|manager|director|head|chief|lead)\b/i.test(title)) {
      return { level: "entry-level", evidence: "title+experience" };
    }
    return { level: titleRule[0], evidence: "title" };
  }
  // Otherwise only explicit statements in the advert count.
  if (NO_QUALIFICATION.test(description)) return { level: "no-formal-qualification", evidence: "description" };
  if (VOCATIONAL_CERT.test(description)) return { level: "vocational", evidence: "description" };
  if (minYears === 0) return { level: "entry-level", evidence: "experience" };
  if (DEGREE.test(description)) return { level: "professional", evidence: "description" };
  return { level: "unclassified", evidence: "none" };
}

// { total, levels: { professional: n, ... , unclassified: n } } for a run.
function summarizeWorkLevels(jobs = []) {
  const levels = Object.fromEntries([...LEVELS, "unclassified"].map((level) => [level, 0]));
  for (const job of jobs) levels[workLevel(job).level] += 1;
  return { total: jobs.length, levels };
}

module.exports = { LEVELS, workLevel, summarizeWorkLevels };
