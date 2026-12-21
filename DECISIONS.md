# Daraja durable decisions

This log records decisions that future models must preserve unless a later entry
explicitly supersedes them. Add short entries when a change alters product or
architecture boundaries.

## D-001 - Daraja is a work marketplace SaaS

**Status:** accepted

Daraja is not only a job board. The product combines formal jobs, candidate
career tooling, employer hiring SaaS, freelance services/projects, regional
payments readiness and AI-assisted work matching.

Tanzania is the first market; the design target is East Africa.

## D-002 - Public job discovery stays open

**Status:** accepted

Users do not need an account to browse/search jobs or open public vacancy detail
pages. Authentication is required only for personalised/protected actions such
as saved jobs, managed applications, alerts, employer tools and marketplace
transactions.

## D-003 - Closed jobs belong in Expired

**Status:** accepted

An inactive/closed or past-deadline vacancy must not appear in Open jobs. Source
removal from an authoritative snapshot may archive a vacancy reversibly rather
than deleting it.

## D-004 - Apply means apply

**Status:** accepted

For external vacancies, the Apply action should lead to the final safe official
application/login CTA where that target can be resolved. It should not knowingly
send the user to another generic employer/institution description page.

## D-005 - Freelance work gets its own domain model

**Status:** accepted

Do not convert the existing `Job` table into a catch-all marketplace object.
Freelance services, projects, proposals, contracts, milestones, deliverables and
reviews require explicit models/workflows.

Daraja should support both service-first catalogue buying and project-first
proposal/hiring journeys.

## D-006 - Multi-capability identity is the target

**Status:** accepted, future migration required

A person may be a candidate, freelancer and buyer/client at the same time. The
current single `User.role` implementation is transitional. Future identity work
should support multiple capabilities without duplicating accounts.

No immediate production schema migration is authorised by this decision alone.

## D-007 - AI is assistive, optional and reviewable

**Status:** accepted

AI may support natural-language search, matching, drafting, recommendations,
quality checks and moderation triage. Core workflows must work when AI is
disabled/unavailable.

AI must not autonomously reject candidates, suspend users, resolve disputes,
move money or make other consequential final decisions.

## D-008 - Production topology

**Status:** accepted

Use:
- cPanel for production Next.js runtime, scraper execution, cron and logs;
- Neon PostgreSQL for production data;
- GitHub for canonical source/review/testing;
- Vercel for preview and independent build validation.

Moving production PostgreSQL into shared cPanel is not part of routine platform
work and requires a separate migration decision.

## D-009 - Production data safety

**Status:** accepted

Routine work is additive/reversible. No destructive Prisma migration, database
reset, `db push`, truncation or production-data deletion is allowed without a
specific reviewed plan, fresh restore point and explicit approval.

## D-010 - Marketplace money must be accounting-safe

**Status:** accepted

Future order/contract/milestone money must not use floating-point arithmetic.
Use integer minor units or an appropriate decimal-safe database type with an
explicit currency. Existing legacy payment fields can be migrated separately.

Daraja must not claim regulated escrow/payment protection without an actual
licensed provider/legal structure.

## D-011 - Regional product requirements are first-class

**Status:** accepted

New systems should be designed for mobile-first East African usage, Swahili and
English readiness, regional location taxonomies, local employer trust patterns,
mobile-money compatibility and multiple regional currencies.

## D-012 - Multi-model collaboration is repository-driven

**Status:** accepted

Important project context must live in repository Markdown, PRs and tests rather
than only in chat history. `AGENTS.md`, `SECURITY.md`, `PRODUCT.md`,
`ARCHITECTURE.md`, `ROADMAP.md`, `WORKSTREAMS.md`, `DECISIONS.md` and
`PROGRESS.md` are the shared coordination set.

## D-013 - Security and privacy precede marketplace expansion

**Status:** accepted

Daraja handles sensitive career and identity data. Security, privacy, trust,
backup/recovery, secret management, file protection and authorisation are
platform prerequisites, not a final polish phase.

No freelance, messaging, payment or broad AI feature may bypass the boundaries
in `SECURITY.md` merely to ship faster.

## D-014 - CV Builder is a first-class candidate product

**Status:** accepted

Daraja must provide a structured CV Builder, not only a CV upload field.
Candidate-approved structured career facts are the source of truth. The product
should support multiple CV versions and ATS-friendly export.

CVs and supporting candidate documents are private by default. Storage/access
must evolve toward private object storage with authenticated or short-lived
signed access rather than permanent public URLs.

The current `CandidateDocument.url` field is transitional and does not grant
permission to expose candidate documents publicly.

## D-015 - AI CV Builder may improve wording but not invent facts

**Status:** accepted

The AI CV Builder may rewrite candidate-provided text, suggest summaries,
identify likely ATS gaps, tailor a CV to a vacancy and draft cover letters from
approved facts.

