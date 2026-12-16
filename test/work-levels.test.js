const test = require("node:test");
const assert = require("node:assert/strict");
const { workLevel, summarizeWorkLevels, LEVELS } = require("../scraper/lib/work-levels");

// Titles from production adverts (16 Dec 2026) and representative ones, for
// every work level in D-047.
const CASES = [
  // Professional
  ["Senior Accountant", "professional"],
  ["Health, Safety and Environment (HSE) Officer", "professional"],
  ["Director of Monitoring, Evaluation, Research and Learning", "professional"],
  ["Credit Analyst", "professional"],
  // Entry level
  ["Graduate Trainee - Finance", "entry-level"],
  ["Finance Intern", "entry-level"],
  ["Mafunzo kwa Vitendo - Uhasibu", "entry-level"],
  // Vocational
  ["Plumber (Senior / Experienced)", "vocational"],
  ["Motor Vehicle Mechanic", "vocational"],
  ["Pharmaceutical Technician", "vocational"],
  ["Fundi Seremala", "vocational"],
  ["Chef", "vocational"],
  // Skilled
  ["Truck Drivers", "skilled"],
  ["Wheel Loader Operator", "skilled"],
  ["Store Keeper", "skilled"],
  ["Gardener Team Lead", "skilled"],
  ["Lounge Waiter / Waitress", "skilled"],
  ["Cashier", "skilled"],
  ["Dereva", "skilled"],
  // Casual
  ["Casual Labourer - Construction Site", "casual"],
  ["Seasonal Farm Workers", "casual"],
  ["Vibarua wa Ujenzi", "casual"],
  // No formal qualification
  ["Cleaners", "no-formal-qualification"],
  ["Airport Loaders", "no-formal-qualification"],
  ["Security Guards", "no-formal-qualification"],
  ["Office Attendant", "no-formal-qualification"],
  ["Safety Attendant", "no-formal-qualification"],
  ["Warehouse Workers", "no-formal-qualification"],
  ["Mlinzi", "no-formal-qualification"],
];

test("every work level is recognised from the advert's title", () => {
  const wrong = CASES.map(([title, expected]) => [title, expected, workLevel({ title }).level]).filter(([, e, a]) => e !== a);
  assert.deepEqual(wrong, []);
  for (const level of LEVELS) assert.ok(CASES.some(([, expected]) => expected === level), `${level} is covered`);
});

test("without a telling title only explicit statements in the advert count", () => {
  assert.equal(workLevel({ title: "Kazi Dodoma", description: "Hakuna sifa maalum. Elimu ya msingi inatosha." }).level, "no-formal-qualification");
  assert.equal(workLevel({ title: "Vacancy", description: "Applicants must hold a VETA trade test certificate." }).level, "vocational");
  assert.equal(workLevel({ title: "Programme Officer", experienceMinYears: 0 }).level, "entry-level");
  assert.equal(workLevel({ title: "Senior Programme Officer", experienceMinYears: 0 }).level, "professional");
  assert.equal(workLevel({ title: "Assistant", description: "Bachelor degree in commerce." }).level, "professional");
  assert.deepEqual(workLevel({ title: "Assistant", description: "Join our team." }), { level: "unclassified", evidence: "none" });
});

test("a run's summary counts every level, including unclassified", () => {
  const summary = summarizeWorkLevels(CASES.map(([title]) => ({ title })).concat([{ title: "Assistant" }]));
  assert.equal(summary.total, CASES.length + 1);
  assert.equal(summary.levels.unclassified, 1);
  assert.equal(Object.values(summary.levels).reduce((a, b) => a + b, 0), summary.total);
});
