# Daraja delivery roadmap

This roadmap orders work by product dependency and production risk. Models may
work in parallel only when the workstreams do not create conflicting schema or
core-flow changes.

## Post-launch improvement backlog (consolidated, 3 December 2026)

Each item ships as its own tested pull request; production changes need owner approval.

| Batch | Scope | Status |
|---|---|---|
| A | Review & publish dialog, shared dialogs, English mode, phone theme, deadline time zone, third-party scripts kept off sensitive pages, discovery notes blocked from public pages | Released (#258) |
| Expiry (D-045) | 14-day listing for verified jobs without an official deadline | Released (#262) |
| Cleanup | Evidence-backed title/employer and deadline corrections | Applied 9 Dec (156 field changes, audited); tooling #263/#265/#267 |
| B | Neon compute savings, durable collection queue, monitoring split | Released (#264); savings not yet measurable (see Operations) |
| Phase 2 hotfix | Automatic publication follows source settings (D-046, #272); visitor counter batched, 3-hour database checks, Neon usage alert (#273); 3 normal scraper runs a day (#274); cPanel availability monitor | Released 10 Dec; seven-day measurement running |
| Phase 2 audit | Application-wide hardcoding register (`docs/HARDCODING-REGISTER.md`, 27 findings) | Accepted and merged 10 Dec (#271) |
| Phase 3 | See "Phase 3 plan" below. Configuration-driven job collection: reuse the source catalogue and database overrides, reusable platform adapters, consolidated source lists, remove source-specific rules from shared logic, URL-safety gate (DNS and redirects) before any administrator-configured URL, employer directory on the existing `Employer` model (migration needs approval). Also: Fursa leads located and verified at the employer's own advert; adaptive collection scheduling (hour-of-week activity bucket, weekly recommendation within 3 runs a day, fixed times as fallback) | Next (authorized direction) |
| C | Provider-independent Advertising Manager (below), including register items HC-01..03. Monetag switched off 3 Dec for security | Paused |
| D | AI-assisted extraction and verification: evidence-backed suggestions only, free tier, strict limits, no fabricated facts | Paused |
| E | Form quality, security and usability (below), plus HC-15, HC-25, HC-26 and an admin "Return to review" action on the existing moderation route | Paused |
| Housekeeping | Small PR when convenient: HC-13, HC-17, HC-20, HC-21, HC-22 | Not started |
| Audit | Comprehensive Founder Board, QA tester and ordinary-user audit (the earlier audit was preliminary, not product acceptance) | Paused (after Phase 3-5) |
| Figma | Final visual acceptance audit (no redesign) | Paused |

### Operations under monitoring (10 December 2026)

- Neon free plan: 100 compute-hours a month; at the limit the database is suspended until the next month. 33.04 used by 10 Dec 13:37 UTC; projected about 106 before the 10 Dec changes. Target about 80 a month. Daily usage check (`neon-usage.yml`) alerts at 80, 90 and a projected overrun once the owner adds `NEON_API_KEY`. Seven-day measurement running; no savings claimed yet. Paid plan only with separate approval.
- Scraper: 3 normal runs a day (06:30, 12:30, 19:30 Tanzania); the watchdog starts at most one catch-up per missed time. Measure freshness, successful runs, failures and catch-ups.
- Monitoring: GitHub watchdog (release, availability every 30 minutes, database pages every 3 hours) plus the cPanel availability monitor every 10 minutes (no database, one email on failure and one on recovery).
- Unresolved vacancies stay in review; unavailable adverts are not re-investigated without new evidence.

### Phase 3 plan - configuration-driven, inclusive job collection (started 10 December 2026)

Direction: D-047 (inclusive opportunity platform). One step per pull request, each tested and verified before the next. Migrations need separate approval.

| Step | Scope | Status |
|---|---|---|
| 3.1 | Shared URL-safety guard and host groups (`lib/url-safety.cjs`, HC-08/HC-09): DNS check pinned to the connection, every redirect re-checked, used by every reader of administrator or website URLs | Released 10 Dec (#277) |
| 3.2 | Source-ID special cases moved into per-source `collection` settings in the catalogue (HC-06): snapshot sources, legacy IDs, apply-route hosts, employer-website lookup, runner refusals | Released 10 Dec (#280) |
| 3.3 | Reusable recruitment-platform adapters, one per platform, configured per employer in the catalogue (HC-04, HC-05, HC-07). Slice 1: SmartRecruiters (Standard Bank moved onto it, same vacancy IDs) with a URL detector, released (#281). Slice 2: Workday (World Vision enabled, held for review, released #282; runner refused with HTTP 429, handled as a per-source refusal #284, collection not yet verified; Absa configured, disabled). Slice 3: Greenhouse (One Acre Fund Tanzania, held for review; not a snapshot source until a shared incomplete-snapshot signal exists). Lever: no Tanzania employer found on it (11 Dec 2026), not built. Next: the detector and platform choice in `/admin/sources`; catalogue clean-up | Slices 1-3 released (#281, #282/#284, #285); duplicate evidence, incomplete-run protection, employer-side reconciliation, categories and retired-copy archiving released (#286, #289, #290, #291); system acceptance matrix, shared closing corrections and admin platform selection in review as one release candidate (#293); catalogue clean-up next |
| 3.4 | Coverage of every work level: professional, entry-level, vocational, skilled, casual and no-formal-qualification (classification on existing categories and keywords, plus suitable verified sources) | Partially complete (owner): released #295; open until casual and no-formal-qualification vacancies reach job seekers. Work-level rules, per-run coverage report and vocational/skilled vocabulary in review; production coverage measured 16 Dec (casual and no-qualification thin; most such vacancies arrive as Fursa leads, so 3.5 is the main lever); new verified sources onboarded through /admin/sources with owner approval |
| 3.5 | Discovery leads (Fursa and others): keep discovery and verification notes out of vacancy descriptions; automatically look for the employer's own advert and fill missing facts before asking a person; reconsider existing leads with the improved checks; no administrator setting bypasses vacancy-level verification | Notes kept out of descriptions (#286 era). Slice 1 released (#297): Workday, Greenhouse and SmartRecruiters postings. Slice 2 in review: Oracle Recruiting Cloud postings and employer websites with structured adverts. Next by volume: PeopleHum, careers-page.com, SuccessFactors, Cornerstone, BrassRing |
| 3.5b | Informal application channels (WhatsApp, Gmail and similar): never proof of legitimacy on their own, never an automatic disqualification; proportionate checks and a safe review path so genuine small employers can be published | Planned |
| 3.6 | Employer directory on the existing `Employer` model (HC-10; migration needs approval) | Planned |
| 3.7 | Adaptive collection scheduling: hour-of-week activity buckets on the existing buffered counters, weekly recommendation within 3 scheduled runs a day, fixed times as fallback | Planned |

Designed for reuse by future opportunity types (scholarships, training, grants, financing, entrepreneurship, youth programmes) without building them now.

### Batch C - Provider-independent Advertising Manager (first release prepared, 21 Dec 2026; D-048)

Status: `/admin/ads` with AdSense, Monetag, Adsterra and image ads, four placements, per-ad and global switches, verification codes, ads.txt, CSP built from enabled ads, isolated frames for in-content network ads; hardcoded Monetag removed. Later: more networks only from their official integration documentation.

- One Advertising Manager, not hardcoded networks. Supports Monetag, Adsterra, AdSense (if approved later), other compatible networks, direct advertisers and internal Daraja promotions.
- Admins configure approved integrations, publisher IDs, zone IDs, ad codes, placements and activation without changing source code.
- Study each provider's official integration documentation before building it.
- No unrestricted JavaScript from admin settings: only validated, known integration types with validated IDs, loaded in isolation.
- Public-route allowlist (never sign-in, account, CV Builder, application forms, employer applicant tools, admin or other private pages; see `lib/sensitive-pages.js`), a switch per provider and one global kill switch.
- Reject intrusive or unsafe formats (pop-unders, redirects, push-notification service workers, full-page interstitials on application flows).
- No ad script may read candidate information, sign-in, private workspaces or sensitive forms.

### Batch E - Form quality, security and usability

Audit every form: sign-up/sign-in, candidate profile, CV Builder, employer registration and profile, post/edit vacancy, admin job editing, categories, sources and settings.

1. Date pickers for date fields.
2. Structured, searchable Tanzania region and district selection; remote and hybrid supported; precise address and map pin optional (no paid map service).
3. Numeric fields reject invalid input; whole numbers, money, percentages and ranges validated by meaning; salary minimum not above maximum.
4. Email, phone and URL validation; sensible length limits.
5. Required and optional fields clearly marked; clear inline messages; no duplicate submissions.
6. Every rule enforced on the server too (frontend validation is not a security control); authorization, injection, unsafe URLs and data integrity checked.
7. Shared form components consistent with Figma; keyboard, mobile, EN/SW, light/dark verified.
8. Correct behaviour after submission: forms close or reset, clear success and error messages, no double submits.

A genuine critical security issue found on the way is fixed first, outside this batch.

## Figma redesign: closed for launch (2 December 2026)

The launch-scope Figma redesign is complete and verified (see `PROGRESS.md`,
2 December 2026). From now on the interface is frozen (D-044): changes need a
real customer need, an accessibility or operational problem, or a measurable
commercial improvement.

Deferred to the post-launch release ("Phase 2" in the owner's plan), still on
the roadmap:

| Module | Figma frames | Needs before it can ship | Why it waits |
|---|---|---|---|
| Messages | UI 40-42, Desktop/Tablet · Messages | Conversation and message tables, employer-candidate permission rules, abuse reporting, notification email, a Neon restore point | New data about private conversations; must not delay the job marketplace launch |
| Community | UI 51-54, Desktop/Tablet · Community | Posts, comments and follows tables, moderation queue and rules, reporting, admin tools | Public user content needs moderation before it goes live |
| Freelancer | UI 90-92, Desktop · Freelancer overview / find work | Freelance project and proposal tables, client accounts, payments (Phase 5) | Part of Phase 4; depends on payments and trust rules |
| Saved-job closing reminders | My jobs reminder ("we remind you three days before") | Reminder email job and opt-in setting | Not built; the page shows the existing job-alert message instead of promising reminders |

Out of scope for the web release: phone-app splash and onboarding screens,
native location/notification permission screens and SMS code sign-in (Phase 7
native apps).

## Phase 0 - Security, privacy and production protection

Goal: establish a dependable baseline before expanding into more sensitive
candidate, employer, freelance, payment or AI workflows.

Deliverables:
- rotate credentials exposed during troubleshooting;
- secure server-side authentication/session boundaries;
- verify ownership/authorisation on every protected API;
- document data classification and privacy boundaries;
- private-by-default candidate/document storage design;
- safe upload type/size/signature checks and malware-scanning plan;
- rate limits and abuse controls for authentication and write endpoints;
- audit logging for privileged/admin changes;
- secrets kept out of source, logs, analytics and client bundles;
- reliable Neon backups/restore-point process;
- cPanel runtime/release health and rollback remain stable;
- incident-response and recovery procedure documented;
- security headers, redirect safety and SSRF protections preserved.

Exit gate: a focused security review finds no known critical path where an
unauthorised user can access another user's private data, documents or
privileged actions, and production can recover from a failed release without
unsafe database operations.

## Phase 1 - Reliable jobs and candidate acquisition

Goal: make the existing public jobs product boring, useful and reliable while
keeping discovery open.

Deliverables:
- cPanel scraper runner and cron are observable and recoverable;
- Neon connectivity and jobs API health are monitored;
- closed vacancies reliably move out of Open and into Expired;
- application CTAs reach the final official apply/login destination;
- malformed source metadata is normalised;
- release marker and rollback path are reliable;
- responsive real job-alert form using the existing authenticated alert system;
- accessible confirmation, pause and unsubscribe controls.

Exit gate: public jobs, detail pages, applications, alerts and scraper lifecycle
work for multiple consecutive production cycles without manual correction.

## Phase 2 - Candidate career workspace and CV Builder

Goal: make Daraja a useful career product even before employer/freelance scale.

Deliverables:
- candidate onboarding and structured career profile;
- contact/profile details with privacy controls;
- work experience;
- education;
- skills;
- projects and portfolio links;
- certifications;
- languages;
- optional references;
- saved jobs and application history;
- preferences for categories, locations and work arrangements;
- standard CV Builder using candidate-approved structured facts;
- multiple CV versions (Master plus role/industry/job-specific versions);
- ATS-friendly layouts/templates;
- PDF export;
- private document/file management;
- authenticated/signed employer access only through allowed workflows;
- candidate data export/deletion support appropriate to platform policy.

AI CV Builder slice:
- rewrite candidate-provided text for clarity;
- strengthen experience bullet wording without changing facts;
- suggest summaries/objectives;
- identify likely ATS gaps;
- suggest skills only when supported by candidate-provided evidence;
- tailor a CV version to a selected vacancy;
- cover-letter drafting from approved facts;
- preview and explicit approval before any generated change is saved.

AI may never invent employers, dates, qualifications, certificates,
achievements or skills.

Exit gate: a candidate can create a structured career identity, build/export a
CV, safely create an AI-assisted tailored CV version, discover jobs, save/alert
and apply/track where Daraja owns the application flow.

## Phase 3 - Employer ATS SaaS

Goal: make verified employers able to manage hiring on Daraja without exposing
candidate data beyond permitted workflows.

Deliverables:
- employer onboarding and verification;
- vacancy create/edit/pause/archive workflow;
- applicant inbox, status changes and notes;
- shortlist pipeline;
- employer access to candidate CVs only through candidate consent/application
  or an explicitly consented talent pool;
- candidate search only for discoverable talent;
- employer team/permission design;
- hiring analytics and subscription feature boundaries;
- durable audit records for verification/moderation/privileged actions.

AI slice:
- structured vacancy drafting;
- skill/screening-question suggestions;
- explainable candidate relevance assistance, never autonomous rejection.

Exit gate: a verified employer can publish and manage a hiring pipeline end to
end with auditable permissions and no unrestricted access to private candidate
records.

## Phase 4 - Freelance marketplace foundation

Goal: support paid project/service work without overloading the Jobs model.

Deliverables:
- multi-capability identity design;
- freelancer profile, skills, portfolio and availability;
- service listings and Basic/Standard/Premium-style packages;
- client project briefs;
- freelancer proposals;
- private messaging/conversation boundary;
- contract and milestone domain models;
- deliverable/revision/completion state;
- private project/deliverable file handling;
- bilateral reviews and report flow;
- spam/scam/impersonation controls.

AI slice:
- service-page drafting;
- project brief generation;
- proposal assistance;
- semantic matching between clients and freelancers.

Exit gate: marketplace flows are fully testable in sandbox mode without moving
real money, and private messages/files cannot be accessed across accounts.

## Phase 5 - Payments and marketplace transactions

Goal: enable safe regional monetisation through licensed providers.

Deliverables:
- provider abstraction;
- integer/decimal-safe money model with currency;
- TZS first, then regional currency support;
- mobile-money/card compatible checkout;
- hosted/tokenised flows that minimise card-data scope;
- verified idempotent webhooks;
- subscription billing lifecycle;
- freelance order/milestone payment states;
- refund/cancellation/dispute operational model;
- reconciliable provider references and audit logs.

Do not claim escrow or payment protection unless the legal/provider arrangement
actually supports it.

Exit gate: sandbox transactions, callbacks, retries and reconciliation pass
before any real-customer activation.

## Phase 6 - AI work engine

Goal: make AI a reusable platform capability instead of disconnected features.

The CV Builder AI slice should already exist by this phase. This phase expands
AI across the rest of Daraja.

Deliverables:
- provider-independent AI gateway;
- structured outputs and schema validation;
- prompt/version tracking;
- evaluation datasets for East African job/talent terminology;
- Swahili/English support evaluation;
- semantic search and matching;
- user-visible explanation/review controls;
- cost, latency and failure fallbacks;
- data minimisation and provider privacy controls;
- prompt-injection resistance for CVs, job descriptions and messages;
- no consequential action directly authorised by model output.

Exit gate: critical workflows remain functional with AI disabled, and AI quality
is measured rather than assumed.

## Phase 7 - Native mobile applications

Goal: ship iOS and Android as clients of the same protected Daraja backend/API.

Deliverables:
- stable mobile-oriented API contracts;
- secure session/token strategy with platform-secure storage;
- Jobs, CV/career profile, applications, alerts and messages in mobile UX;
- push notifications with privacy-safe payloads;
- no embedded private provider/server credentials;
- shared records across web, iOS and Android;
- App Store and Google Play compliance/readiness review.

Exit gate: mobile clients do not require duplicate business logic or duplicate
user data and can revoke sessions centrally.

## Phase 8 - Regional expansion and platform depth

Potential work after Tanzania product-market fit:
- Kenya, Uganda and Rwanda country/location taxonomies;
- regional employer verification;
- additional payment rails/currencies;
- assessments and verified skills;
- agencies and team freelancing;
- promoted listings/services with transparent labelling;
- premium employer sourcing and talent pools;
- career learning/coaching partnerships;
- regional analytics and labour-market insights.

## Always-on requirements

Every phase includes:
- security/privacy review against `SECURITY.md`;
- accessibility and responsive/mobile-first design;
- SEO/public discovery where appropriate;
- source/provider observability;
- tests and production verification;
- documentation updates;
- no destructive production data operations without explicit review;
- no sensitive user/provider data in logs, analytics or PR evidence.