It must not invent employers, dates, qualifications, certificates,
achievements or skills. Generated changes are suggestions until the candidate
previews and explicitly approves them.

AI output must remain distinguishable from verified/candidate-supplied facts.

## D-016 - Web and future mobile apps share one backend source of truth

**Status:** accepted

Future iOS and Android applications are clients of the same protected Daraja
backend/API and database. They must not create parallel user/job/CV/payment
systems or embed private server/provider credentials.

A saved job, CV version, application, message or contract should represent the
same backend record regardless of web or mobile client.

## D-017 - Job coverage optimises for genuine and current, not raw volume

**Status:** accepted

Daraja's target is near-complete coverage of publicly advertised, verifiable
Tanzania vacancies. It must not claim literal coverage of every job that exists,
because some roles are private, closed-group, offline, behind restricted systems
or otherwise unavailable for lawful automated collection.

A smaller set of genuine current vacancies is preferable to a larger catalogue
containing stale, fake, duplicated or unverifiable records.

## D-018 - Job acquisition is source-registry driven and API/feed first

**Status:** accepted

The scraper should evolve into a source acquisition platform driven by a source
registry. Prefer official APIs, public ATS feeds, RSS/XML, job sitemaps and
`JobPosting` structured data before HTML/PDF scraping. Headless browser collection
is a fallback.

Authoritative employer universes should be seeded from official sources such as
PSRS/Ajira, Bank of Tanzania licensed institutions, TCRA licensed providers, TCU
recognised universities and the Tanzania NGO information system where useful.

No production schema migration is authorised by this decision alone.

## D-019 - Aggregators are discovery sensors unless explicitly approved

**Status:** accepted

Secondary job boards may reveal missing employers and vacancies, but they do not
become the canonical source by default. Daraja should resolve a discovered
vacancy to the employer, public body, ATS or verified recruitment agency whenever
possible.

Do not copy a third-party description wholesale merely because it is publicly
visible. Source terms, crawl restrictions, licensing/copyright and attribution
must be reviewed per source. A disclaimer is not permission to republish.

## D-020 - 99% automation includes an exception review queue

**Status:** accepted

Daraja should automate polling, extraction, validation, normalisation,
deduplication, category mapping, lifecycle, source health, indexing and candidate
alerts. Human review remains mandatory for the exceptional cases where publisher
identity, fraud, legal/terms status, unsafe application destinations, ambiguous
duplicates, takedowns or material parser changes cannot be resolved safely.

AI may assist anomaly detection and classification but cannot convert an
unverified source into a verified vacancy by itself.

`docs/JOB-SOURCE-POLICY.md` is the operational policy for these decisions.

## D-021 - Every implementation task starts from repository context

**Status:** accepted

Models and contributors must not begin implementation from prompt/chat memory
alone. Every task starts at `docs/START-HERE.md`, then reads the relevant project,
security, architecture, decision, progress and domain documentation before
inspecting the code that currently owns the behavior.

The mandatory work loop is:

**Read -> Understand -> Plan -> Edit existing implementation -> Test -> Clean up -> Update docs/progress -> Hand off.**

Handoff state must be durable enough that another model can continue without the
previous conversation.

## D-022 - Daraja uses modify-first, clean-replacement engineering

**Status:** accepted

The normal solution to an implementation problem is to correct or cleanly
refactor the code that already owns that responsibility. Do not accumulate
`V2`, `New*`, parallel routes, duplicate helpers/services, wrapper patches,
commented-out replacements or permanent fallback paths merely to avoid editing
existing code.

New files are appropriate only for genuinely new responsibilities or deliberate
module refactors. When an implementation is moved or replaced, obsolete code is
removed in the same change when safe so there remains one clear source of truth.

Temporary compatibility code is permitted only for a documented staged
migration or bounded production emergency and must have an explicit removal
condition.

## D-023 - Account deletion means erasure, not deactivation

**Status:** accepted

A signed-in user may permanently delete their Daraja account without contacting
support. The canonical erasure workflow removes authentication/session material,
private account profiles, alerts, saved jobs, Daraja-managed candidate
applications and eligible private candidate files. It must never be implemented
as an `active=false` flag while retaining the same personal account data.

Public employer vacancy records may remain because they are public business
records, but account ownership and moderator/submission pointers must be removed.
Legacy payment/subscription history and security/audit evidence may remain only
as the minimum operational record with the active Daraja account identifier
replaced by an opaque deletion reference. Name, email, authentication material
and an active account lookup must not be retained for that purpose.

A sole administrator must first establish another administrator before deleting
the last admin account. Future schema additions containing user-owned or private
data are incomplete until the account-erasure owner explicitly handles them.
Private-file erasure must participate in failure/rollback handling rather than
silently leaving an accessible document behind.


## D-024 - Licensed templates inform flow, not Daraja ownership

