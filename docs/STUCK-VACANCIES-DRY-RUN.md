# Stuck vacancies in the review queue: dry run (16 December 2026)

Status: read-only report. Nothing in production has been changed.

Outcome (owner decision, 16 Dec 2026): no manual cleanup. Standard Bank's 3 records were closed by #293 on its first run (run #1060). The AjiraWeb, Ajira and stale Fursa records are handled by the existing 14-day listing window (D-045), now applied to vacancies in review as well: see "Resolution" at the end.

Source: read-only `SELECT` queries on the production database (Neon project `daraja`, branch `production`, database `daraja`; 1,969 job records, last update 16 Dec 2026 11:03 UTC). "Last seen" is the record's `updatedAt`: every scheduled run rewrites a pending job that no administrator edited, so for these records it is the last run that still found the advert.

## What "stuck" means

A job is stuck when it sits in the admin "Needs review" queue although its source no longer lists it, so no run will ever close it. The queue shows every `PENDING_REVIEW` job whose closing date is empty or in the future, active or not.

## Findings

| Group | Records | Status |
|---|---|---|
| A. Closed (inactive) but still in the queue: pending, inactive, closing date empty or future | **0** | Nothing to clean. All 303 inactive pending jobs have a past closing date, so they already show under Closed, not Needs review. #293 stops new ones (closed pending jobs are archived with a note). |
| B. No closing date, from a source that runs, not seen for more than 14 days | **9** | Stuck. See below. |
| C. Fursa discovery leads with no closing date, not seen in the feed for more than 14 days | **69** | Stuck under the current rules. Fursa's feed only shows recent leads, so a lead leaving the feed does not prove the vacancy closed. |

For reference, the whole queue today is 308 active pending jobs: Fursa 291 (173 without a closing date), AjiraWeb 6, Standard Bank 3, World Vision 3, Ajira 2, CRDB 1, ReliefWeb 1, Career Options Africa 1.

### Group B (9 records)

| Record | Source | Vacancy | Last seen |
|---|---|---|---|
| cmwrzukmw0008cl41mk4uuyyx | ajiraweb | Security Guards | 23 Nov |
| cmwrzukzm0009cl41ar52kmps | ajiraweb | Warehouse Workers | 23 Nov |
| cmwrzulcb000acl41g7qeneuy | ajiraweb | Cleaners | 23 Nov |
| cmwrzuloz000bcl41ikvni4dn | ajiraweb | Airport Loaders | 23 Nov |
| cmwrzum1n000ccl41hzjy9bne | ajiraweb | Aircraft Cleaners | 23 Nov |
| cmwta61wq000rap41hnm2zt5m | standardbank-tanzania | Cash Consultant, Kariakoo Branch | 26 Nov |
| cmwozvpr6000gbwox9ere0flx | standardbank-tanzania | Collateral Preparation Officer | 26 Nov |
| cmwozvqb9000hbwoxvlx5s2d8 | standardbank-tanzania | Team Leader Recoveries | 26 Nov |
| cmwlaw9m60000dxp3z1nkhiih | ajira | MANAGER - ELECTRONIC BUSINESS SECTION | 2 Dec |

Why they are stuck:

- **Standard Bank (3):** the employer's board now lists no Tanzania advert. An empty list never closed anything. **Fixed in #293:** a platform reader's complete, empty list now closes that source's jobs. These 3 close on the first Standard Bank run after release, with no manual change.
- **AjiraWeb (5) and Ajira (1):** both are snapshot sources, but every run holds some vacancies for review, and a run with held vacancies does not close missing ones. #293 lifts that block only for the platform readers, which prove that they read the whole board. The AjiraWeb and Ajira readers cannot prove that yet. These 6 records stay stuck unless they are cleaned up.

## Proposed cleanup criteria (not applied)

Archive, do not delete. Set `active = false`, `moderationStatus = ARCHIVED` and a note. The record and its public link stay, and the change can be undone. Only for records where all of the following are true:

1. `moderationStatus = PENDING_REVIEW` and `active = true`;
2. no administrator touched it (`adminEditedAt`, `moderatedById` and `moderatedAt` are all empty);
3. no closing date (`deadline` is empty);
4. not seen for more than 14 days (`updatedAt` older than 14 days), and its source ran successfully in that time;
5. **B1 (recommended):** the source is `ajiraweb` or `ajira` (6 records). Note: "Archived: no longer listed by the source for more than 14 days."
6. **C (owner decision):** Fursa discovery leads (69 records). Note: "Archived: discovery lead without a closing date, not seen in the feed for more than 14 days." This matches the existing 14-day listing rule for vacancies without a closing date.

Standard Bank's 3 records need no manual cleanup if #293 is released.

Preview query, read-only (counts only):

```sql
SELECT source, count(*) FROM "Job"
WHERE "moderationStatus" = 'PENDING_REVIEW' AND active = true AND deadline IS NULL
  AND "adminEditedAt" IS NULL AND "moderatedById" IS NULL AND "moderatedAt" IS NULL
  AND "updatedAt" < now() - interval '14 days'
  AND source IN ('ajiraweb', 'ajira', 'fursa-tanzania')
GROUP BY source;
```

Each archived record would get a `JOB_DATA_CORRECTED`-style audit entry, as in the 3 December cleanup. Running the archive step itself needs separate approval.

## Will this happen again?

- Group A: no (#293).
- Standard Bank and other platform sources: no (#293).
- AjiraWeb, Ajira and Fursa jobs with no closing date: yes, until there is a rule for jobs that have no closing date and are no longer seen. Such a rule (criteria 1-4 applied by each run) is a change to the expiry policy, so it is listed for an owner decision, not built.

## Resolution (16 December 2026)

These records fell outside the approved 14-day policy because its dates are only recorded when an administrator publishes. The publish step already refuses a vacancy without a deadline once 14 days have passed since its first discovery, but the review queue never applied that date, so unpublishable records stayed in the queue. The review queue and the lifecycle now apply the same rule, from the same dates (`lib/listing-expiry.js`): no separate expiry policy and no manual archiving. Impact at the time of the fix: Ajira 1, AjiraWeb 5 and Fursa 64 leave the queue and show under Closed; an official deadline found later brings a record back.
