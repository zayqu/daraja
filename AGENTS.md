# Daraja multi-model operating guide

Daraja is an East African work marketplace SaaS. It is not only a job board.
The platform is intended to combine formal jobs, candidate career tooling and
CV building, employer hiring software, freelance services/projects, payments
readiness and AI-assisted matching while remaining mobile-first and safe for
production.

Security, privacy and trust are platform requirements. Models must not treat
security as a final hardening task after feature work.

## Owner-facing communication (mandatory)

The Daraja product owner is not a developer. Communicate in clear, everyday language
focused on the product, not software-development mechanics.

- In messages to the owner, explain **what now works**, **what is not yet working**,
  **what happens next**, and **whether a decision or approval is needed**.
- Do not routinely mention PR numbers, branches, commit hashes, CI statuses,
  deployment pipelines, migrations, test counts, Markdown filenames or implementation
  jargon. Keep these details in GitHub pull requests, `PROGRESS.md`, technical
  handoffs and other repository records for developers and AI collaborators.
- Translate necessary technical issues into their practical meaning. For example,
  say "The new design is prepared but is not yet visible on the live website,"
  rather than "PR #238 is still a draft."
- Do **not** hide material risks or claim unverified work is complete. State clearly
  when a feature is only designed, built but not tested, or available to customers.
- Ask the owner only about decisions with a meaningful product, cost, security,
  privacy, legal, or production consequence. Own routine low-risk engineering
  decisions without requesting approval for every technical step.
- Provide technical identifiers or detailed engineering status **when the owner
  explicitly asks**, or when an exact identifier is genuinely needed to take action.
- Avoid making the owner operate GitHub, copy commands, interpret logs, or read
  technical documentation unless there is no safe alternative.
- This is a communication rule, not a relaxation of engineering discipline:
  all technical evidence, status, tests, reviews, and deployment checks must
  still be documented accurately for the development team.

## Mandatory task start

Every model or contributor must begin every implementation task by reading
`docs/START-HERE.md` and following its work loop:

**Read -> Understand -> Plan -> Edit existing implementation -> Test -> Clean up -> Update docs/progress -> Hand off**

Do not rely on chat history, memory or an earlier model's summary as the only
source of truth. Inspect the repository state that exists now.

Before changing code, read in order:

1. `docs/START-HERE.md` - mandatory task workflow and no-patch-on-patch rule.
2. `SECURITY.md` - security, privacy, CV/document and AI protection baseline.
3. `docs/JOB-SOURCE-POLICY.md` - authenticity, provenance, ingestion and lifecycle rules for jobs when relevant.
4. `PRODUCT.md` - product scope and user journeys.
5. `ARCHITECTURE.md` - technical boundaries and deployment model.
6. `ROADMAP.md` - delivery sequence and milestone gates.
7. `WORKSTREAMS.md` - ownership boundaries for parallel work.
8. `DECISIONS.md` - durable architectural/product decisions.
9. `PROGRESS.md` - chronological implementation and validation evidence.

When these documents disagree, use this precedence:
`DECISIONS.md` -> `SECURITY.md` -> `docs/JOB-SOURCE-POLICY.md` ->
`ARCHITECTURE.md` -> `PRODUCT.md` -> `ROADMAP.md` -> `PROGRESS.md`.

Update the conflicting document in the same pull request when appropriate.

## Modify-first engineering rule

Daraja must evolve by improving the code that already owns a responsibility,
not by repeatedly stacking patches beside it.

Before creating a new component, route, service, helper, adapter or business
rule implementation:

- locate the current owner of the behavior;
- understand why it is insufficient;
- prefer editing or cleanly refactoring that owner;
- search for existing helpers/services before duplicating logic;
- remove obsolete/replaced code in the same change when safe;
- keep one clear source of truth for each business rule.

Do not create `V2`, `New*`, parallel routes, duplicate helpers, wrappers around
known-broken code, commented-out old implementations or permanent fallback
branches merely to avoid editing the existing implementation.

A new file is appropriate when it represents a genuinely new architectural
responsibility or a deliberate refactor of an oversized owner. A temporary
compatibility path is allowed only for a documented staged migration or bounded
production emergency and must have an explicit removal condition.

## Core execution rules

- Work through focused branches and pull requests. One vertical outcome per PR.
- Inspect existing behavior and tests before designing replacement behavior.
- Do not invent product behavior when an existing flow or decision already exists.
- Preserve public job discovery without registration.
- External job ingestion must follow `docs/JOB-SOURCE-POLICY.md`; volume never
  overrides authenticity, provenance, source terms or current-open evidence.
- Require authentication for saved jobs, applications managed by Daraja,
  personalised alerts, candidate CV/documents, employer tools,
  freelancer/client tools, messaging and payments.
- Authentication is not enough: verify resource ownership/capability server-side
  for every protected read/write.
- Candidate CVs, documents, contact details and private career data are private
  by default.
- Prefer reversible, additive data changes. Never delete production data as part
  of routine feature work.
- Never run destructive Prisma migrations, `db push`, reset, truncate or data
  deletion against production.
- Schema changes require an explicit migration review and a fresh restore point.
- Never send test email, WhatsApp or payment traffic to real users.
- Never expose credentials in logs, screenshots, PRs, docs or support tickets.
- Do not change DNS, billing, provider ownership, payment accounts or production
  credentials without explicit approval.