**Status:** accepted

Licensed interface templates may be used as references for information
hierarchy, interaction patterns, responsive composition and workflow depth.

They do not replace Daraja's product or technical ownership. Daraja keeps its
own brand, typography, colours, copy, routes, Next.js architecture, APIs,
security/privacy boundaries and business logic.

Do not import a template framework, routing stack, design system, demo data,
stock imagery or branding wholesale merely to make Daraja look like the
reference. Adapt the useful pattern into the existing implementation and remove
obsolete Daraja UI in the same change when a clean replacement is made.

The current Jobtex package is therefore a licensed layout/UX reference, not a
second frontend or a new application stack.


## D-025 - Daraja uses one canonical application typeface

**Status:** accepted, updated 18 November 2026

Daraja UI work must preserve one shared application-wide type system rather
than allowing individual pages or licensed references to introduce their own
fonts.

The canonical Ajira web typefaces are **Inter** (body text, controls, labels)
and **Plus Jakarta Sans** (headings h1-h6), matching the approved Figma design
("Daraja - UI/UX Design"). Both are loaded once through `next/font/google` in
the root layout and exposed through the shared `--font-daraja` (Inter) and
`--font-display` (Plus Jakarta Sans) design tokens. Poppins was retired on
18 November 2026 because it reads poorly at small app sizes.

All public, candidate, employer, freelancer, admin and authentication surfaces
inherit these tokens. Arial/Helvetica remain fallback fonts only. Licensed
templates may influence layout and interaction, but they must not
replace or override Daraja typography page by page. The CV Builder paper
preview is the only exception: it renders the candidate's chosen ATS-safe CV
font.

## D-026 - Daraja UI uses shared tokens and primitives

**Status:** accepted

Daraja's visual system is centralized before additional product surfaces are
added.

The single design-token source is `styles/tokens.css`. Typography, brand
colours, spacing, radii, elevation, layout widths and shared workspace values
must come from those tokens rather than being redefined page by page.

Repeated interface structure belongs in `components/ui/`. The initial shared
primitives are:

- `PageHero`
- `WorkspaceShell`
- `SurfaceCard`
- `WorkspaceTabs`

Candidate, employer, admin and authentication surfaces compose these primitives
instead of owning duplicate hero, shell, card and tab implementations.

Page-specific CSS remains appropriate only for genuinely page-specific layout
or workflow presentation. Refactors must preserve routes, permissions, forms,
privacy/security boundaries and business logic.


## D-027 - Mobile navigation uses a Daraja-owned floating bottom dock

**Status:** accepted

On mobile web surfaces, Daraja uses one shared floating bottom navigation dock
as the single primary navigation owner rather than duplicating the desktop
hamburger menu.

The dock is inspired by modern iOS navigation behaviour and the licensed Jobko
mobile reference, but it is implemented entirely inside Daraja using the shared Poppins font,
Daraja brand tokens, existing routes and the shared UI system.

The mobile bottom dock owns primary destinations only: Home, Jobs, Internships
and More. Candidate account controls do not live in the dock.

Notifications and Profile are icon-only actions in the mobile header at the
top-right: a bell icon for `/account/notifications` and a user icon for
`/account/profile`. The More sheet owns secondary public destinations,
candidate utilities such as Job Alerts/Privacy, WhatsApp and the feature-gated
employer entry point.

The shared dock also owns mobile navigation on admin, employer, post-job and
authentication routes, using the existing role-aware destination when the user
has a protected role. The mobile header may show the Daraja brand plus approved
context actions such as notification/profile icons, but it must not expose a
second hamburger/primary menu. Candidate/employer workspace tab bars are
desktop/tablet navigation and are hidden at phone widths so they do not compete
with the dock.

Template-only features such as messages or application tracking must not appear
until Daraja owns the corresponding backend/product capability.


## D-028 - Candidate profile and notification slots are real product surfaces

**Status:** accepted

The mobile dock reserves separate candidate destinations for Profile and
Notifications.

Profile uses the existing authenticated candidate profile API and private
`JobSeeker` record. It is not a decorative placeholder.

Notifications has its own authenticated account route and bell entry point, but
Daraja does not fabricate unread badges or fake notification items before a
persisted notification backend exists. The shared mobile dock accepts a future
`notificationCount` value and only renders a badge when the count is greater
than zero.

Email job alerts remain a separate preference surface under Job Alerts. They
must not be relabelled as in-app notifications.

Candidate career and employer feature flags remain centralized and continue to
control which product entry points are exposed.

## D-029 - Job cards show stated facts only

**Status:** accepted

Job card chips (experience, job type, openings, salary) come only from what the
source vacancy states. Ingestion never fills them with defaults, and the card
hides a chip whose value is missing. Category is used for discovery (filters,
alerts, detail page) rather than as a card chip, keeping the card to the facts a
candidate uses to decide whether to open a vacancy.

