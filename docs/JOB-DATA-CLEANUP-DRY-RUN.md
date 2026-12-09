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

## Deadline time zone: 174 current records (20 live)

Old scraper versions saved a closing day given without a time as 23:59:59 UTC, which is 02:59 the next day in Tanzania, so the site showed the next day and kept the job listed about 3 hours after it closed. That exact time only comes from date-only parsing, so the employer's stated day is the UTC date. Correction: set the deadline to 23:59:59 Tanzania time on that same day (3 hours earlier). Records with a stated time, and records an admin edited (including the three urgent jobs corrected on 3 December), are not touched. #258 fixes the parser so new records are right.

Count (read-only, 3 Dec, deadline from yesterday onwards): 174 records with this time, 20 of them live and not admin-edited. Live first:

| Record | Source | Employer's day | Job |
|---|---|---|---|
| …4p7y46 | fursa | 4 Dec | Gender Specialist, Tanager |
| …358j8v | career-options | 5 Dec | Legal Officer, SimplePay Capital Limited |
| …y618kx | fursa | 7 Dec | Cleaners, Origin Property Company |
| …9yam1q | fursa | 7 Dec | Bible Knowledge Classroom Teacher, School of St Jude |
| …emj4bh, …d4a348, …da1rzm | fursa | 8 Dec | Three MSF roles (Medical Data Processing Officer; two Nurse roles) |
| …wtitst | ajira | 10 Dec | Mwandishi Mwendesha Ofisi II, Halmashauri ya Wilaya ya Siha |
| …d4jtas, …ndi84i | fursa | 12 Dec | Operations Manager (Jume & Company); Senior Tax Consultant (Innovex) |
| …k0nlul, …095lpm, …djuqdm, …k07n8h, …4o9sye, …mv7mlj, …qkmzn2 | fursa | 15 Dec | Seven World Vision Tanzania roles |
| …ny05l1 | fursa | 15 Dec | Assistant Nursing Officer, Ifakara Health Institute |
| …hk0z3g, …9bi5y6 | fursa | 16 Dec | Two NBC Bank roles |

These live records were published by an admin, so the scraper never rewrites them; they need this correction. Gender Specialist (Tanager) closes 4 December but shows 5 December now.

## How to apply (after approval)

1. Re-run the dry run against production: `node scripts/job-data-cleanup.js --json cleanup.json` and check it still plans 45.
2. Apply: `node scripts/job-data-cleanup.js --apply --expect=45`. It refuses if the count differs, applies one audited transaction per record, and skips any record edited since the dry run. Running it again changes nothing.
3. Rollback: each audit entry holds the old values.

The dry run prints the deadline corrections live first; the `--expect=N` count covers both parts (re-check N from the dry run on the day).

Why new noise stops: PR #258 fixed the verified-agency extractor; this change fixes the ajiraweb employer extractor (`companyFromArticleTitle`). The "Deadline" titles came from an older ajiraweb version; the current parser already rejects table labels as titles.

## Fresh dry run, 4 December 2026 (production, read-only)

Same rules, run on current production rows (408 rows from the cleanup sources, 198 dated rows).

- Name/title rules: 45 automatic (1 live), 8 need a person (1 in review). Same count as 3 December.
- Deadline rule (23:59:59 UTC -> 23:59:59 Tanzania time): 164 records (6 live).

### Checked against the employer adverts (live first)

| Job | Advert says | Decision |
|---|---|---|
| Manager, Custody Operations Tanzania (Standard Chartered) | Posting End Date 08/12/2026, no time | Rule correct |
| Technical Lead – Health and Nutrition (World Vision Tanzania) | before 9 December 2026, no time | Rule correct; employer name "World Vision Tanzania (WVT)" (verified record) |
| Content & Strategy Associate | Closes 20 Dec 2026, no time | Rule correct. Employer shown as "Niajiri Platform", which is a recruitment platform; hiring organisation not confirmed (open item) |
| Mwandishi Mwendesha Ofisi II (Siha District Council, Ajira portal) | Date only | Rule correct |
| Sales & Reservation Officer | "This job closed on 27 Nov 2026" | Not a timezone case: archived on 4 Dec with owner approval (audit JOB_ARCHIVED) |
| Legal Officer (SimplePay Capital) | "by 5th November 2026 12pm" vs Close Date 05/12/2026 | Conflict: returned to review on 4 Dec with owner approval (audit JOB_QUARANTINED); deadline excluded |
| Chief Executive Officer (Management and Development for Health, in review) | "December 07, 2026 at 1600hrs" | Blanket rule would be wrong: verified record sets 16:00 Tanzania time and the employer name |