- AI may assist CV drafting, search, ranking, recommendations and quality work,
  but must not invent candidate facts or make irreversible employment,
  moderation, payment or dispute decisions by itself.
- Core workflows must remain functional when AI is disabled/unavailable.
- Future mobile clients must reuse the protected backend/API rather than moving
  authorisation/business rules into the app.

## CV Builder rules

- Structured candidate-approved career facts are the source of truth.
- Multiple CV versions may derive from the same approved facts.
- AI CV suggestions require preview and explicit user approval before saving.
- AI must not fabricate employers, dates, qualifications, certificates,
  achievements or skills.
- CV/document access must be private and permissioned; a stored URL is not proof
  that a file may be public.
- Employer access to CVs follows application/consent/talent-pool permissions.

## Definition of done

A change is not done because code exists. It is done only when:

- the existing owner of the changed behavior was inspected first;
- the implementation has one clear owner and no accidental duplicate path;
- replaced/dead code and temporary debugging have been cleaned up;
- tests for the changed behavior pass;
- lint and production build pass when applicable;
- schema validation passes for database-touching work;
- the diff contains no unrelated changes;
- feature flags and fallbacks are safe and have clear ownership/removal rules;
- accessibility and mobile behavior are considered for UI changes;
- security/privacy implications are reviewed against `SECURITY.md`;
- ownership/authorisation checks are covered for protected data;
- logging/analytics do not leak sensitive data;
- job ingestion/source changes are checked against `docs/JOB-SOURCE-POLICY.md`;
- production deployment is verified for user-facing releases;
- `PROGRESS.md` is updated with meaningful completed evidence;
- a durable architectural decision is added to `DECISIONS.md` if the change
  alters platform boundaries or product direction.

## Parallel-model coordination

Before starting work, claim one workstream from `WORKSTREAMS.md` in the PR body
or branch description. Avoid editing the same core files as another active
workstream unless coordination is explicit.

Good parallel boundaries are:

- platform operations/security;
- candidate career, CV Builder and alerts;
- public jobs and ingestion;
- employer ATS;
- freelance marketplace;
- payments and contracts;
- AI/recommendation infrastructure;
- admin/trust/safety.

Security/privacy boundaries apply across every workstream; a feature owner may
not waive them independently.

Models should leave implementation notes in the PR, not in source comments that
will become stale. Use `PROGRESS.md` for shipped evidence and `DECISIONS.md` for
long-lived choices.

## Shared cPanel cron jobs (locked)

The `darajaco` cPanel account is shared by Daraja Ajira and MZH. Its crontab
must always contain these two lines, exactly:

```cron
* * * * * cd /home/darajaco/mzh && /usr/local/bin/php artisan schedule:run >> /home/darajaco/mzh/storage/logs/scheduler.log 2>&1
0 0 * * * /home/darajaco/mzh/ops/cpanel/mzh-backup-local.sh >> /home/darajaco/mzh-backups/logs/cron.log 2>&1
```

Rules for every model and every person:

- Never replace the whole crontab. Do not run `crontab <file>`, `crontab -r`,
  or any script that writes a complete new crontab. On 2026-10-04 and again on
  2026-10-07 a whole-crontab write silently deleted the Ajira deploy and MZH
  backup jobs; Ajira stopped receiving releases until it was noticed.
- Add, change or remove only single lines, through cPanel > Cron Jobs or by
  editing one line of `crontab -l` output and keeping every other line.
- Never remove or edit the two lines above unless the owner explicitly asks
  for that specific change in the current task.
- Do not add an automatic Ajira deploy line (`auto-deploy.sh` on a timer).
  Deploys are manual and owner-approved (`SERVER_RULES.md` Rule 1): run the
  canonical command in `ops/cpanel/README-auto-deploy.md` once per release.
- Before any cron change, save `crontab -l` to
  `/home/darajaco/.daraja-deploy/crontab.manual-backup-<UTC timestamp>`; after
  it, run `crontab -l` again and confirm both lines are still present.
- Every handoff that touched cron must list the final `crontab -l` output.

Other Daraja lines (keep): `*/10 * * * * /bin/bash /home/darajaco/.daraja-monitor/health-check.sh >> /home/darajaco/.daraja-monitor/cron.log 2>&1`, the database-free availability monitor (`ops/cpanel/README-health-check.md`, Board-approved 10 Dec 2026).

Safety nets (do not disable): `ops/cpanel/deploy.sh` re-adds a missing MZH line
whenever a deploy runs and saves the previous crontab as
`crontab.before-guard-<UTC>`; it never adds a deploy line.
`.github/workflows/production-watchdog.yml` emails the owner when Ajira is not
on the latest release, which is also the reminder to run a manual deploy.

## Production topology

Current intended topology:

- cPanel: production Next.js runtime, scraper runner, cron and operational logs;
- Neon PostgreSQL: production database;
- GitHub: source control, review, tests and release source;
- Vercel: previews and independent build validation;
- external providers: authentication, email, analytics, ads, payments and
  WhatsApp only when explicitly configured and validated.

Do not move the production database into shared cPanel merely to colocate the
stack. That would be a separate high-risk migration requiring explicit review.


## Daraja strategic alignment
Read `DARAJA_STRATEGY.md` at task start alongside the existing mandatory reading. Use it to assess business priority; it does not override security, architecture, approved scope, or the existing work loop.
