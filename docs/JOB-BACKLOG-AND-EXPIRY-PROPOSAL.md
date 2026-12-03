# Job review backlog and expiry policy proposal (3 December 2026)

Status: proposal for the owner. Nothing here is switched on. The mandatory official deadline rule and the per-job source check (D-029) stay as they are until the owner approves a change.

## 1. Backlog by evidence (read-only production query, 3 December 2026)

Active jobs waiting for review: 234 (9 were published by the owner earlier on 3 December).

| Group | What we have | Jobs | Recommended action |
|---|---|---|---|
| 1. Official or agency source, open deadline | Advert from the employer's own site, ReliefWeb or Career Options Africa, with a closing date | 10 (career-options 5, reliefweb 4, crdb 1) | Review first in the new Review & publish dialog. 6 close within 7 days. |
| 2. Lead with the employer's own apply link | Fursa listing, but the apply link is the employer's system (Workday, Oracle, iCIMS, peoplehum, employer site) | 67 | Open the employer link: it is the official evidence. Publish only if the advert is live and the closing date matches. 8 close today, 27 more within 7 days. |
| 3a. Lead, email only | Fursa listing with an email address to apply | 60 | Publish only after finding the advert on the employer's site, social page or a newspaper. Otherwise reject as "no official source". |
| 3b. Lead, no employer link | Fursa listing that points back to an aggregator | 13 | Reject unless the official advert is found. |
| 4. No official deadline | Fursa 75, ajiraweb 5, Standard Bank 3, Ajira 1 | 84 | Cannot be published under the current rule. See section 2. |

Group 2 is mostly well-known employers: FHI 360 (8), World Vision Tanzania (7+1), Aga Khan Foundation (4), Genesis Schools (4), Airtel Tanzania (4), Kilombero Sugar (3), NBC Bank (5), WFP (2), Jhpiego (2), CRDB (2), Ifakara Health Institute (2), U.S. Embassy (3).

Rules kept: each job is reviewed and audited one at a time; no source is approved as a whole; aggregator pages are leads, not evidence; no date is guessed.

Data quality found: 3 of the 10 group 1 rows have description text in the company field (Career Options Africa). The extraction fix in PR #258 stops new cases; correcting the existing rows needs owner approval.

Suggested daily routine (about 15 minutes): filter Needs review, sort by deadline, do group 1, then group 2 by closing date.

## 2. Expiry policy proposal

Measured on 951 past jobs with a deadline: the median time from first seen to the closing date is 12 days (middle half 7 to 14 days; ajiraweb up to 22).

Options:

- A. Keep today's rule (official deadline required). Safest; 84 jobs and about a third of Fursa leads stay unpublished.
- B. Recommended: allow publishing a job without an official deadline only after the same per-job source review, with an internal review date 14 days after publishing. The page says "No closing date given. Check the employer's advert", never a made-up deadline. Search markup (`JobPosting`) leaves out `validThrough` instead of inventing one. On day 14 the job leaves the site automatically unless an admin re-checks the advert and extends it once by 14 days.
- C. Same as B with 30 days. Longer than 75% of real adverts, so more stale jobs.

What B needs (after approval): one nullable column for the review date (a production migration, so separate approval), a daily expiry check inside the existing scraper run (no new cron), an admin "Extend 14 days" action, and tests. No change to jobs that have an official deadline.

## 3. Decisions needed from the owner

1. Approve option A, B or C.
2. Approve correcting the existing company/title rows (list in group 1 and the extraction examples in PROGRESS.md).
3. Publishing stays a per-job owner/admin action in the Review & publish dialog.
