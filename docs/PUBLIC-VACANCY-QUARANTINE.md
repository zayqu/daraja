# Public vacancies with internal discovery text (3 December 2026)

Finding (Founder Board audit, re-checked read-only on production, 3 December): 22 of the 27 public vacancies (all from fursa-tanzania) have no job description, only the admin-only note "Discovery lead: ... An administrator must verify the original employer notice, application destination, closing date and final description before publication." The other 5 (Ajira 1, Career Options 1, posted on Daraja 3) have real descriptions.

What was verified for the 22: employer, title, closing date and apply link (admin notes on each record; the three urgent jobs were rechecked on the employer site on 3 December). What was not: the description, which was never written.

## Containment in PR #258 (no data change)

- Public pages, meta descriptions and JobPosting markup never show these notes (`lib/job-text.js`, applied in `findPublicJob`). The page says the full description is in the employer's advert and keeps Apply.
- Publishing is refused while the description still contains the discovery note.

## Reversible quarantine (run 3 December on owner instruction: 19 records)

The three urgent jobs got real descriptions first, so 19 were quarantined. The statement used was the single-statement form of the SQL below (UPDATE ... RETURNING feeding the AuditEvent insert); 19 rows returned.

Takes the 22 off the public site without losing anything. Run in the Neon SQL editor (database `daraja`):

```sql
BEGIN;
INSERT INTO "AuditEvent" (id, "actorUserId", action, "entityType", "entityId", metadata, "createdAt")
SELECT 'quarantine-' || id, NULL, 'JOB_QUARANTINED', 'Job', id,
       jsonb_build_object('reason', 'description is an internal discovery note', 'previousStatus', "moderationStatus", 'previousActive', active),
       now()
FROM "Job"
WHERE "moderationStatus" = 'PUBLISHED' AND active AND deadline >= now()
  AND description ~ '^Discovery lead:';
UPDATE "Job" SET "moderationStatus" = 'PENDING_REVIEW',
       "moderationNote" = 'QUARANTINED 2026-12-03: replace the discovery note with the employer''s job description, then Review & publish.'
WHERE "moderationStatus" = 'PUBLISHED' AND active AND deadline >= now()
  AND description ~ '^Discovery lead:';
COMMIT;
```

Expected: 22 rows in each statement (re-check the count just before running).

Restore (undo), for any record whose description has not been changed:

```sql
UPDATE "Job" j SET "moderationStatus" = 'PUBLISHED', "moderationNote" = NULL
FROM "AuditEvent" a
WHERE a.action = 'JOB_QUARANTINED' AND a."entityId" = j.id AND j."moderationStatus" = 'PENDING_REVIEW';
```

Recommendation: deploy #258 first (it hides the notes at once and keeps the 22 verified jobs findable), then write real descriptions for the jobs still open, starting with those closing soonest. Quarantine only if you prefer them off the site until then.