## D-030 - Scraped vacancies earn automatic publication per source

**Status:** accepted

Automatic publication is a per-source approval recorded in the source catalog
(`publishPolicy.autoPublish`), not a default. New or unproven sources publish
through human review. Vacancies that ask candidates to pay are blocked at
ingestion regardless of source. When several sources list the same vacancy,
one record is kept and the source-precedence order in
`docs/JOB-SOURCE-POLICY.md` decides which source is canonical. Automated
ingestion never overrides a moderation decision made by an administrator.


### Candidate account home

The user/profile icon opens `/account`, which is the canonical candidate account home. The page follows a compact profile-and-action-list pattern rather than a dashboard hero. Detailed profile editing stays at `/account/profile`, career tools stay under `/account/career`, and privacy/alerts/notifications keep their existing dedicated routes. The account hub must show only real account state and working destinations.

## D-031 - Daraja configuration is centralized; external destinations are discovered

**Status:** accepted

Daraja hardcodes product policy and security boundaries, not changeable source
destinations or duplicated public-site identity values.

Daraja-owned public settings such as the canonical site origin, shared channel
links and cookie scope have one environment-backed source of truth. Page,
component, metadata, sharing and notification code consume that shared
configuration instead of repeating literals.

External recruitment sources keep their stable entry points and allowlisted
hosts in the source registry/adapters. Application destinations are discovered
from the live official source, validated, followed through a bounded
Apply/Login/Register chain and stored as current source data. A path that merely
looks like an application path is not trusted without a working live response.

Runtime Apply handling may re-resolve a trusted stored destination when the
source controls that host. This lets source sites change login or application
routes without requiring a Daraja code release.

Internal Daraja routes, permissions, security checks, feature gates and product
workflow rules remain code-owned. "Dynamic" does not mean allowing remote sites
to control Daraja navigation, authorization or executable behaviour.

New work must modify the existing shared configuration or source registry rather
than adding page-specific constants, duplicate source URLs, duplicate channel
links or source-specific redirect patches.


## D-032 - Monetag runs alongside AdSense with non-pop-under formats only

**Status:** accepted

Ajira (`ajira.daraja.co.tz`, Monetag site 3521615) is monetized with Monetag in
addition to Google AdSense. Only AdSense-compatible formats are used: In-Page
Push and Vignette banner. Onclick/Popunder and MultiTag (which bundles Onclick)
must not be added, because AdSense does not allow Google ads on sites that
trigger pop-unders.

Monetag scripts load through `PrivacyControls` for every visitor, whether or
not they accept the privacy banner, because Monetag revenue pays for free
vacancy posting (owner decision, 8 October 2026). Google Analytics and AdSense
still load only after the visitor accepts. The privacy policy states this. Zone IDs live in `app/layout.js` with
`NEXT_PUBLIC_MONETAG_*` environment overrides. `public/sw.js` and the
`monetag` meta tag are required for site verification and must stay in place.

The CSP allows only the named Monetag domains (`nap5k.com`, `n6wxm.com`,
`3nbf4.com`) in `script-src`, `connect-src` and `frame-src`. If Monetag
changes domains and ads stop rendering, add the specific new domain rather
than opening the policy to all HTTPS origins.

**Update 12 October 2026 (owner decision):** AdSense rejected the first
application with "Meet AdSense program policies". Monetag is paused until
AdSense approves the site, because the Vignette is a full-screen interstitial
that can count against approval. `app/layout.js` only passes Monetag zones when
`NEXT_PUBLIC_MONETAG_ENABLED=true`; set it in the cPanel Node.js environment and
rebuild to switch Monetag back on after approval. The `monetag` meta tag and
`public/sw.js` stay in place.

## D-033 - Owner account is always admin; each role has its own dashboard

Owner decision, 21 October 2026. The owner sign-in email (`admin@daraja.co.tz`,
overridable with `DARAJA_OWNER_EMAILS`) is granted the ADMIN role on its next
session, once, with an `OWNER_ADMIN_GRANTED` audit event. Email ownership is
proven by the sign-in itself. Every other role change is made by an
administrator from `/admin` ("Users and roles") through
`app/api/admin/users/[id]`, audited as `USER_ROLE_CHANGED`; administrators
cannot change their own role and the owner account cannot be demoted.

`/admin` (vacancy moderation and user roles) no longer depends on
`EMPLOYER_PORTAL_ENABLED`; only the employer verification queue and employer
tabs do. After sign-in, `/account` sends admins to `/admin` and employers to
`/employer` (when the employer portal is on); candidates stay on `/account`.
Role rules live in `lib/platform-roles.js`.

## D-034 - Email + password accounts beside Google; admin dashboard with CRUD