Acronym results were not accepted: "NCAA" (8) becomes "Ngorongoro Conservation Area Authority (NCAA)" and "CBE" (8) becomes "College of Business Education (CBE)".

These exceptions live in `data/job-cleanup-overrides.json` (data only, validated, each with a reason; records need an evidence link). The final count comes from the manual workflow "Job data cleanup (manual)" in dry-run mode; apply needs the owner's approval of that exact count.

## Apply and rollback procedure (owner rules, 4 December 2026)

1. **Dry run.** Run the workflow "Job data cleanup (manual)" with mode `dry-run` (read-only). The `cleanup-report.md` artifact lists every change: record id, live or not, field, original value, proposed value, rule and reason, and evidence link. It also gives the change-set fingerprint, a SHA-256 of the sorted list of id / field / original / proposed values.
2. **Approval.** The owner approves that exact report: the fingerprint and the number of field changes. A count alone is not enough.
3. **Apply.** Mode `apply` with `expect` (field changes) and `approved` (fingerprint). The script rebuilds the plan from live data and refuses if the fingerprint differs, so any added, removed or changed record or original value stops it. It then re-checks every original value inside one database transaction: if any differs, nothing is written. Each change gets a `JOB_DATA_CORRECTED` audit record with the fingerprint, before/after values, rules and evidence. Nothing is deleted.
4. **Rollback.** Mode `rollback` with the fingerprint restores the original values from those audit records, in one transaction. A field changed by someone after the cleanup is left as it is and reported. Each restore is audited as `JOB_DATA_CORRECTION_REVERTED`.

Verified locally on an isolated PostgreSQL database with all 19 migrations:
- wrong fingerprint refused;
- changed record refused;
- approved set applied (6 field changes, explicit 13:00 UTC time kept);
- re-run found nothing;
- rollback restored 4 records and skipped 1 admin-edited field.

### The overrides file is a controlled remediation artifact

`data/job-cleanup-overrides.json` is a one-time remediation record for specific existing rows. Only the manual cleanup script reads it; the app, scrapers and publication rules never read it. Every entry names one record or one exact old value, has a reason, and, for records, an evidence link. After the approved cleanup is applied, its entries match nothing and become inactive (the run is idempotent); the file will then be emptied so it is not kept as a list of rules. Ongoing employer names, aliases and official domains belong in the employer directory planned in Phase 3, not in this file.

## Applied, 9 December 2026

- Owner approved the 9 December dry run: change set `e651b9aa2f28516cc9c5018b28a91feab831cb5e7d99f5e37436b8e49bd6a06a`, 154 records, 156 field changes, 1 live. The full report is the `cleanup-report.md` artifact of run #1 of "Job data cleanup (manual)".
  - 107 date-only deadlines moved to 23:59:59 Tanzania time;
  - MDH CEO: 16:00 Tanzania time on 7 Dec, as stated in the advert;
  - 47 employer names (NCAA and CBE as full official names; MDH; World Vision Tanzania (WVT));
  - 1 title.
- Applied by run #2 (apply mode, master `ed23790`): "Applied 154 plan items (156 field changes)". Fingerprint matched, one transaction, each change audited as JOB_DATA_CORRECTED.
- Run #3 (dry run afterwards): 420 jobs checked, 0 changes. 7 records still need a person and were not changed.
- Rollback if ever needed: workflow mode `rollback` with the fingerprint above.
- The overrides file is now empty (retired); the applied exceptions remain in the audit trail.
