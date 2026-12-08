const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("candidate career tools are disabled unless explicitly enabled", () => {
  assert.match(read("lib/features.js"), /CANDIDATE_CAREER_ENABLED === "true"/);
  assert.match(read("lib/candidate-access.js"), /candidateCareerEnabled/);
  assert.match(read("app/api/candidate/profile/route.js"), /status: 404/);
});

test("candidate identity always comes from the authenticated session", () => {
  const access = read("lib/candidate-access.js");
  assert.match(access, /const session = await auth\(\)/);
  assert.match(access, /where: \{ id: session\.user\.id, suspendedAt: null \}/);
  assert.doesNotMatch(read("app/api/candidate/profile/route.js"), /body\.userId/);
});

test("candidate profile does not accept or expose legacy CV storage URLs", () => {
  const route = read("app/api/candidate/profile/route.js");
  const documentsStart = route.indexOf("documents: {");
  const documentsEnd = route.indexOf("      },\n    },\n  });", documentsStart);
  const documentsSelection = route.slice(documentsStart, documentsEnd);

  assert.match(route, /Object\.prototype\.hasOwnProperty\.call\(body, "cvUrl"\)/);
  assert.match(route, /CV links are no longer accepted/);
  assert.match(route, /Candidate documents must use Daraja private storage/);
  assert.match(route, /Portfolio links must use HTTPS/);
  assert.match(route, /"Cache-Control": "private, no-store, max-age=0"/);
  assert.ok(documentsStart >= 0 && documentsEnd > documentsStart);
  assert.doesNotMatch(documentsSelection, /\burl:\s*true/);
  assert.doesNotMatch(route, /\bcvUrl:\s*true/);
  assert.doesNotMatch(route, /\bcvUrl,\s*$/m);
});

test("candidate document upload is private, bounded and scanner-gated", () => {
  const route = read("app/api/candidate/documents/route.js");
  const storage = read("lib/candidate-document-storage.js");

  assert.match(route, /candidateDocumentUploadsEnabled\(\)/);
  assert.match(route, /protectMutation\(request/);
  assert.match(route, /multipart\/form-data/);
  assert.match(route, /MAX_CANDIDATE_UPLOAD_REQUEST_BYTES/);
  assert.match(route, /validateCandidatePdf/);
  assert.match(route, /storeCandidatePdf/);
  assert.match(route, /url: locator/);
  assert.doesNotMatch(route, /public\//);

  assert.match(storage, /MAX_CANDIDATE_DOCUMENT_BYTES = 4 \* 1024 \* 1024/);
  assert.match(storage, /Buffer\.from\("%PDF-"/);
  assert.match(storage, /CANDIDATE_DOCUMENT_MALWARE_SCANNER !== "clamav"/);
  assert.match(storage, /execFileAsync\(executable/);
  assert.match(storage, /mode: 0o600/);
  assert.match(storage, /private-document:/);
  assert.match(storage, /\.daraja", "private-documents"/);
});

test("candidate document download and delete remain owner-scoped", () => {
  const route = read("app/api/candidate/documents/[id]/route.js");

  assert.match(route, /jobSeekerId: user\.jobSeeker\.id/);
  assert.match(route, /isPrivateCandidateDocumentLocator\(document\.url\)/);
  assert.match(route, /readCandidateDocument\(document\.url\)/);
  assert.match(route, /Content-Disposition/);
  assert.match(route, /"Cache-Control": "private, no-store, max-age=0"/);
  assert.match(route, /protectMutation\(request/);
  assert.match(route, /stageCandidateDocumentDeletion\(document\.url\)/);
  assert.match(route, /restoreStagedCandidateDocument\(stage\)/);
  assert.match(route, /finalizeStagedCandidateDocumentDeletion\(stage\)/);
  assert.match(route, /candidateDocument\.deleteMany/);
  assert.doesNotMatch(route, /redirect\(document\.url/);
});

test("saved jobs are scoped to the signed-in candidate", () => {
  const route = read("app/api/candidate/saved-jobs/route.js");
  const button = read("components/SaveJobButton.js");
  const jobPage = read("app/jobs/[id]/JobDetailPageClient.js");
  assert.match(route, /where: \{ userId: user\.id \}/);
  assert.match(route, /userId_jobId/);
  assert.match(route, /active: true/);
  // Job pages offer Save only to accounts whose menu has "Saved jobs".
  assert.match(route, /\.main\.some\(\(item\) => item\.href === "\/account\/jobs"\)/);
  assert.match(button, /if \(payload\.canSave === false\) return setState\("hidden"\)/);
  assert.match(button, /if \(response\.status === 404\) return setState\("hidden"\)/);
  assert.match(jobPage, /<SaveJobButton jobId=\{job\.id\}/);
});

test("applications preserve official external application destinations", () => {
  const route = read("app/api/candidate/applications/route.js");
  const rules = read("lib/apply-with-cv.js");
  // Only vacancies employers posted on Daraja take Daraja applications;
  // imported jobs keep their official route.
  assert.match(route, /findApplyableJob\(/);
  assert.match(rules, /employerId: \{ not: null \}/);
  assert.match(rules, /moderationStatus: "PUBLISHED"/);
  assert.match(rules, /deadline: \{ gte: new Date\(\) \}/);
  // The CV sent must be the candidate's own, kept as sent.
  assert.match(route, /where: \{ id: cvId, jobSeekerId: profile\.id \}/);
  assert.match(route, /cvSnapshot: cv \? cvSnapshot\(cv\) : undefined/);
});

test("candidates can only withdraw their own pending or reviewed application", () => {
  const route = read("app/api/candidate/applications/[id]/route.js");
  assert.match(route, /jobSeekerId: user\.jobSeeker\.id/);
  assert.match(route, /status: \{ in: \["PENDING", "REVIEWED"\] \}/);
  assert.match(route, /status !== "WITHDRAWN"/);
});

test("candidate migration is additive and prevents duplicate applications", () => {
  const migration = read("prisma/migrations/20260729013000_candidate_career_foundation/migration.sql");
  assert.match(migration, /Application_applicationKey_key/);
  assert.match(migration, /UPDATE "Application" SET "applicationKey" = "id"/);
  assert.match(migration, /SavedJob_userId_jobId_key/);
  assert.match(migration, /ON DELETE CASCADE/);
  assert.doesNotMatch(migration, /DROP TABLE|DELETE FROM/);
});