Owner decision, 21 October 2026. Sign-in offers email + password and Google;
the one-time email-link (Resend provider) sign-in is retired. Password accounts
are scrypt-hashed (`lib/password-crypto.js`), must confirm their email before
signing in, and reset by emailed one-time links stored hashed in
`VerificationToken`. Password sign-in creates the same revocable database
Session row and Auth.js cookie (`lib/password-auth.js`), so sessions stay
`strategy: "database"`. Google may join an existing account with the same
email; an unconfirmed password sign-up is taken over (password cleared).
Sign-up offers Candidate or Employer (employer only when the employer portal is
on); nobody can sign up as an admin.

`/admin` is a sidebar dashboard (Overview, Jobs, Users, Employers, Categories,
Sources). Every page calls `requireAdminPage()`; every write is admin-only,
same-origin, throttled and audited. Admin job edits set `Job.adminEditedAt` and
the scraper never overwrites those jobs. Jobs with Daraja applications cannot be
deleted (archive instead). User deletion reuses `eraseAccount`. Suspension
(`User.suspendedAt`) signs the user out and blocks both sign-in paths. Source
on/off switches live in `ScraperSourceSetting` and only apply to sources with an
adapter. Categories stay a code-controlled catalogue; admins move jobs between
them.

## D-035 - Admin manages sources, categories, settings and review rules from the dashboard

Owner decision, 22 October 2026. Nothing an administrator needs to change day to
day is hard-coded any more; existing owners were edited, no parallel files.

- Sources: admins add, edit, test, switch on/off, set "publish automatically" and
  remove (soft delete) job websites at `/admin/sources`. New websites use the
  configurable `verified-agency` adapter, must be public https, start switched
  off, and are stored in `ScraperSourceSetting` (merged over the catalogue JSON).
  Sources without an adapter can never be switched on.
- Categories: the `Category` table (seeded with the 21 built-in categories, stable
  slugs) is the live list for search, home, alerts, employer and admin forms and
  the scraper classifier. Admins add, rename (cascades to jobs and alert
  subscriptions), reorder, hide and delete (jobs move to another category). The
  fallback category cannot be hidden or deleted. Code list is only the fallback.
- Site settings (`SiteSetting` table, `/admin/settings`): employer portal, CV
  tools, Monetag ads, account email sender, and review phrases. Environment
  variables remain the default; secrets (API keys, database, auth) are never
  editable or shown.
- Review rules: admin "block" phrases reject scraped vacancies; "hold" phrases
  send them to review. Built-in fee/fraud rules always run first. Verified
  employers can be marked "trusted" (`Employer.autoPublish`) to publish without
  review. Jobs support bulk publish / archive / reject.
- Mobile: admin sidebar becomes a drawer, tables stack as cards, row actions
  collapse into a menu; public privacy banner is one line on phones and job
  details drop the rows that repeat the header.

Migration `20261022090000_dynamic_admin_sources_categories_settings` is additive.

## D-036 - Paid featured jobs and Monetag while AdSense is declined

**Status:** accepted (owner decision, 10 November 2026)

Google AdSense declined `daraja.co.tz` twice (10 October and 10 November 2026)
with only the generic "meet AdSense Program Policies" reason. Revenue now comes
from two sources that do not depend on AdSense approval:

- **Paid featured jobs.** `/advertise` sells one package: a vacancy post on the
  DARAJA WhatsApp Channel plus a Featured listing on Ajira. Price (default
  TZS 30,000), featured period (default 14 days), bookings WhatsApp number and
  M-Pesa Lipa Namba are admin settings (`promo.*`), not code. Payment is manual:
  the admin confirms payment, then sets "Featured until" on the job form.
  `Job.featuredUntil` (additive column) ends the badge automatically in the
  scraper lifecycle run (`expireFeaturedJobs`). The free pilot copy is retired.
- **Monetag** (D-032 formats only: In-Page Push and Vignette, never
  pop-unders) is the active ad network, toggled in `/admin/settings`.

Candidates are never charged. A future AdSense application should pause the
Vignette during review and address unoriginal aggregated job text first.


## D-037 - Suspended employers cannot undo the suspension; admins post from /admin

**Status:** accepted (13 November 2026)

An employer whose verification status is `SUSPENDED` keeps its record and can
see Daraja's note in `/employer`, but cannot re-post its company profile (which
would reset the status to `PENDING`), create vacancies or resubmit vacancies.
Only an administrator lifts a suspension. The rule lives in
`isSuspendedEmployer` (`lib/employer-access.js`) and is enforced by the
employer profile and vacancy APIs; the pages only mirror it.

Administrators never need an employer profile: "Post a Job" leads them to
`/admin/jobs/new` (`postJobHref` in `lib/platform-roles.js`), and `/employer`
shows them admin shortcuts instead of the employer profile form.


## D-038 - One dashboard frame for every signed-in role, with role menus

**Status:** accepted (owner request, 13-16 November 2026)

