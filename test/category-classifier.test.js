const test = require("node:test");
const assert = require("node:assert/strict");
const { classifyJob, configureCategories } = require("../scraper/lib/categories");

// Representative vacancies across professional, vocational, skilled, casual
// and entry-level work (D-047 inclusive coverage). Titles only, so the title
// rule decides; companies are neutral.
const CASES = [
  // The two misclassified World Vision titles (16 Dec 2026)
  ["Information Communication & Technology Officer (Re-advertised)", "Technology"],
  ["Director of Monitoring, Evaluation, Research and Learning", "NGO & Development"],
  // Professional
  ["Software Developer", "Technology"],
  ["ICT Officer", "Technology"],
  ["Accountant", "Accounting & Audit"],
  ["Credit Analyst", "Banking & Finance"],
  ["Business Development Manager", "Sales & Marketing"],
  ["Monitoring and Evaluation Officer", "NGO & Development"],
  ["Registered Nurse", "Health"],
  ["Secondary School Teacher", "Education"],
  ["Advocate", "Legal"],
  ["Human Resource Senior Coordinator", "HR & Administration"],
  // Vocational and skilled trades
  ["Electrician", "Engineering"],
  ["Motor Vehicle Mechanic", "Engineering"],
  ["Plumber", "Construction & Real Estate"],
  ["Mason", "Construction & Real Estate"],
  ["Carpenter", "Construction & Real Estate"],
  ["Welder", "Construction & Real Estate"],
  ["Fundi Seremala", "Construction & Real Estate"],
  ["Tailor", "Manufacturing"],
  ["Machine Operator", "Manufacturing"],
  ["Chef", "Hospitality & Tourism"],
  // Casual and no-formal-qualification work
  ["Driver", "Logistics & Transport"],
  ["Dereva", "Logistics & Transport"],
  ["Security Guard", "Security & Protective Services"],
  ["Mlinzi", "Security & Protective Services"],
  ["Cleaner", "Hospitality & Tourism"],
  ["Waiter / Waitress", "Hospitality & Tourism"],
  ["Farm Worker", "Agriculture"],
  ["Casual Labourer - Construction Site", "Construction & Real Estate"],
  ["Cashier", "Sales & Marketing"],
  ["Courier", "Logistics & Transport"],
  // Entry level: the kind of opportunity stays decisive
  ["Graduate Trainee - Finance", "Internships & Graduate Programs"],
  ["Finance Intern", "Internships & Graduate Programs"],
  ["Management Trainee (Banking)", "Internships & Graduate Programs"],
];

test("representative professional, vocational, skilled, casual and entry-level titles", () => {
  configureCategories([]);
  const wrong = CASES
    .map(([title, expected]) => [title, expected, classifyJob({ title, company: "Example Employer" }).category])
    .filter(([, expected, actual]) => expected !== actual);
  assert.deepEqual(wrong, []);
});

test("a short generic word no longer outranks a more specific phrase in the title", () => {
  configureCategories([]);
  // "communication" (Sales) vs the spelled-out ICT phrase; "research" (Education) vs M&E.
  assert.equal(classifyJob({ title: "Information Communication & Technology Officer" }).evidence, "title");
  assert.equal(classifyJob({ title: "Research Assistant" }).category, "Education", "plain research roles keep Education");
  assert.equal(classifyJob({ title: "Communications Officer" }).category, "Sales & Marketing", "plain communications roles keep Sales & Marketing");
});

test("admin keywords still take priority, and unmatched titles fall back as before", () => {
  configureCategories([
    { name: "Technology", slug: "technology", keywords: [], active: true },
    { name: "Hospitality & Tourism", slug: "hospitality-and-tourism", keywords: ["barista"], active: true },
    { name: "General", slug: "general", keywords: [], active: true, isFallback: true },
  ]);
  assert.equal(classifyJob({ title: "Barista and ICT Support" }).category, "Hospitality & Tourism");
  assert.equal(classifyJob({ title: "Project Officer", company: "Example Employer" }).category, "General");
  configureCategories([]);
});
