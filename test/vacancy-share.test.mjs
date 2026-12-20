import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { recentVacancyStart, vacancyShareDraft } from "../lib/vacancy-share.mjs";

const now = new Date("2026-12-21T21:00:00Z"); // midnight in Tanzania
const origin = "https://ajira.daraja.co.tz";
const vacancy = (id, changes = {}) => ({
  id: String(id), slug: `vacancy-${id}`, title: `Vacancy ${id}`, company: "Daraja Test",
  active: true, moderationStatus: "PUBLISHED", createdAt: "2026-12-21T09:00:00Z",
  deadline: "2027-01-03T20:59:59Z", ...changes,
});
const format = (jobs, seen = []) => vacancyShareDraft(jobs, seen, now, origin);

test("today/yesterday uses Tanzania midnight, not UTC", () => {
  assert.equal(recentVacancyStart(now).toISOString(), "2026-12-20T21:00:00.000Z");
  assert.equal(format([vacancy(1, { createdAt: "2026-12-20T20:59:59Z" })]).text, "");
  assert.match(format([vacancy(2, { createdAt: "2026-12-20T21:00:00Z" })]).text, /Vacancy 2/);
});

test("skips old featured rows, pending, inactive, expired, future, and malformed", () => {
  const jobs = [
    vacancy(1, { featured: true, createdAt: "2026-12-16T09:00:00Z" }),
    vacancy(2, { moderationStatus: "PENDING_REVIEW" }), vacancy(3, { active: false }),
    vacancy(4, { deadline: "2026-12-21T20:59:59Z", listingExpiresAt: "2027-01-04T21:00:00Z" }),
    vacancy(5, { deadline: null, listingExpiresAt: "2026-12-21T20:59:59Z" }),
    vacancy(6, { createdAt: "2026-12-22T09:00:00Z" }),
    vacancy(7, { createdAt: "unknown" }), vacancy(8),
  ];
  const result = format(jobs);
  assert.match(result.text, /Vacancy 8/);
  assert.doesNotMatch(result.text, /Vacancy [1-7]/);
});

test("single role's official date and link use Daraja; no location or external links", () => {
  const { text } = format([vacancy(1, { location: "Dar es Salaam", applicationUrl: "https://external.example" })]);
  assert.match(text, /3 Januari 2027/);
  assert.match(text, /https:\/\/ajira\.daraja\.co\.tz\/jobs\/vacancy-1/);
  assert.doesNotMatch(text, /Dar es Salaam|external\.example/);
});

test("an internal listing expiry is not an application deadline", () => {
  const { text } = format([vacancy(2, { deadline: null, listingExpiresAt: "2027-01-03T20:59:59Z" })]);
  assert.match(text, /Tarehe ya mwisho haijatajwa/);
  assert.doesNotMatch(text, /Januari/);
});

test("deduplicate normalized title/company, and don't mark the overflow role prepared", () => {
  const jobs = [vacancy(1), vacancy(10, { title: " VACANCY  1 ", company: "daraja test" }), ...[2,3,4,5,6].map((id) => vacancy(id))];
  const first = format(jobs);
  assert.equal(first.text.match(/• /g).length, 5);
  assert.match(first.text, /Na nafasi nyingine nyingi/);
  assert.doesNotMatch(first.text, /Vacancy 6/);
  assert.match(format(jobs, first.seen).text, /Vacancy 6/);
  assert.equal(format(jobs.slice(0, -1), first.seen).text, "");
});

test("same prepared ID stays excluded if title changes", () => {
  const job = vacancy(1);
  assert.equal(format([{ ...job, title: "Corrected role title" }], format([job]).seen).text, "");
});

test("admin entry point requires admin guard and performs selection only on request", () => {
  const code = readFileSync(new URL("../app/admin/jobs/page.js", import.meta.url), "utf8");
  assert.match(code, /await requireAdminPage\("\/admin\/jobs"\);[\s\S]*const shareJobs = prepareShare \? await prisma\.job\.findMany/);
  assert.match(code, /buildPublicJobWhere\("active", now\)/);
  assert.match(code, /<WhatsAppVacancyDraft /);
});