Admins, employers and candidates share one dashboard frame
(`components/dashboard/DashboardShell.js`, mounted by the `/admin`,
`/employer`, `/post-job` and `/account` layouts through `DashboardFrame`): a
navy sidebar with the role's menu, Settings, Help and Sign out, a top bar with
search, notifications (candidates) and the signed-in name, and the page area,
in the Daraja brand colours and Poppins. Pages build their content from the
shared kit in `components/dashboard/DashboardUi.js`.

- **One menu owner.** Each role's menu lives only in
  `lib/dashboard-navigation.js` (`dashboardMenu`, `secondaryMenuSections`,
  `activeMenuHref`). The desktop sidebar shows all of it; on phones the dock
  shows the everyday tasks and `secondaryMenuSections` lists the rest once,
  so nothing appears twice. Employers use the candidate menu while the
  employer portal is off, matching `roleHome()`.
- **Phones: one interaction rule.** Every dock tab goes straight to a page;
  only More opens a menu (a bottom sheet, never shown on desktop). Candidates:
  Discover, My jobs, CV (the CV Builder), Profile (`/account/profile`). Employers:
  Overview, Vacancies, Post job (a solid navy action button, so it never looks
  like the teal "you are here" state), Account (`/employer/profile`). Admins:
  Overview, Jobs, Employers (pending-review badges from
  `getAdminQueueCounts`), More. Visitors: Home, Jobs, Freelance, More. Profile and
  Account pages follow the Makarya reference: a centred identity block, a
  gear menu with Edit and Account settings, and for candidates Experience,
  Skills and CVs tabs drawn from their own CVs. Account settings is a short
  list ending with Sign out; the admin More sheet lists Post a job and
  Users, then rarely used tools as compact links, and ends with Sign out. The
  visitors' More offers Sign in / Create account and says job alerts need a
  free account. Menu labels use normal weight; semibold marks titles and the
  current item only. No Applicants tab until employers have Daraja-managed
  applications. The phone header no longer repeats the account icon:
  visitors get a Sign in icon, candidates keep the notifications bell (this
  updates the D-027 and D-028 header icons).
- **Retired.** The sidebar hides at the dock's 760px breakpoint. This
  supersedes the D-035 admin drawer and the per-role tab bars:
  `WorkspaceTabs`, `CandidateAccountTabs`, `EmployerPortalTabs` and
  `AdminShell` are removed (D-026 primitives `PageHero`, `WorkspaceShell` and
  `SurfaceCard` remain for public pages).
- **Candidates:** `/account` is the dashboard (the old `/account/career` page
  redirects there), plus My jobs at `/account/jobs` (Saved, Applied and Closed
  tabs with search; the old Saved jobs and Applications pages redirect there;
  job pages have a Save button) and `/account/settings` for every role. The
  promo card offers the free CV Builder; candidates are never charged (D-036).
- **Employers:** `/employer` overview, `/employer/vacancies` (edit and send
  again a draft, in-review or not-approved vacancy, or close any open one) and
  `/employer/profile`. A published vacancy whose closing date has passed shows
  as Closed, as on the public board. Live vacancies still change only through
  an administrator. The promo card links to `/advertise` and is hidden while
  the employer is suspended. Admins without an employer profile who open
  `/employer` go to `/admin` (replaces the D-037 shortcut panel).
- **Not yet:** Apply on Daraja, the employer applicant list, interviews and
  messages need new database tables. They stay out of the menus until those
  tables and their privacy rules exist (D-027, D-028).

## D-039 - Design system follows the Figma file; dark mode is Apple-style

**Status:** accepted, 18 November 2026

The owner-approved Figma file "Daraja - UI/UX Design" is the visual source of
truth for Ajira, Daraja CV and the coming freelancer, community and messaging
screens (phone, tablet and desktop, with clickable prototypes and user flows).

- **Icons:** Google Material Symbols (Outlined, weight 400) only, through
  `components/ui/NavIcon.js` and `components/CategoryIcon.js`. No other icon
  sets or hand-drawn SVG icons.
- **Fonts:** Inter + Plus Jakarta Sans (D-025).
- **Colours:** components use the tokens in `styles/tokens.css`, never raw hex
  values. Status colours have `-bg` and `-border` tokens; link text uses
  `--color-link`; `--color-navy` is for surfaces, not text.
