# Job title and employer cleanup: dry run (3 December 2026)

Status: dry run only. Nothing in production has been changed. Applying needs a separate owner approval.

Scope: every job from the sources whose old extractors produced noise: ajiraweb and the verified recruitment agencies (empower, shugulika, career-options-africa, cvpeople, qsourcing, ekazi). 408 records checked (read-only production query, same rules as `scraper/lib/job-cleanup.js`).

Rules: a correction may only remove words that the fixed extractors also remove from the same source text (trailing month/year, "X at X" repeats, dangling dashes, "job in <Category>", "x11Vacancies August 2026", "Volunteer Opportunities ...", "20 Pilot"). Nothing is invented. Slugs (public URLs), deadlines, descriptions, application links, applications and source fields are never touched. Each change gets a `JOB_DATA_CORRECTED` audit entry with the old and new values, so the original source text is kept.

## Automatic corrections: 45 records (1 live, 44 closed)

| Records | Field | Old | Proposed |
|---|---|---|---|
| 12 | Employer | College of Business Education (CBE) Volunteer Instructor | College of Business Education (CBE) |
| 9 | Employer | Precision Air 20 Pilot | Precision Air |
| 8 | Employer | NCAA Volunteer Opportunities 2026: 36 Positions for Graduates and Young Tanzanians | NCAA |
| 8 | Employer | CBE Volunteer Instructor | CBE |
| 4 | Employer | AKSHAR Mining Services Limited x11Vacancies August 2026 | AKSHAR Mining Services Limited |
| 1 (live) | Employer | SimplePay Capital Limited November | SimplePay Capital Limited |
| 1 | Employer | Trident Retail Operations Ltd at Trident Retail Operations Limited | Trident Retail Operations Ltd |
| 1 | Employer | WFP November 2026 at World Food Programme (WFP) | World Food Programme (WFP) |
| 1 | Title + employer | Inventory and Store Manager job in Finance / Ako Group Limited – | Inventory and Store Manager / Ako Group Limited |

Note: "NCAA" and "CBE" are what the source text supports. The full names (Ngorongoro Conservation Area Authority; College of Business Education) are not in those records, so the rule does not add them. If you want the full names, approve that as a separate manual edit.

## Need a person (not changed): 8 records (1 live)

| Record | Status | Problem |
|---|---|---|
| …fkivq3 Chief Executive Officer | live, waiting for review | Employer field holds description text ("al culture: Foster a culture of accountability…"). Open the original advert and set the employer, or reject. |
| …qw54ro, …1xyurq (ajiraweb) | closed | Title is just "Deadline" (an old table label). The real job title is not in the record. |
| …j2wi6m, …xb3k9h, …0m03jk, …ti3br1 (career-options) | closed | Employer field holds description text. |
| …jv0h6a (shugulika) | closed | Title "Apply for Job", employer "Register": button text, not a vacancy. Suggest archiving. |

## How to apply (after approval)

1. Re-run the dry run against production: `node scripts/job-data-cleanup.js --json cleanup.json` and check it still plans 45.
2. Apply: `node scripts/job-data-cleanup.js --apply --expect=45`. It refuses if the count differs, applies one audited transaction per record, and skips any record edited since the dry run. Running it again changes nothing.
3. Rollback: each audit entry holds the old values.

Why new noise stops: PR #258 fixed the verified-agency extractor; this change fixes the ajiraweb employer extractor (`companyFromArticleTitle`). The "Deadline" titles came from an older ajiraweb version; the current parser already rejects table labels as titles.