- **Dark mode:** Apple-style. True black page, flat grey surfaces (#1C1C1E,
  #2C2C2E) without borders or shadows, white/grey text, Daraja teal kept for
  filled buttons and a calm teal (#3DAE9A) for links. It follows the device
  unless the person chooses Light or Dark (header button or Account settings);
  the choice is kept in `localStorage` (`daraja-theme`) and applied before
  paint by the inline script in `app/layout.js`. CV paper and other documents
  stay white.
- **Language:** the app will be bilingual (English and Kiswahili) with an
  EN | SW switch in every header; translation work is a separate step.
- **Explore first:** visitors browse jobs, freelance work and the community
  without an account; sign-in is asked for only at save, apply, alerts,
  posting, proposals and messaging, with a "Not now" option.


## D-040 - Figma screens that need a missing backend wait for that backend

**Status:** superseded by D-042 (27 November 2026)

Following D-039, public discovery (Home, Jobs, Job detail) follows the Figma
Desktop · Discover (guest), Job list and Job detail frames. Figma elements that
depend on capabilities Daraja does not own yet (match scores, nearby jobs,
employer reviews) are not shown as decoration; they ship with their backend.
Job facts stay stated-only (D-029). Employers without media show an initials
badge rather than a generic Daraja icon.


## D-041 - Sign-in screens follow the owner's standing rules

**Status:** accepted (owner rule for all projects, applied 27 November 2026)

Every sign-in and sign-up screen: no Sign in/Sign up tabs; Google and Apple
as full-width buttons first; email as a "Continue with email" button with no
visible fields by default; no cheesy copy such as "Welcome back 👋"; real
Daraja brand artwork rather than generic gradients; Privacy and Terms links at
the bottom; and a "Last used" badge on the last sign-in method (stored on the
device only). Social buttons have one owner, `components/auth/ProviderButton.js`.


## D-042 - The Figma file is the product spec; missing backends get built

**Status:** accepted (owner decision, 27 November 2026; replaces D-040)

The owner confirmed that everything in the Figma file "Daraja — UI/UX Design"
is the new update. A Figma element that needs data Daraja does not have yet is
built with its backend instead of being left out. First case: job page views
(`JobViewDay`, one row per job per Tanzania day, counted once per browser per
job per day by `components/JobViewBeacon.js`, bots skipped, nothing stored
about the visitor) feed the employer "Views this week" card, the Views column
and the vacancy list. Facts stay stated-only (D-029) and publishing an imported
or employer vacancy still needs the editor's source check: the admin "Approve"
button opens that check instead of skipping it.


## D-043 - Apply with Daraja CV: Daraja-posted jobs, free extras for now

**Status:** accepted (owner decision, 27 November 2026)

Figma's Apply sheet lets a candidate send one of their Daraja CVs, see how it
fits the job, and add a cover letter. The owner chose:

- **Which jobs:** only vacancies employers post on Daraja (`Job.employerId`).
  Imported jobs keep their official application route; Daraja never emails
  CVs to employers who did not sign up.
- **Charging:** free now, paid later. Figma prices (tailored CV TSh 15,000,
  cover letter TSh 5,000) are admin settings (`candidate.*`) behind the
  "Charge for CV tailoring and cover letters" switch, which stays off until
  mobile-money payments are connected. While on without payments, the paid
  options show "payment coming soon" and cannot be used. This narrows D-036's
  "candidates are never charged" to "not until the owner switches it on".

An application stores the CV exactly as sent (`cvSnapshot`) and its scores at
that moment; later edits or deleting the CV do not change it. Employers see
applicants only for their own vacancies (`/employer/vacancies/[id]/applicants`)
and set a status the candidate sees in My jobs; only the candidate withdraws.


## D-044 - Redesign closed; design freeze; Messages, Community and Freelancer after launch

**Status:** accepted (owner decision, 2 December 2026)

The launch-scope Figma redesign is verified and closed. Community, Messages
and Freelancer move to the post-launch release and stay on the roadmap (see
`ROADMAP.md`); their Figma frames are not shown as working features before
their backends exist. Phone-app splash screens, native permission screens and
SMS sign-in are outside the web release. Future interface changes must answer
a real customer need, an accessibility or operational problem, or a measurable
commercial improvement. Where Figma conflicts with accessibility (text
contrast) or a standing owner rule (D-041 sign-in order), the requirement wins
and the difference is recorded in `PROGRESS.md`.

## D-045 - Vacancies without an official deadline: 14-day listing expiry

**Status:** accepted (owner decision, 3 December 2026, option B)

An official employer deadline always wins. A vacancy whose advert gives no
closing date may be published only after an admin checks the employer's own
advert (job boards and social media are not evidence) and confirms it states
no deadline. It is listed until the end of the Tanzania day 14 days after the
advert date, or after Daraja first found it when the advert is undated. The
public page says "Application deadline not specified" (or keeps "Open until
filled"); the internal date is never shown as a deadline and `JobPosting`
omits `validThrough`. Scraping never sets or resets the dates. An admin may
extend by 14 days from today only with fresh evidence; every extension is
recorded with the admin. Expired listings are archived automatically (closed
page kept). Plain date logic in `lib/listing-expiry.js`, no AI.

## D-046 - Automatic publication follows the source setting again

**Status:** proposed with the Phase 2 hotfix (Board, 10 December 2026); takes
effect only when the owner approves the release.

On 10 November 2026 the editorial gate began holding every machine-formatted
draft for human review. No source could publish automatically after that, even
when `/admin/sources` said it could. The hotfix removes only that blanket hold:

- An eligible draft from a source approved for automatic publication is
  published by the next scraper run. Eligibility is unchanged: official source,
  verified employer evidence, official deadline in the future, role-specific
  description, application route, no more than 25% of the original wording,
  and the existing fee, block, duplicate-precedence and discovery-lead rules.
- A vacancy the scraper itself held is reconsidered on every run, and its
  review reason is refreshed, so a stale reason (for example a "discovery lead"
  note left on a record a verified source later confirmed) no longer sticks.
- A vacancy a person moderated is never changed by the scraper.
- Pending vacancies whose official deadline has passed leave the review queue
  and are counted with closed vacancies. They are not deleted or republished.

## D-047 - Daraja is an inclusive opportunity platform

**Status:** accepted (Board, 10 December 2026). Permanent strategic direction.

Daraja is an inclusive opportunity platform, not merely a job board. Its future
scope includes scholarships, training, grants, legitimate financing
opportunities, entrepreneurship and youth development programmes.

- Job collection covers professional, entry-level, vocational, skilled, casual
  and no-formal-qualification work, verified the same way.
- Collection and verification are designed as reusable capabilities (source
  catalogue and settings, platform adapters, the shared URL-safety guard,
  evidence and publication policy) that a future opportunity type can use
  without a new pipeline. "Vacancy" is the first opportunity type.
- The additional opportunity modules are not built now. Each needs its own
  approval, data model (migrations need separate approval) and verification
  rules (for example, financing offers need fee and scam safeguards at least as
  strict as jobs).
- Existing security safeguards, production approvals and the zero-additional-
  cost policy apply unchanged.

## D-048 - Advertising Manager replaces hardcoded ad networks

**Status:** accepted (owner instruction, 21 December 2026). Supersedes the
hardcoding parts of D-032 and D-036 (zone IDs, script hosts, the Monetag meta
tag and the CSP domain list in code); their format rules stay.

- Every ad network, ad and placement is configured on `/admin/ads` and stored
  in the existing `SiteSetting` table (`ads.manager`); no migration. Nothing
  about a network is written in code. Defaults: everything off, no
  verification tags, empty ads.txt.
- **Daraja Ajira does not run Google AdSense** (owner decision, 21 December
  2026, because of the nature of the site). AdSense code pasted on the Ads page
  is refused with a clear message; there is no AdSense format, loader, meta tag
  or CSP host, and the watchdog no longer checks Ajira for the AdSense meta tag.
  Google Analytics stays, and still loads only after privacy consent. The main
  site (daraja.co.tz) is separate; its own ads.txt check is unchanged.
- The administrator pastes a network's code. `lib/ads-manager.js` reads only
  known values from it (publisher ID, slot, zone, key, script address) and
  Daraja builds the tag itself; the pasted code is never stored or run.
  Supported: Monetag (In-Page Push,
  Vignette), Adsterra (Banner, Native Banner, Social Bar), image ads from
  direct advertisers or Daraja promotions. Refused: pop-unders, on-click,
  push-notification service workers, redirects, interstitials, unknown code.
- Placements: whole site (self-placing formats, all public pages or job pages
  only), home page after the newest jobs, jobs list below the results, job page
  after the job details. Never on sensitive pages (`lib/sensitive-pages.js`).
- Each ad starts off; a global switch turns all ads off. The Content Security
  Policy is built per request by `proxy.js` from the ads switched on: while ads
  are off it allows no ad network; on sensitive pages never.
- In-content network ads (Adsterra Banner and Native Banner) run in a sandboxed
  iframe on Daraja's own address (`/ads/frame/<id>`) without same-origin access,
  with a policy allowing only that ad's network. Networks load for every
  visitor, as D-032 decided for Monetag; the privacy policy says so.
- Sponsored links (owner decision, 21 December 2026): a network's direct link
  (for example a Monetag Direct Link) may appear only as a text link labelled
  "Sponsored", in the in-page spots, opening in a new tab with
  rel="sponsored". It is never automatic, never floating and may not be worded
  as jobs or vacancies, so job seekers are not misled.
- Rotating ad addresses (21 December 2026): Monetag's floating ads load the
  ad and count the view from addresses they rotate (live: n6wxm.com called
  ldrws.com and my.rtmark.net, both blocked by the page policy, so no ad ever
  showed and Monetag reported "Installation error"). While a Monetag or
  Adsterra floating ad is switched on, public pages allow any https address
  for scripts, connections and frames; sensitive pages and pages while ads
  are off stay closed to every ad network.
- An Adsterra Social Bar and Popunder share the same code shape; the
  administrator must confirm the format, and Popunders are not allowed.

