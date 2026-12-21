# Daraja Jobs production-readiness progress

Last updated: 21 December 2026

## 21 December 2026: Phase 3.5 slice 3, Workable and SuccessFactors leads (in review)

- Monetag follow-up: the zones belong to the site "www.ajira.daraja.co.tz", verified in Monetag since 7 Oct 2026 (www redirects to Ajira; the Epic Vignette tag 12539800 is in the page). The "Not verified" entry "ajira.daraja.co.tz" was a duplicate the owner added that day; it can be deleted. Old zones 11974650/11974652 are not installed. A short site-check page for Monetag's checker was prepared and discarded as unnecessary. #304 (verification field accepts the whole meta tag) merged as `dcf9bf4`, not yet deployed.
- Platforms behind Fursa leads, read-only (75 days): PeopleHum 9, careers-page.com 7, SuccessFactors 6, BrassRing 5, Cornerstone 5, Workable 3. Checked one live advert of each in a browser: careers-page.com adverts come from a recruitment agency (People Project Co.) "on behalf of its client" without naming the employer, so they stay with a person; PeopleHum's job API needs a session token issued to its own web app, so it is not read (no access workarounds); Cornerstone and BrassRing left for a later slice.
- Slice 3 (branch `phase3/lead-verification-slice3`): Workable postings are read from Workable's public careers API (`scraper/sources/platforms/workable.js`; `apply.workable.com/<account>/j/<shortcode>`; open Tanzania postings only; Workable states no closing date, so none is set; a removed posting (404) or one no longer published closes the lead). SuccessFactors career pages (no structured data) can only close a lead: when the page says "This job cannot be viewed at the moment … deleted or is no longer available"; an open page still goes to a person. Only the identifying parameters are kept when the page is requested.
- Tests (system acceptance): Workable link detection and refusals; verified, foreign and removed Workable leads; a removed SuccessFactors advert closes its lead and an open one waits for a person. 692/692, ESLint clean.

## 21 December 2026: #303 released; Monetag site verification (in review)

- #303 merged as `6a70b25` and deployed: live `6a70b25`; checks passed (crontab unchanged, both MZH lines, `sw.js` 0, monitor ok, pages 200). The Vignette tag (zone 12539800) is now in the HTML of `/` and `/jobs`, none on `/auth/signin` or `/account`.
- Monetag still reported "Installation error": the site ajira.daraja.co.tz is "Not verified" in Monetag, and Ajira served no Monetag verification meta tag (the old hardcoded one went with #300; the Ads page field was empty). The owner pasted the whole `<meta>` line, which the field refused. Fix (branch `ads/monetag-meta-paste`): the field accepts the whole tag or only the code. Monetag's recommended "upload file" method is an `sw.js` that imports a push-notification service worker (5gvci.com); not used (push workers are refused, Roadmap Batch C; the post-deploy check requires `sw.js` without `importScripts`).

## 21 December 2026: #302 released; ad tags written into the page HTML (in review)

- #302 (sponsored links) merged as `e660fe4` and deployed: live `e660fe4`; crontab unchanged (both MZH lines); `sw.js` 0; `runtime.previous` kept; monitor ok; public pages 200.
- Owner report: Monetag shows "Installation error" for the added zones. Checked live: the Vignette (zone 12539800) is switched on, allowed by the page's security policy and loads in a normal browser (in the owner's own browser an ad blocker stops it: `ERR_BLOCKED_BY_CLIENT`). Cause: Daraja added self-placing ad scripts with JavaScript after the page loaded, so the HTML that Monetag's installation check reads had no tag. Fix (branch `ads/server-tags`): `proxy.js` passes the page path to the root layout, which writes each switched-on self-placing ad as a plain `<script async src data-zone data-cfasync="false">` in `<head>` on public pages only (never sensitive pages, job-page scope respected); `PrivacyControls` loads only the ones not already in the HTML (after client navigation) and still reloads before a sensitive page. `adInScope` moved to `lib/ad-scope.js` (small, shared by server and browser).

## 21 December 2026: #301 released; sponsored links (in review)

- #301 (simpler Ads page plus Monetag JavaScript-style tags) merged as `f34f5c3` (owner-approved; checks green on head `be08551`) and deployed: live `f34f5c3`; crontab unchanged (both MZH lines); `sw.js` 0; `runtime.previous` kept; monitor ok; public pages 200; `/admin/ads` 307 when signed out.
- Owner asked to link a Monetag Direct Link as "free jobs"; advised against (it opens rotating ad offers, which would mislead job seekers). Owner chose a clearly marked sponsored link instead: new Ads page option "A sponsored link" (format `sponsored-link`): https link plus visitor-facing words, shown in the in-page spots with a "Sponsored" label, new tab, `rel="sponsored"`; wording about jobs or vacancies is refused (D-048).

## 21 December 2026: Advertising Manager released (#300); simpler Ads page (in review)

- #300 merged as `6d5e408` (owner-approved; checks green on head `1789ef4`; AdSense removed first at the owner's request) and deployed with the canonical command: live `6d5e408`; crontab unchanged (both MZH lines); `sw.js` 0 `importScripts`; `runtime.previous` kept; monitor ok; `/`, `/jobs`, `/sitemap.xml`, `/ads.txt` 200; `/admin/ads` redirects signed-out visitors (307); no ad tags on `/jobs` and no ad hosts in its CSP; `/ads.txt` empty. The first deploy run kept `7648c04` because the production build was not yet published; the rerun deployed.
- Owner feedback: the Ads page was too technical. Redesigned (branch `ads/simple-ads-page`), same API and safeguards: a plain on/off status at the top; saved ads as cards (what it is, where it shows, on/off, remove) with no IDs or script addresses; adding an ad in three steps: choose "Code from an ad network" or "My own picture ad", paste the code (read automatically, confirmed in plain words such as "Monetag ad found: small floating ad in a corner of the screen"; the Social Bar/Popunder case is a yes/no question), then pick where it shows from small page drawings. Names fill themselves. Verification, ads.txt and the format rules sit under "Advanced: only if your ad network asks". Plain placement and format wording lives in `lib/ads-manager.js` (`PLACEMENTS`, `FORMATS[].plain`).

## 21 December 2026: #298 released; PR #299 closed; Advertising Manager replaces hardcoded Monetag (in review)

- #298 (Phase 3.5 slice 2) merged at the verified head as `7648c04` (owner-approved; checks green) and deployed with the canonical command after the owner signed in to cPanel: live `7648c04`; crontab unchanged (both MZH lines); `sw.js` 0 `importScripts`; `runtime.previous` kept; monitor ok; public pages 200. On-push run #1084: no failures; Fursa lead check: 9 checked, 7 verified at the employer's own advert, 1 closed (lead archived), 1 different role, 21 needing a person.
- PR #299 (WhatsApp vacancy drafts in admin) closed unmerged at the owner's request; branch kept, nothing deployed.
- Advertising Manager (Roadmap Batch C, D-048; branch `ads/advertising-manager`): hardcoded Monetag removed from `app/layout.js` (zone IDs, verification meta tag), `components/PrivacyControls.js` (script hosts), `next.config.mjs` (CSP domains) and `/admin/settings` ("Monetag ads"); the old AdSense-only slot and the static `public/ads.txt` are replaced. New `/admin/ads`: paste a network's code, Daraja reads only the known values (AdSense publisher/slot, Monetag zone and script address, Adsterra key/size/script address) and builds the tag; choose where it appears (whole site, home after the newest jobs, jobs list below the results, job page after the job details) and which pages for site-wide formats; per-ad and global switches; site verification codes; ads.txt lines (served by `app/ads.txt/route.js`). Formats researched from official instructions (AdSense help and policies; Monetag official plugin; Adsterra publisher help): pop-unders, on-click, push workers, redirects and interstitials are refused. The CSP is now set per request by `proxy.js` from the ads switched on (none while off; never on sensitive pages); in-content network ads run in sandboxed frames on Daraja's own address without same-origin access. Google ads still load only after consent; other networks for every visitor (D-032), as the privacy policy now states generically. Defaults keep the AdSense account meta tag and ads.txt line (watchdog checks), everything else off.
- Owner decision (21 Dec, D-048): Ajira does not run Google AdSense. Removed the AdSense formats, loader, account meta tag, default ads.txt line, CSP hosts, admin field and guide entry; pasted AdSense code is refused. Privacy banner and policy now mention analytics only (Google Analytics stays consent-gated). Watchdog: Ajira AdSense meta-tag check removed; main-site (daraja.co.tz) ads.txt check unchanged. Unused `NEXT_PUBLIC_GOOGLE_ADSENSE_CLIENT` dropped from the staging build.
- Tests: new `test/ads-manager.test.js` (every supported code shape, refusals including disguised pop-unders and tampered values, placements per format, the full off-to-on workflow and the resulting CSP, the isolated frame, verification and ads.txt shapes, admin-only API that never stores pasted code); existing ad, header and third-party tests updated to the new design. 689/689 after the AdSense removal, ESLint clean. Not checked visually here (the production build needs Google Fonts, blocked in this workspace); the GitHub build compiles the pages and `proxy.js`.

## 16 December 2026: #295 and #297 released and verified; Phase 3.5 slice 2, Oracle postings and employer websites (in review)

- #295 (Phase 3.4) merged as `5352356`; #297 (Phase 3.5 slice 1 and the HSE category; same content as verified #296 head `bfc888c`, rebuilt on master because #296 showed a history-only conflict, #296 closed) merged as `ac886de`. Owner-approved; all checks green. Deployed with the canonical command: live `ac886de`; crontab unchanged (both MZH lines); `sw.js` 0 `importScripts`; `runtime.previous` kept; monitor ok; public pages 200.
- Production run #1064 on `ac886de`: no failures. Lead check: 1 of 30 Fursa leads verified at the employer's own Workday advert, 29 needing a person (email, website or other platform). Work-level coverage now reported per source (Fursa: professional 17, entry-level 1, vocational 3, skilled 6, casual 0, no formal qualification 1, unclassified 2).
- Found in production: SmartRecruiters links of the form `/<Company>/<id>-<title-slug>` were treated as unsupported (a Stanbic lead whose posting is no longer listed stayed in review). Fixed in slice 2.
- Volume by platform behind Fursa leads (45 days): Oracle Recruiting Cloud 43 (largest not yet read), Workday 39 (supported), PeopleHum 8, careers-page.com 7, SuccessFactors 6, Cornerstone 5, BrassRing 5, iCIMS 3, Workable 3; employer career sites led by AngloGold Ashanti 16 and Dangote 13 (SuccessFactors career sites publishing schema.org JobPosting microdata).
- Slice 2 (branch `phase3/lead-verification-websites`): Oracle Candidate Experience postings are read from the employer's Oracle host (`scraper/sources/platforms/oracle.js`; open Tanzania postings only; the closing time Oracle states, with its offset; an unposted requisition closes the lead). SmartRecruiters slugged links are read by their id. Employer websites: an https page that is independent evidence by the publish step's own rule (not a job board, social network, messaging app, shortener or unsupported recruitment platform) is read through the URL-safety guard; it verifies a lead only with a schema.org JobPosting (JSON-LD or microdata) whose title and employer match the lead and whose place is Tanzania (the employer's domain alone is never evidence). A page saying the post is filled or closed, or a JobPosting whose stated closing time has passed, closes the lead; a page without a structured advert is left for a person. Stated closing times with a zone are kept exactly; bare dates use the collection step's end-of-Tanzania-day rule. Shared host groups extended from observed leads (recruitment platforms such as Workable, BambooHR, Cornerstone, BrassRing, iCIMS, PeopleHum; `wa.link` as messaging; BrighterMonday Tanzania as a job board). The per-run budget (20 reads) is unchanged.
- Phase 3.4 status: partially complete until genuine casual and no-formal-qualification vacancies reach job seekers (owner, 16 Dec 2026).
- Tests (system acceptance): Oracle and slugged SmartRecruiters leads verified or closed; a Dangote-style microdata page verifies its lead with the exact stated time; a page without structured data, a mismatched employer and job-board or messaging links leave leads for a person (the latter never fetched); a filled-post page and a past closing time close leads. 683/683, ESLint clean.

## 16 December 2026: Phase 3.5 slice 1, discovery leads checked at the employer's own advert (in review)

- Production picture (read-only, Fursa leads of the last 30 days): 279 apply by email, 222 link to an employer website, 72 give no link, 68 link to a recruitment platform (mostly Workday: Absa, Bayer, Compassion, Diageo, FHI 360 and others; also Taleo, SuccessFactors, Workable, BambooHR), 2 to forms. Most vocational, skilled and no-qualification vacancies arrive this way (Phase 3.4 measurement), so verifying leads is what unlocks their publication.
- Slice 1 (branch `phase3/lead-verification`, stacked on Phase 3.4): `scraper/lib/lead-verification.js`. When a lead's link names a posting on Workday, Greenhouse or SmartRecruiters, the posting is read from that platform's own public API (fixed API hosts built from validated identifiers; https only; no redirects; shared URL-safety guard; a per-run budget, default 20 reads, `LEAD_VERIFICATION_BUDGET`). The platform reader's own mapping decides (open, in Tanzania, on the employer's site), and the role must match the lead's title. Outcomes: verified (the lead takes the employer's title, description, exact closing time, official link and original-source evidence; it still waits for a person because the discovery source never publishes automatically, and the person no longer has to find the advert or retype it); closed (the platform says the posting is gone or no longer open: the lead is archived with "the employer's own advert is closed", reversible); different role or place, email, website or other platform, or unreadable this run (unchanged, left for a person). A board-supplied link is still never followed; leads still get no employer media. Each run reports the counts as a warning line in the health summary.
- A verified lead carries the official posting link, so the existing cross-source rule merges it with the employer's own listing when Daraja also reads that board.
- Not yet covered (next slices): employer websites (222) and leads without a link; email-only leads stay with a person (no automatic evidence possible). Taleo, SuccessFactors, Workable and BambooHR postings are counted as "other platform" until readers exist.
- Tests (system acceptance): a Greenhouse-linked lead becomes a verified draft and then merges with One Acre Fund's own listing; Workday postings that are unposted or return 404 close their leads, which leave the queue and stay archived on later runs; a run without budget changes nothing; a different role, an email address and an unreadable platform leave leads untouched (nothing fetched for email); only supported platform posting links are ever looked up, at the platform API. 680/680, ESLint clean.

## 16 December 2026: #294 released and verified; Phase 3.4 work-level coverage (in review)

- #294 merged at the verified head as `5ea390f` (owner-approved; checks green); deployed at 14:35 UTC with the canonical command: live `5ea390f`; crontab unchanged (both MZH lines); `sw.js` 0 `importScripts`; `runtime.previous` kept; monitor ok; public pages 200. On-push run #1061 closed exactly the 70 records the dry run predicted (Ajira 1, AjiraWeb 5, Fursa 64): all were waiting for review with no deadline and untouched by an administrator; they stay `PENDING_REVIEW`, inactive, and now list under Closed. Admin-edited published jobs kept their status. The admin Needs review list shows 239 vacancies. The run reported one failure: NMB careers returned HTTP 503 (employer site outage, external; other sources unaffected).
- Phase 3.4 coverage measured read-only on production (vacancies collected in the last 45 days, by the work-level rules below): professional 520 (56 live), unclassified 152 (13 live), skilled 80 (11 live), vocational 50 (6 live), entry-level 25 (4 live), no formal qualification 10 (0 live), casual 0. Most vocational, skilled and no-qualification vacancies come from Fursa discovery leads waiting for employer verification, so Phase 3.5 is the main lever for their publication. Many of them were also filed under "General" or a wrong sector.
- Work levels (branch `phase3/work-level-coverage`): `scraper/lib/work-levels.js` derives professional, entry-level, vocational, skilled, casual or no-formal-qualification from what the advert says (title first; otherwise only explicit statements: "no qualification required", "darasa la saba", VETA/trade test, years of experience, degree). Never stored (no schema change) and never used to publish, hold or hide a vacancy. Each run now reports work-level coverage per source in its health report and summary.
- Category vocabulary (existing classifier, no new mechanism), from production titles that fell to "General" or a wrong sector: plural forms (Truck Drivers, Airport Loaders, Cashiers), stores (Storekeeper, Store Clerk), equipment operators (excavator, grader, dumper, roller; jumbo and longhole drill under mining), packaging, maintenance and workshop roles, water treatment, office attendants, grounds (gardener, landscape, horticulture, irrigation), bar and lounge supervisors, fibre installation. Existing records take the corrected category on their next refresh. Health-and-safety (HSE, occupational safety) roles now file under Security & Protective Services (owner decision: closest non-medical category); medical roles at occupational health clinics stay under Health.
- Tests: 23 production titles added to the category cases; work-level cases for every level; system acceptance runs six vacancies (one per level) through collection, verification, classification and saving, checks each category and level, checks they are treated identically, and checks the coverage table in the run summary. 675/675, ESLint clean.

## 16 December 2026: #293 released and verified; review queue follows the 14-day listing window (in review)

- #293 merged at the verified head as `c458163` (owner-approved; all checks green). Deployed with the canonical command at 13:43 UTC: live `c458163`; crontab unchanged (both MZH lines); `sw.js` 0 `importScripts`; `runtime.previous` kept; cPanel monitor ok; `/`, `/jobs`, `/sitemap.xml`, `/api/health/release`, `/sw.js` 200; `/admin/sources` redirects when signed out.
- Production lifecycle (on-push run #1060, no failures): Standard Bank, whose board lists no Tanzania advert, closed 6 jobs. The 3 waiting for review are Archived with "Archived automatically: the employer no longer lists this vacancy"; the 3 older published ones (no deadline, no listing expiry) became inactive and keep Published (Closed). One Acre Fund kept its admin-edited live job (`preservedPublished` 1). World Vision refused again (HTTP 429, warning, records kept); ReliefWeb refused (HTTP 406, warning); AjiraWeb returned no verified vacancies and kept its records.
- Production admin onboarding (signed in as admin, nothing saved): /admin/sources shows the Greenhouse, SmartRecruiters and Workday reader badges; pasting the World Vision Workday link proposes "Workday careers platform (recommended)" and the reduced form; saving is refused with "this Workday board is already read by World Vision Careers". A brand-new source was not created in production (no real new Tanzania employer board to add); creation, test, switch-on, collection, rename and removal are covered end to end by the acceptance tests.
- Why the stale no-deadline records sat outside the 14-day policy (D-045): the policy's dates are set only when an administrator publishes; the publish step already refuses a vacancy without a deadline once 14 days have passed since its first discovery ("more than 14 days old"); but the review queue and the lifecycle never applied that same date to vacancies still waiting for review, so unpublishable records stayed in the queue for ever. Fix (branch `phase3/review-window`): the same rule, from the same dates, now applies to vacancies in review (`reviewOpenWhere`/`reviewClosedWhere`/`reviewWindowCutoff` in `lib/listing-expiry.js`, used by `lib/admin-queue.js` and the scraper lifecycle). A vacancy in review without a deadline leaves Needs review, and is closed, when the publish step would refuse it; an official deadline found later (Phase 3.5 or an admin edit) brings it back. No new policy, no status change, no individual record fixes; employer submissions always carry a deadline and published listings are unchanged. Read-only impact today: Ajira 1, AjiraWeb 5 and Fursa 64 leave the queue; 110 Fursa leads and 3 World Vision jobs stay (inside their window). Tests: the window ends exactly when the publish step starts refusing (checked hour by hour over 40 days); a refresh does not bring a closed record back; employer submissions and published listings unaffected. 671/671, ESLint clean.

## 16 December 2026: consolidated release candidate (#293): system acceptance, shared closing corrections, admin platform selection (prepared, not deployed)

- Owner instruction: test the scraper as one connected system before any further release, then rebuild #292 on top of it. #292's changes (admin platform selection) are now in #293, the single release candidate; #292 is closed unmerged.
- `test/system-acceptance.test.js` runs the real readers, verification, classification, duplicate handling, `saveJobs`, `saveOptions`, `deniedHttpStatus` and `archiveExpiredJobs` against an in-memory job table (`test/helpers/memory-prisma.cjs`), then checks what an administrator and the public would see (view rules asserted against `lib/admin-queue.js` and `app/admin/jobs/page.js`). Sources: Greenhouse (One Acre Fund), Workday (World Vision, full-length adverts held for originality review as in production), SmartRecruiters (Standard Bank, automatic publication), an ordinary website (verified-agency) and the Fursa feed. Per source: first collection, identical refresh, admin edit and decision, employer removes an advert, run with an unreadable advert, refused run, closing date passes. Also: cross-source duplicates with and without evidence; admin-published job removed by the employer; truncated Workday list; ordinary website with held jobs; employer listing no Tanzania advert; unreadable board. Admin source onboarding end to end for each platform and the website reader (detect, add switched off and held, duplicate board refused, test saves nothing, switch on, scheduled collection, refresh, removal, rename, delete), using the same functions as the admin routes and runner (route files asserted).
- Shared defects found and proved by the matrix (each failed before its fix):
  1. Held adverts blocked closing of employer-removed vacancies (World Vision, One Acre Fund). Platform readers now report `completeSnapshot` only when they listed and read every advert (a list cut short by the page limit is incomplete); such a run closes removed adverts even when others are held. Websites and feeds keep the old rule.
  2. Pending jobs closed by employer removal or a generic title stayed in "Needs review". Untouched pending jobs are now archived with a reason note; administrator-edited or decided jobs only become inactive.
  3. Platform sources added from /admin never closed removed adverts (not snapshot sources). They are now snapshot sources like the catalogue's platform sources, under the same complete-list rule; the administrator still cannot set collection rules.
  4. An employer whose board lists no Tanzania advert kept its jobs open forever (production: 3 Standard Bank jobs). A complete, empty platform list now closes that source's jobs; an unreadable board still closes nothing.
- Read-only production report of stuck queue entries and proposed cleanup criteria: `docs/STUCK-VACANCIES-DRY-RUN.md` (0 closed-but-queued; 9 stale no-deadline jobs from running sources, 3 of which #293 closes itself; 69 stale Fursa leads). No production data changed.
- Validation: 668/668 repository tests and ESLint pass. No schema, dependency, cron, source setting or production-data change.

## 14 December 2026: Fursa description drafts (prepared, not deployed)

- Reproduced the missing-description report using the live WP Job Manager RSS feed and the owner's Dôme Front of House Team Member URL. The feed already contains the full role text; `parseDiscoveryFeed` discarded it and saved only an internal verification note.
- The existing reader now extracts the supplied body and sends it through the existing shared editorial formatter in discovery-draft mode. Duties, requirements, experience, hours, benefits and application instructions are kept in Daraja's sections; short facts, numeric requirements and long qualifications are preserved. Source metadata, scripts, navigation and advertising markup are excluded. Verification instructions live in review reasons/moderation notes, outside candidate text. A genuinely missing source body stays explicitly flagged.
- A draft does not supply original employer evidence or a full semantic paraphrase. No deadline, requirement or verification claim is invented. Fursa still requires review even when automatic publication is enabled; fee rejection, safe links, stable source IDs, protection of administrator edits/decisions and preservation of missing-feed records remain in place. No schema, dependency, cron, source setting or production-data change.
- Read-only acceptance against the captured live 30-item feed: 28 current leads, 28 held for verification, zero descriptions containing the old internal note. The owner's sample retains all five duties plus qualifications, optional experience, hours, benefits and application instructions. It has no stated deadline. Its employer advert identifies DOME MIRRABOOKA and a Western Australian business, conflicting with Fursa's Shinyanga label; it was not published or marked verified.
- Validation: seven regressions failed against the old reader before implementation. All 606 repository tests, ESLint, Prisma validation, deploy-script syntax, production webpack build and diff checks pass after Prisma client generation; live-feed parsing and source-identity checks pass. The build used no production database (its optional reads reported connection refusal). GitHub validation is recorded in the pull request. A live collector request from this workspace stops at its DNS guard (`URL host could not be resolved`); the feed was obtained read-only over HTTPS and parsed without changing that guard.
- Release boundary: this branch is based on current master `a4a7e67`; pending #286/#287 are separate. No merge or deployment yet. On an approved normal run, unedited leads still inside the current feed window refresh in place; older leads outside that window need a separate bounded backfill. Automatic employer-page verification remains the remaining Phase 3.5 work.

## 10 December 2026: discovery review workflow implementation

- Reproduced the reported error on `Teacher: English as an Additional Language (EAL)` (`cmxhl1a570004e83qv7evkonz`, Fursa). Its saved description was only the discovery note. The server correctly refused publication, but the list and detail page offered the full publishing checklist before revealing that missing content.
- The jobs list and detail page now use the existing `hasInternalReviewText` rule to offer **Complete description**, linking directly to the existing editor field. The overview queue gives the same next action and disables its source-confirmation and publication controls for a placeholder. The description field explains what to add and is linked to its help text for assistive technology. No new route, dependency, schema, publication exception or competing content rule.
- Local validation: 37 focused publication/privacy checks and all 584 repository tests passed, as did ESLint, Prisma validation, the production webpack build and the diff check. See the associated pull request for CI, deployment and live behavior verification.
- Opened the employer's own careers site and its current notice **5103BR**, job ID **2304117**. It names Aga Khan Education Service in Tanzania, gives the duties/requirements and a **20 December 2026** closing date, and offers Apply. A verified original summary is prepared for the affected job; save/publication must follow the live workflow check. Official evidence: `https://krb-xjobs.brassring.com/TGnewUI/Search/home/HomeWithPreLoad?partnerid=30025&siteid=5750&PageType=JobDetails&jobid=2304117`.
- Baseline includes the already merged Phase 3.1/3.2/3.3 slice 1 changes (#277/#280/#281). This is the urgent admin workflow correction, not a replacement for planned Phase 3.5 employer verification of discovery leads.

## 10 December 2026: urgent shared-font repair

- Confirmed on the live admin and public app: the HTML used Inter variable class `__variable_385252`, while its linked font stylesheet defined `__variable_43b1a5`. The shared font variable was therefore unset; the invalid variable also invalidated the heading stack. The app visibly rendered Times New Roman. Source-only typography tests had passed despite this built-asset mismatch.
- `app/layout.js` now binds the font loaders' exported `style.fontFamily` values directly to the existing root CSS variables. Generated variable class names are no longer a dependency. The approved Inter / Plus Jakarta Sans families, shared tokens, weights and self-hosted font assets are retained. Token defaults now remain valid if a loader variable is absent.
- The existing release smoke step now runs `scripts/check-ui-fonts.cjs` against the packaged runtime: actual body, heading and control families plus downloaded font faces, at 390 and 1440 pixels in light and dark. The build runner is pinned to Ubuntu 24.04, matching the scraper's supported Playwright runtime. This gate must pass before release publication.
- Validation completed: 568/568 tests, ESLint, Prisma schema validation, production webpack build and diff checks passed locally. The actual packaged runtime passed all four rendered font checks in [PR CI](https://github.com/zayqu/daraja/actions/runs/48588504871), including real font-file loading and no horizontal overflow. The [production release run](https://github.com/zayqu/daraja/actions/runs/48589169284) also passed after #278 merged.
- Deployed #278, commit `3f11913888f720ef041f14e74d6ad5177f279a96`, with the canonical command in `ops/cpanel/README-auto-deploy.md` at 16:17:53 UTC (19:17:53 Tanzania). Live release marker matched. Browser inspection on the public homepage and admin confirmed Inter body/controls and Plus Jakarta Sans headings; the rendered homepage was checked visually. Home, jobs and sign-in returned HTTP 200. `runtime.previous` is present. Before/after crontab files in `~/release-checks/crontab-{before,after}-font-fix-20261210.txt` were byte-identical. Post-deploy account processes: 5; available host memory about 63 GB, /home 74% used. No cron line was edited.
- Publication investigation: #272 is already live; its existing tests pass, including eligible automatic publication, re-evaluation of scraper-held vacancies, fresh reasons, and preservation of human moderation. A verified source still does not waive individual evidence/deadline/originality checks. No publication rules or production job records changed in this font repair.
- Earlier draft #277 scraper run `48583495250`: Fursa and AjiraWeb returned HTTP 415; ten other source results were preserved. Both feeds returned valid RSS/HTTP 200 on a later read-only probe using the existing scraper headers. At the end of the font task #277 was still unmerged; it has since been merged and its later progress is recorded below.

### 10 December 2026: five held CRDB vacancies verified and published

The urgent review work found five CRDB vacancies held because the machine-formatted drafts retained too much source wording. Read the bank's current public API through the existing `scraper/sources/crdb.js` adapter: all nine listed Tanzania vacancies were open; the five below matched their stored titles, employer, dates and official application route. Rewrote each held description from those facts (149-160 words each), then saved and published individually through the existing authenticated admin form and its four-check review dialog. The application route is the bank's own `https://careers.crdbbank.co.tz/auth/login`. No duplicate vacancy was created.

| Published vacancy | Official API notice | Official deadline (Tanzania) | Public page |
|---|---|---|---|
| Specialist ICT Audit | [2645](https://careers.crdbbank.co.tz/api/v1/requisitions/job-posts/2645) | 24 December 2026 | [View](https://ajira.daraja.co.tz/jobs/specialist-ict-audit) |
| Manager Middleware Support | [2646](https://careers.crdbbank.co.tz/api/v1/requisitions/job-posts/2646) | 24 December 2026 | [View](https://ajira.daraja.co.tz/jobs/manager-middleware-support) |
| Manager ICT Governance | [2647](https://careers.crdbbank.co.tz/api/v1/requisitions/job-posts/2647) | 24 December 2026 | [View](https://ajira.daraja.co.tz/jobs/manager-ict-governance) |
| Specialist Cloud Native Platforms | [2629](https://careers.crdbbank.co.tz/api/v1/requisitions/job-posts/2629) | 18 December 2026 | [View](https://ajira.daraja.co.tz/jobs/specialist-cloud-native-platforms) |
| Senior Specialist Infrastructure Security | [2628](https://careers.crdbbank.co.tz/api/v1/requisitions/job-posts/2628) | 18 December 2026 | [View](https://ajira.daraja.co.tz/jobs/senior-specialist-infrastructure-security) |

- Verified all five admin statuses as Live and all five public pages in the signed-in browser, including the new summaries and correct closing dates. CRDB's active review queue is now **0**; the refreshed public homepage shows **46** open vacancies (41 before these publications). Public command-line probes encountered hosting Bot Verification, so HTTP 200 alone was not accepted as evidence; normal browser pages were checked instead.
- Existing moderation routes wrote the normal publication audit events. Saved editorial content is marked as administrator-edited and will not be overwritten by the next scrape. The 18 December security advert's alternative practical-experience route is explicitly preserved in its summary.
- Small follow-up, not a blocker for this release: that security vacancy still has an inherited structured experience badge saying five years or more, although its original advert also accepts a strong practical foundation. The admin form does not expose that structured field. Correct it through the existing ingestion/editor owner in a focused follow-up; do not weaken the authenticity checks or rework the shipped font repair.
- Other source queues were not bulk-published. Discovery leads still require original employer evidence. Phase 3 was handled separately after this font/publication task.

## Release #258 deployed (4 December 2026)

- Pre-checks on cPanel (read-only): crontab saved to `~/release-checks/crontab-before-258.txt` (both MZH lines present, plus Studio cron, process monitor, nproc guard, THA health import); disk 885 GB free (88% of shared volume); previous runtime kept as `runtime.previous`; no stray Daraja processes; load normal for the host.
- Merged #258 (squash, `a21adae`). First release run failed only at "Publish stable cPanel release" with a GitHub HTTP 502; re-run of the failed job succeeded (migrations: none pending). Deployed with the canonical command: "Deployed Daraja commit a21adae… Live release ok". Rollback copy: `runtime.previous` (3 Dec release).
- After: crontab identical to the saved copy (`diff` clean, both MZH lines). Live checks: release `a21adae`; /auth/signin loads no third-party script or request; client navigation from /jobs to /admin reloads the page clean with no third-party scripts; 8 public jobs, none with the discovery note; the three urgent jobs show their descriptions, "Deadline 4 December 2026" and "Closes today".
- Found: the subdomain document root `~/ajira.daraja.co.tz/sw.js` is a static copy of the old Monetag worker served by LiteSpeed in front of the app, so the inert `public/sw.js` was not what browsers got. Backed up to `~/release-checks/sw.js.monetag-original` and replaced with the inert version; the live `/sw.js` now has no `importScripts`.

## Priority 0: third-party scripts on sensitive pages; Shugulika off (3 December 2026)

- Found on production: Monetag In-Page Push (nap5k.com) and Vignette (n6wxm.com), plus Google Analytics/AdSense after consent, loaded on every page from the root layout, including sign-in, account, CV Builder, admin, employer tools and the Apply with Daraja CV sheet. Third-party code there can read personal data, CVs and admin screens. `public/sw.js` imported a remote push worker (3nbf4.com); it was not registered in a checked browser, but any script on the origin could have registered it for every page.
- Containment (this PR): `lib/sensitive-pages.js` lists the sensitive areas (`/auth`, `/account`, `/admin`, `/employer`, `/post-job`, `/api`, `/alerts`, and job pages with `?apply=1`). `PrivacyControls` loads no ad or analytics script there, loads nothing until the page is known, and reloads the page if ad code from a public page is still in memory when a sensitive page opens. Opening Apply with Daraja CV after ads loaded reopens the job on a clean page with `?apply=1`. `public/sw.js` is now inert and unregisters any old copy. Ads stay on public pages (home, job list, job pages, guides).
- Verified locally with Monetag switched on: home and /jobs load nap5k/n6wxm; /auth/signin and /admin load none; client navigation from home to a sensitive page did a full reload with no ad scripts.
- Monetag switched off in /admin/settings on owner instruction (3 Dec); verified: /jobs now loads no nap5k/n6wxm script and no service worker is registered. Google Analytics and AdSense load only after a visitor clicks Accept; their IDs are fixed in code with no admin switch, so they stay possible on sensitive pages for consenting visitors until #258 is deployed (which removes them there). No other containment without a production configuration change.
- Public pages with data entry: only Apply with Daraja CV (handled with `?apply=1`); sign-in, sign-up, password, CV Builder, employer forms and posting are all under sensitive paths. The phone menu printed the signed-in person's name on public pages; it now shows "Your account" there and the name only on sensitive pages.
- Old service workers: `/sw.js` unregisters itself when a browser checks for an update, and every page also unregisters any `/sw.js` registration. Locally, registering `/sw.js` leaves 0 registrations.
- 3 Dec, owner instruction: the three urgent jobs (Animator, WFP Programme Policy Officer GPI, CRS Project Officer) now have descriptions written from the employer adverts (role, responsibilities, requirements, how to apply; closing dates and apply links unchanged). The other 19 Fursa jobs whose description was only the discovery note were returned to Needs review in one statement with a `JOB_QUARANTINED` audit record each (previous status kept in the record; nothing deleted). Public site now lists 8 vacancies, all with real descriptions; none shows the note. Every publish path refuses the note: review & publish, admin create with publish, and editing a published job; bulk publish stays blocked; discovery leads are never auto-published (checked: decision PENDING_REVIEW, autoPublish false).
- Founder Board finding re-checked: 22 of 27 public vacancies (all Fursa, including the three urgent ones published today) show the admin-only "Discovery lead ... An administrator must verify ..." note as their description. Containment in this PR: the note is stripped from public pages, meta descriptions and JobPosting; the page points to the employer's advert; publishing is refused while the note is present. Reversible quarantine SQL (with audit records and undo) prepared in `docs/PUBLIC-VACANCY-QUARANTINE.md`, not run.
- Live vacancies (read-only, 3 Dec): every publicly visible vacancy was published by an administrator. 27 active records without a deadline were never admin-reviewed (ajira 20, standardbank 3, nmb 2, ajiraweb 1, tanzania-financial-institutions 1); public pages, job lists, sitemap and alerts require a current deadline, so none of them is shown anywhere.
- Shugulika switched off in /admin/sources (owner instruction): configuration, its job and audit history kept; no attempt to get around its HTTP 403.
- Deadline parsing: a stated closing time is kept exactly; a time with no zone is read as Tanzania time (not the server's zone); a date alone means 23:59:59 Tanzania time. Tested with the server clock in UTC.
- Checks: `npm test` 513/513 (also with TZ=UTC), ESLint clean, `next build --webpack`.

## Deadline time zone fix and urgent publications (3 December 2026)

- Owner-approved publication of three vacancies closing 4 December, each rechecked on the employer's own site minutes before publishing: Animator (Adilisha, form open, deadline 4 Dec), Programme Policy Officer GPI (WFP Workday, 4 Dec 23:59 EAT, Apply open), Project Officer (Catholic Relief Services, Apply Before 4 Dec). All three were stored as 5 December; corrected to the employer's 4 December in the admin form, then published with an audit note naming the evidence. Live pages checked: open, "Deadline 4 December 2026", apply links present. FHI 360 Driver left unpublished (conflicting dates).
- Root cause found: `parseDeadline` stored a closing day as 23:59:59 UTC, which is 02:59 the next day in Tanzania. Every scraped deadline showed one day late and stayed listed about 3 hours after closing (174 current records, 20 live, read-only count). Now 23:59:59 EAT (20:59:59 UTC), also for "expiring in N days". Records still listed by their source are corrected by the next scrape after release; admin-edited records are untouched. The rest goes with the data cleanup (needs approval).
- Job page said "2 days left" on 3 December for a 4 December deadline (it counted hours). Now counts Tanzania calendar days like the job cards ("1 day left").
- Checks: `npm test` 509/509, ESLint clean.

## Batch B: Neon compute and collection continuity (3 December 2026)

- Measured (Neon console, read-only): 8.57 CU-hours from 1 to 3 December, ~3.5 a day, ~105 a month against the free 100. Causes and changes in `docs/NEON-USAGE-AND-COLLECTION-QUEUE.md`.
- Public job cache 30 s -> 5 min (`PUBLIC_JOBS_CACHE_SECONDS`); admin actions still refresh at once.
- Job views buffered in memory and written in one transaction at most every 15 minutes (or 500 job-days); only published jobs counted at write time; a failed write keeps the counts. The view route no longer queries the database.
- Durable, bounded collection queue (`scraper/lib/collection-queue.js`): probe first; queue each source's vacancies when the database is down or drops mid-run; replay oldest first through `saveJobs` (same publication rules, replay never archives missing jobs); 1 batch per source per day, 60 batches / 15 MB / 5 days max; kept between Actions runs with `actions/cache`; the run fails after 24 h of waiting so the owner is emailed.
- Found: the root layout reloaded site settings from the database every 30 seconds, so almost every page view on any page queried Neon. Now every 10 minutes (admin changes still apply at once through `invalidateSiteSettings`).
- Monitoring split (owner asked not to cut monitoring): every 30 minutes the watchdog checks the live release (`/api/health/release` reads a file, no database) and daraja.co.tz; the database-backed pages (home, career guides) and the AdSense meta are checked hourly. App monitoring stays at 30 minutes; database wake-ups from monitoring halve.
- Queue durability: writes are atomic (temp file + rename; a killed run leaves only a hidden temp file that is cleaned and never replayed); a replay that fails part-way keeps the batch and the retry updates the same records by source + sourceId (no duplicates); capacity drops oldest first and now reports what was dropped in the health report. Kept between separate GitHub Actions runs by `actions/cache`. New `workflow_dispatch` input `simulate_database_outage` points a run at an unreachable address so the queue can be shown on GitHub without writing anything to production.
- Outage drill on GitHub (real runners, real sources, branch `feature/neon-collection-queue`, `simulate_database_outage=true`, nothing written to production): run #1007 queued 39 vacancies (Ajira 7, Fursa 30, CRDB 2) and saved the queue to the Actions cache (7,209 bytes, key `scraper-queue-47100393155-1`); a separate run #1008 restored that cache ("Cache hit ... scraper-queue-47100393155-1"), replaced the same-day batches and saved key `scraper-queue-47101731046-1` (7,848 bytes). Branch caches are not visible to master runs, so drill batches can never be replayed into production. Both runs report "failed" only because of existing source problems (shugulika HTTP 403, career-options fetch failed), not the queue. Replay into a database was verified locally.
- Capacity handling: each enqueue first removes queued vacancies past their deadline and older copies of the same vacancy (source + sourceId, newest kept), rewriting batches atomically; whole batches are dropped only after that, oldest first. Removals and drops are reported per source in the health report. Replayed vacancies go through `saveJobs`, so publication rules are applied again at replay.
- Source failures now report the network cause behind "fetch failed" (`error.cause`), so recurring failures can be diagnosed. Career Options Africa (`careeroptionsafricagroup.com/jobs`) loads normally in a browser, so the GitHub-runner failure is network/TLS-level; the next run will show the cause. Shugulika returns HTTP 403 to GitHub runners (bot protection on datacenter addresses); it has yielded one job in total. Bypassing bot protection is not allowed, so the recommendation is to switch the source off in /admin/sources (owner decision) or ask Shugulika for a feed.
- Job views stay approximate (a restart can lose up to 15 minutes); they are not billing or financial records.
- #259 release review: `deadlineWording` keeps "Open until filled"; `listingExpiresAt` is the expiry; `listingStartedAt` records the date the expiry was counted from (advert date or first discovery) so it can be audited and never recomputed by a scrape; `JobListingExtension` is the extension history with the admin. All four kept. Migration is additive; rolling the app back to the previous release is safe (old code ignores the columns; no-deadline listings would simply not show). Closed listings leave the job list, sitemap and JobPosting markup (closed page only).
- Checks: `npm test` 511/511 on this branch, ESLint clean, `next build --webpack`. Local end-to-end: run with the database unreachable queued 2 vacancies (same-day rerun replaced the batch); next run with the database replayed the batch before scraping, saved both as PENDING_REVIEW like a live run, queue empty after. View endpoint returns 204 without writing; the home page renders.

## Job title/employer cleanup: dry run (3 December 2026)

- Added: deadline time zone correction (174 current records with the 23:59:59 UTC sentinel, 20 live, listed live first in `docs/JOB-DATA-CLEANUP-DRY-RUN.md`). Same audited, idempotent apply; stated times and admin-edited records untouched. Applying needs owner approval.

- Owner approved preparing evidence-backed corrections; applying to production still needs approval.
- `scraper/lib/job-cleanup.js` + `scripts/job-data-cleanup.js`: removal-only rules (the corrected value must be the old value with words removed, no dangling words), manual list for anything that needs the original page. Applies one audited transaction per record (`JOB_DATA_CORRECTED`, old and new values), skips records changed since the dry run, refuses unless `--expect` matches, idempotent. Never touches slugs, deadlines, descriptions, application links or source fields.
- ajiraweb employer extractor fixed (`companyFromArticleTitle`): "x11Vacancies August 2026", "Volunteer Opportunities 2026: ...", "20 Pilot" no longer end up in the employer name.
- Dry run on production (read-only, 408 records from ajiraweb and the verified agencies, same rules run in the browser against the query results): 45 automatic corrections (1 live), 8 for a person (1 live: the pending "Chief Executive Officer" with description text as employer). Report: `docs/JOB-DATA-CLEANUP-DRY-RUN.md`.
- Checks: `npm test` (new `test/job-cleanup.test.js`: production examples, manual cases, dangling words, idempotence, audited apply that skips changed records).

## Vacancy expiry without an official deadline (D-045) (3 December 2026)

- Owner approved option B with safeguards. Rebased onto master after #258 was released. Released through a fresh branch from master (`release/vacancy-expiry`) because the old stacked branch conflicted with the squashed #258; #259 closed in its favour.
- One owner: `lib/listing-expiry.js` (plain date logic, Tanzania time UTC+3). Expiry = end of the Tanzania day 14 days after the advert date, else the first discovery date; an official deadline always wins; extensions count 14 days from today and need fresh evidence.
- Database (additive migration `20261203120000_job_listing_expiry`): `Job.deadlineWording`, `Job.listingStartedAt`, `Job.listingExpiresAt`, index `(active, listingExpiresAt)`, table `JobListingExtension` (who, from, to, evidence link, note). No existing row changes.
- Publishing without a deadline (`/api/admin/jobs/[id]/moderate`): needs `sourceReviewed`, "advert gives no closing date" confirmation and the employer's own https advert (job-board hosts from the source catalogue, social media and shorteners refused; `*.go.tz` allowed). Adverts already older than 14 days are refused. Dates never reset on re-publish. Evidence stored in the audit log.
- Extend (`/api/admin/jobs/[id]/extend`, admin only, origin-checked): fresh evidence + "checked today" confirmation, history on the admin job page, `JOB_LISTING_EXTENDED` audit entry.
- Public: job list, detail, apply redirect, alerts, sitemap and saved jobs use the same open rule. Pages show "Application deadline not specified" / "Open until filled"; cards show "No deadline given". The expiry date is not sent to the browser on job pages. `JobPosting` keeps `validThrough` for official deadlines only.
- Scraper: never writes the listing dates; archive steps close listings past their expiry like past deadlines.
- Checks (local PostgreSQL, local-only test jobs): `npm test` 519/519, ESLint clean, `next build --webpack`. Browser: dialog prefills the employer link; Fursa link refused by the server; publish with "Open until filled" shows "Listed until 15 Dec 2026" for admins and "Open until filled" publicly; a 30-day-old advert refused; extension on a phone (390px) recorded with note and admin; second extension the same day refused; candidate gets 403; after expiry the archive step closes it and the public URL shows "This job has closed".

## Post-launch Batch A: job review, dialogs, language, phone theme (3 December 2026)

- Why approvals stopped (read-only production queries): JOB_PUBLISHED audit entries were 23 on 13 November, none from 14 November to 2 December, 9 on 3 December. Nobody reviewed during the redesign/release period, and the typed "VERIFIED" prompt made each approval slow. The fursa-tanzania reader sends every lead to review by design (aggregator listings are discovery leads, not evidence). Pending on 3 December: 158 with an open deadline, 85 without a deadline (fursa-tanzania 147 + 76). Nothing was published or changed in production by this work.
- Review & publish: one dialog shows job, employer, closing date, readable source name, apply route and "Open the original advert", with four checks (official source opened, employer matches, deadline matches the advert, apply route is the employer's). Publish stays disabled until all four are ticked; the server rule (`sourceReviewed`, D-029) is unchanged and bulk publish stays blocked. The job detail page now uses the same review (it previously never sent `sourceReviewed`, so Publish always failed with 409). Busy guard stops double submits.
- Shared dialogs: `components/ui/useDialog.js` (native `<dialog>`, Esc cancels, bottom sheet on phones) replaces every `window.confirm/prompt/alert` in admin rows and bulk actions, user roles, sources, categories, job alerts, withdraw vacancy/application and CV delete. A test fails if a native dialog comes back. Bulk actions show a live "N selected" count.
- Extraction: verified-agency employer names no longer carry trailing months, "X at X" repeats, dangling dashes, or "job in <Category>" in titles (production examples: SimplePay, WFP, Trident, Ako). Existing records are not rewritten; a data correction needs owner approval. Still open: ajiraweb titles starting "Deadline ...".
- Language: English mode showed Kiswahili in the home headline, auth tagline, dashboard greetings and phone menu because those dictionary keys were Kiswahili. Keys are English now; employer and admin greetings translate. Browser scan of 13 guest and candidate pages at 390 and 1440px in English: none of 450 Kiswahili dictionary phrases appear.
- Phone theme: the phone menu has Appearance (Device/Light/Dark, the existing `ThemeControls`, saved in `daraja-theme`, applied before paint) and the dashboard header shows the theme button on phones.
- Checks (local PostgreSQL, local-only data): `npm test` 508/508, ESLint clean, `next build --webpack` passes. Playwright: review dialog content, Publish disabled until four checks then publishes, readable sources, English headline, phone Device/Light/Dark persists after reload, no page errors.

## Release preparation: signed-in journeys, Figma check, accessibility, security (2 December 2026)

- Owner approved (2 Dec): Community, Messages and Freelancer move to the post-launch release; phone-app splash, permission screens and SMS sign-in are out of the web release; signed-in testing on an isolated local database. Recorded as D-044 with a design freeze; deferred modules and what each needs are in `ROADMAP.md`.
- Security: #257 updates the lockfile only (no `package.json` change): ws 8.21.1 -> 8.23.1 and cross-spawn 7.0.6 -> 7.1.2 (production advisories), plus dev tooling (brace-expansion, js-yaml, minimatch, humanfs, typescript-eslint). `npm audit` reports 0 vulnerabilities with and without dev dependencies. This branch carries the same lockfile.
- Signed-in journeys (local PostgreSQL, local-only test accounts and vacancies, no email sent, nothing in production) all pass: employer saves a draft with only a title, posts through the four steps, edits and resends a draft, sees it rejected with the admin's note, closes a live vacancy (it leaves the public list and its page); admin verifies the employer, cannot publish until the editor check is ticked, approves and rejects; candidate saves a job, builds and saves a CV, downloads the PDF, applies with Daraja CV, sees In review/Shortlisted from the employer, withdraws (moves to Closed as Withdrawn, the employer count drops) and applies again; employer sees the applicant with the CV as sent and sets the status; sign out ends the session; candidates and employers get 404 on admin pages and APIs, and candidates cannot read employer applications. Guests: past-deadline jobs are not listed and their page says closed; email and external apply links go to the stated destination.
- Fixed from the journeys: empty experience cards printed "Role" in the PDF, preview, profile and the CV employers receive (one `filledExperience` rule in `lib/cv-builder.js`); admin "Recent activity" showed raw codes such as JOB_DRAFT_CREATED (all audit actions now have labels); the admin overview header kept "1 vacancy is waiting" after approving (now refreshes).
- Figma side-by-side (frames read with Figma's plugin API, read-only): My jobs, Profile, Employer overview, Admin overview, Post a job match. Fixed: extra 40px gap between the Profile side panels; long company names ran into the sidebar sign-out button; tablet (768-1099px) dashboards overflowed by 13-63px, now an icon rail as in Figma Tablet · My jobs. Not copied on purpose: Messages menu (deferred), the My jobs "we remind you three days before" banner (no reminder email exists; the job-alert banner stays), employer "Post a job" stays deep teal like every dashboard primary button.
- Kiswahili: candidate dashboard, My jobs, Profile, Account settings, withdraw and password-link buttons, days-left badges and the privacy banner are now translated (natural Tanzanian wording, "Habari, {name}." replaces "Welcome back"). Employer and admin pages stay English for launch.
- Accessibility (axe-core, WCAG 2 A/AA, serious and critical): 0 issues on 16 pages for guest, candidate, employer and admin at 390 and 1440px, light/EN and dark/SW. Fixed: grey text tokens raised to 4.5:1 (`--color-text-muted` #5b6b80, `--color-text-faint` #637083 light, #8e8e93 dark; a small, deliberate step away from the Figma greys), footer text, WhatsApp button text, job facts list markup, CV version chips (now toggle buttons), CV preview reachable by keyboard. The small "AJIRA" under the logo is logo text and stays brand teal.
- Responsive: guest, candidate, employer and admin pages at 360, 390, 768, 1024 and 1440px in light/EN and dark/SW: no horizontal overflow, no page errors, no failed server requests.
- Checks: `npm test` 505/505, ESLint clean, `prisma validate` passes, `next build --webpack` passes (Google Fonts unreachable here, so the local build mocks fonts; CI uses the real ones), `npm audit` 0.
- Release: merging any pull request into master runs `prisma migrate deploy` against production and publishes the cPanel release (`.github/workflows/cpanel-staging-build.yml`), so a merge is a production database change. Pending production migrations: `20261127120000_job_view_days` (new table) and `20261127200000_apply_with_daraja_cv` (additive columns). Deploys stay manual (SERVER_RULES Rule 1).

## Figma states and sign-in prompt; redesign completion check (2 December 2026)

- Frames read directly from the Figma file (plugin API, read-only) and compared with the code. Launch-scope status:
  - Implemented and verified: Discover (guest), Job list, Job detail, Sign in/Sign up/onboarding, dashboard frame, My jobs, Profile, CV Builder (desktop/tablet), Employer and Admin overviews, Post a job, Apply with Daraja CV, Page not found, site header, design tokens, EN/SW, dark mode.
  - Done in this change: 30h Sign-in prompt (on save or apply), 80 No internet, 82 No results, 83 Error.
  - New product modules, not part of the redesign release: Community (51-54), Messages (40-42), Freelancer find work, send proposal and my proposals (90-92). They need new tables, moderation and abuse controls; D-042 says missing backends get built, so each is its own owner-approved release after launch.
  - Not copied on purpose: phone splash and app-store style onboarding (1-5), location/notification permission screens (28-29) and code-verification login (8-10). The website signs in with Google/Apple/LinkedIn or email and password (D-041).
- New: signed-out visitors who tap Save, or open Apply with Daraja CV, get the Figma sign-in prompt instead of being sent away: Google, Apple (only when switched on) and LinkedIn, "Use email instead" (opens the email form on /auth/signin), "Not now, keep exploring", and back to the same job after sign-in. Centred dialog from 641px, bottom sheet on phones (native `<dialog>`: focus stays inside, Esc closes). `components/auth/SignInPrompt.js` owns it; the Apply sheet reuses its `SignInChoices`.
- One social sign-in action: `app/actions/sign-in.js` (`signInWithProvider`) replaces the inline action in `ProviderButton`, which is now a client component used by the auth pages and the prompt. The action accepts only providers configured on the server and keeps the return path on Daraja.
- One state owner: `components/ui/NotFoundState.js` became `components/ui/StatePanel.js` (bridge mark for Page not found; Figma icon circle for the other states). New `app/error.js` shows "Something went wrong" or, when the device is offline, "You are offline". The job list uses it for "No jobs match yet" (with Create job alert) and "Jobs did not load"; the job page uses it for load errors. New icons: public, tune, error.
- Figma differences kept on purpose: provider order Google, Apple, LinkedIn (D-041; Figma shows LinkedIn before Apple). The offline text drops "Saved jobs and your CV still open offline" because Daraja does not cache pages for offline use.
- Validation (sandbox, local PostgreSQL with three local-only test vacancies, nothing in production): `npm test` 503/503, ESLint clean, `prisma validate` passes, `next build --webpack` passes (Google Fonts are unreachable here, so the local build used mocked fonts; CI builds with the real fonts). Browser sweep at 360, 390, 768, 1024 and 1440px, light and dark, EN and SW across home, jobs, job detail, sign in, sign up, page not found and no results: no horizontal overflow, no page errors; only the expected 404 and signed-out 401 responses. Prompt checked at 360/390/768/1440: opens, keeps focus inside, Esc and "Not now" close it, Apple hidden when not configured, email link opens the email form.
- Release blockers found (not caused by this change): every master "Build and publish cPanel release" since #249 failed at production migrations (Neon compute limit, 27 November), so production is still behind master and the watchdog keeps failing. The scrapers have succeeded again since the monthly reset, so the database looks reachable; re-running the release applies the pending migrations (`20261127120000_job_view_days`, `20261127200000_apply_with_daraja_cv`) and needs owner approval. `npm audit` now reports new ws and cross-spawn advisories on master; fixed in a separate lockfile-only pull request.

## Neon usage and heading weight (27 November 2026)

- The production database (Neon, free plan) ran out of monthly compute, so master builds stop at "Apply production migrations" until it resets on 1 December. The job scrapers now run every 3 hours from 06:17 to 00:17 Tanzania time (7 runs a day) instead of every hour, so the database can sleep between runs. Moving the database to cPanel was considered: cPanel offers only MySQL, so that needs a PostgreSQL-to-MySQL conversion and a data copy that can only happen after Neon resets. Planned as a separate step after launch.
- Headings use Plus Jakarta Sans SemiBold (600) everywhere, as in the Figma type styles; body text stays Inter.

## Apply with Daraja CV (27 November 2026)

- New, from Figma "Apply sheet": on vacancies employers posted on Daraja, "Apply with Daraja CV" opens a side panel (bottom sheet on phones). It shows the chosen CV's match with the job and ATS score, what in the CV fits and what is missing (add only if true), a choice of the candidate's CVs with the best one marked, a free "tailor a copy for this job" link, an optional cover letter, and Send application. Signed-out visitors are asked to sign in or create an account and come straight back (?apply=1). The employer's own email or website stays as "Apply … instead".
- Applications store the CV as sent and its scores (migration `20261127200000_apply_with_daraja_cv`). Applying again after withdrawing reuses the record.
- Employers: new Applicants page per vacancy (best match first, contact details from the CV, cover letter, the CV as sent, and a status: In review, Shortlisted, Offer made, Not selected). Links from the overview "Applies" numbers and from My vacancies. Withdrawn applications are not counted.
- Admin settings: "Candidate extras" switch and prices, off by default (D-043).

## Figma site header (27 November 2026)

- The public header (`components/SiteNav.js`, every public page) follows the Figma Site header: the Daraja Ajira bridge logo (also in the footer), links Jobs, Freelance, Internships, Employers, About with the current one in teal, then EN/SW, theme, an outlined Sign in (Dashboard when signed in) and a navy Post a job button. "Home" and "CV Builder" left the header (the logo goes home; the CV Builder is in the candidate menu and on the home page). Community is added when its pages are built (D-042).
- One link list for every public page: `lib/public-navigation.js` (also decides the active link). The job list and job pages now show the same header as the rest of the site.

## Figma Post a job and Page not found (27 November 2026)

- Post a job and Edit vacancy (`components/EmployerVacancyForm.js`) follow Figma Desktop · Post a job: four steps (Basics, Details, How to apply, Review) with Back/Next and Cancel; a live preview of the job card; and, on new vacancies, the "Feature this vacancy" card (price and days from Site settings). Ticking "Add when I publish" shows a "Book the featured slot" step after sending, which opens /advertise with the vacancy title in the WhatsApp booking message.
- New fields from Figma, stored only as stated: experience (minimum years), number of openings, and a monthly salary range that is saved only when "Show on the job" is on.
- New: Save draft. Drafts need only a title, stay private and never go live; sending one runs the full checks. A trusted employer's never-reviewed draft goes live when sent, like a vacancy posted in one go.
- The sidebar featured card is hidden on Post a job, which has its own.
- Page not found follows Figma: one shared `NotFoundState` (bridge mark, "Page not found", Go to jobs) for unknown pages, missing jobs (`app/jobs/[id]/not-found.js`) and the job page. EN/SW.
- Next Figma areas: the public site header (Figma logo, Internships and Community links, Post a job button), Apply with Daraja CV, then Community, Messages and Freelancer pages.

## Job views for employers (27 November 2026)

- New: job page views. `JobViewDay` (migration `20261127120000_job_view_days`) keeps one count per job per Tanzania day; the job page sends one view per browser per job per day; bots and unpublished jobs are not counted; no visitor data is stored (D-042).
- Employer overview now matches Figma fully: Live vacancies, Views this week (with change on last week), Applications, In review; Views column in "Your vacancies". The vacancy list shows views and applications per job; the admin job page shows views beside saves and applications.
- Admin overview rows now have Review and Approve, as in Figma. Approve opens the editor check; publishing still needs that check.
- Fix: employer-submitted vacancies could not be published from the overview queue because the button wrongly required an original source link (only imported jobs have one).
- Production needs the new migration; it runs with the next master build once the database is reachable.

## Figma employer and admin overviews (27 November 2026)

- Employer overview (`/employer`) follows Figma Desktop · Employer overview: "Karibu, {company}" header with Feature a vacancy and Post a job; four number cards (live vacancies with how many close this week, applications received on Daraja with new this week, in review, not approved); a "Your vacancies" table (status, applies, closing date, Edit); a navy featured-vacancy card using the price from Site settings; and the company profile card. On phones the table becomes compact rows. The sidebar promo is hidden on the overview so it does not appear twice.
- Admin overview (`/admin`) follows Figma Desktop · Admin overview: "Habari, Admin" with what is waiting; cards for waiting review (oldest age), employers to verify, live vacancies (+this week) and new candidates (7 days); "Vacancies waiting" as compact rows where Review opens the existing editor checks; Employers to verify; Job sources showing when each switched-on source last brought a job (Check after 2 quiet days); recent admin activity.
- `StatCard` now has an icon and a highlighted note; dashboard badges use soft tinted backgrounds (all dashboards).
- Not copied from Figma on purpose: vacancy view counts (Daraja does not record job views yet, D-040), and one-click Approve on the admin overview (publishing still needs the source check, D-029).

## Figma CV Builder editor (27 November 2026)

- `components/CvBuilder.js` now follows Figma Desktop · CV Builder: page header with Download PDF and Save CV; CV versions as chips with their ATS score, "+ New CV", Duplicate/Tailor and Delete; the editor split into seven steps (Details, Summary, Experience, Education, Skills, More, Design) with Back/Next; experience and education as collapsible cards; skills as removable chips; right column with an ATS readiness ring, a plain checklist, the improvement tips and a live A4 preview with template chips. Same APIs, data and rules: facts stay the candidate's own, scores never promise shortlisting.
- The CV Builder strings are translated (EN/SW). New `download` icon.
- Fix: `GET /api/candidate/cv/[id]` now normalises stored content and theme, so an older or empty CV no longer crashes the editor.

## Figma candidate area: dashboard frame, My jobs and Profile (27 November 2026)

- `DashboardShell` (all signed-in roles) now follows Figma Desktop · My jobs: white sidebar with the Daraja bridge logo, "Candidate/Employer/Admin menu" label, mint active item, the signed-in user card with Sign out at the bottom; top bar with search, EN/SW, theme toggle, View site, notifications and help. Notifications and Help are flagged `inTopbar` in `lib/dashboard-navigation.js`, so the sidebar skips them while phone menus still list them. The candidate sidebar promo is gone (the menu already lists the CV Builder); the employer featured-vacancy card stays (D-036), restyled light.
- My jobs: search and Saved/Applied/Closed chips on one row, each job shown with the shared `JobCard` row (logo/initials, facts, days-left pill, Remove / Withdraw), and a job-alerts reminder. `JobCard` gained `actions`, `status` and `linked`: a card with its own buttons becomes a box whose title link covers the card, so buttons are never nested in a link.
- Profile: Figma header card (navy cover, initials avatar, name, headline, location and email, Edit profile and settings), amber completion notice, then Work experience beside Skills and My CVs (all from the candidate's own CVs). The old Experience/Skills/CVs tabs were removed.
- Dashboard primary buttons and active chips use deep teal with white text, as in Figma. New icons: location, mail, edit.
- Not built: Figma's Messages menu item (no backend yet, D-040).
- Validation: `npm test` 491/491, ESLint clean; desktop light/dark and iPhone 13 checked with a local signed-in candidate.

## Figma sign in, sign up and onboarding (27 November 2026)

- `/auth/signin`, `/auth/signup` and the password pages share one rebuilt `AuthLayout` following Figma Desktop · Sign in: a navy Daraja brand panel ("Kazi na fursa, mfukoni mwako.", three real feature points, two job-seeker photos exported from the Figma file to `public/images/auth/`), and a form side with EN/SW switch and Privacy · Terms at the bottom. Phones get a slim navy brand strip with the two faces instead of the panel, and space for the mobile dock.
- Owner's standing sign-in rules (D-041): no Sign in/Sign up tabs (sign-up account type is two option cards); Google and Apple full-width first, then LinkedIn; email behind one "Continue with email" / "Sign up with email" button with no fields until tapped (it opens automatically after an error or when no social provider is configured); a "Last used" badge on the last method, remembered in this browser only (`localStorage`, nothing sent to the server); no "Welcome back" style copy.
- One owner for social buttons: `components/auth/ProviderButton.js` replaces `GoogleButton`, `LinkedInButton` and ChatGPT's `AppleButton`. New `EmailOption`, `LastUsed` and shared `components/ui/DarajaLogo.js` (bridge mark + DARAJA AJIRA wordmark).
- Brought in from ChatGPT's unmerged `feature/userflow-candidate-my-jobs-20261118` (only the sign-in parts): opt-in Apple provider (`AUTH_APPLE_ENABLED`, no automatic account linking), the exact Apple form-POST callback exception in `app/api/auth/[...nextauth]/route.js`, `docs/APPLE_SIGN_IN_SETUP.md`, `config/apple-auth.env.example`, `npm run auth:apple:check`, and the onboarding step: newly verified or newly signed-up candidates land on `/account/profile` to set up their profile. Apple stays hidden until it is configured on the server. The branch's candidate-career page changes were not taken because the dashboards work already replaced those pages.
- All new text has Kiswahili. Validation: `npm test` 491/491, ESLint clean; desktop 1440 light/dark and iPhone 13 (SW) screenshots checked, no horizontal scroll, no page errors.

## Figma public discovery redesign: Home, Jobs and Job detail (27 November 2026)

- Claude took over continued Ajira development from ChatGPT. This work is built on top of ChatGPT's unmerged `feature/user-dashboards` branch (Phase 1 Figma foundation: Inter + Plus Jakarta Sans, tokens, Apple-style dark mode, EN/SW, role dashboards), so it reuses its tokens, `useT`/`getServerT` translations and `SaveJobButton`.
- UI source: Figma file "Daraja — UI/UX Design" (pages `UI Design` 30–35 and `Desktop & Tablet`: Discover (guest), Job list, Job detail). The mint hero uses `--color-primary-soft`.
- Homepage (`app/page.js`) now follows Desktop · Discover (guest): mint "Karibu! Find your next job." hero with the live open-job count, keyword + location search, popular-category chips, "Newest jobs" tiles (mobile: swipe rail), "Closing soon" list (new `getClosingSoonJobs` in `lib/home-stats.js`, nearest stated deadlines, de-duplicated against newest), and a sidebar with "Make it yours" (real features only), the WhatsApp channel and the employer CTA. Browse by category stays. The decorative `HomeHeroBridge` and the "how it works"/CTA bands were removed; `JobAlerts` remains on `/jobs`.
- `components/ui/JobCard.js` is still the single job card owner, now with `variant="row"` (Figma list row; mobile row with divider + facts) and `variant="tile"`. Only stated facts render (D-029); deadline pill shows "N days left" (amber at ≤4 days).
- `JobBrandMedia` falls back to an employer initials badge (e.g. "PM") instead of the Daraja icon, as in Figma.
- `/jobs`: breadcrumb, "Jobs in Tanzania" header with count and job-alert link, keyword + location search, Filters sidebar with radio option lists (job type, popular locations, status) and category select, "Showing x–y of N", numbered pagination. Mobile keeps the centered filter sheet.
- `/jobs/[id]`: Figma header card (initials/logo, title, Featured, company, meta, deadline pill, Apply now, Save, WhatsApp share), facts sidebar (salary only when stated, type, location, experience, openings, category, deadline) and employer card, description card with "Apply for this role" box (email fallback, Tailor CV, no-fees note) and "Before you apply" guide. Apply routing/tracking unchanged.
- Save on the job detail reuses the existing `SaveJobButton` owner (saved-jobs API; signed-out visitors are sent to sign in). All new text is translated (new Kiswahili strings in `lib/i18n.js`; the unused `HERO_HEADLINE` was removed) and all colours use the light/dark tokens.
- Not built (no backend yet, D-040): Figma's Nearby/Matches tabs, match %, reviews tab, messages/community icons, and the bottom-dock change to Discover/My jobs/CV/Profile.
- The job detail header no longer carries the search box (not in the Figma job-detail frame; with EN/SW and theme controls it pushed "Post a Job" off-screen at 1440px). Job detail, Save and the experience labels are now translated too.
- CI security gate: a new high advisory in `effect` (GHSA-7589-6fvf-x4pw, `effect <=3.22.0`, pulled in by `prisma` → `@prisma/config`) failed `npm audit --omit=dev --audit-level=high` on PR #243 (it would fail on master too). Fixed with an `effect: 3.22.5` override (latest patched 3.x); `npm audit` now reports 0 vulnerabilities, `prisma generate`/`validate` pass.
- Validation (sandbox, local Postgres with sample jobs): `npm test` 483/483. `psrs-notice.test.js` "individual PSRS roles match only exact title, institution and date" had started failing on master because its fixture notice closes on 19 Nov 2026; the test now passes a fixed clock (`NOTICE_OPEN_AT`) as the existing `now` argument, so it no longer depends on today's date. ESLint clean. Checked desktop 1440px light and dark, and iPhone 13 in Kiswahili; no horizontal scroll and no page errors. Functional checks: home location search → `/jobs?location=Mwanza`, type filter updates URL/results, signed-out Save → sign-in. `next build` could not fetch Google Fonts in the sandbox; CI/Vercel build is the build gate.

## Fursa discovery review reader (16 November 2026)

- Adapted PR #186's feed reader to current strict publication rules, using the existing fursa-tanzania identity, runner and review queue. No automatic publication, employer-link fetching, copied descriptions or new infrastructure.
- Live read-only dry run: 30 leads held for review, no failures. The feed includes SBC Digital Marketing Professional with its 19 November deadline and sbc-recruitment@sbc.co.tz. No production database changes.
- Local validation: 475/475 tests pass; ESLint and Prisma validation pass. Build/CI evidence is recorded on the PR before release.
- Separately reviewed #227 against current master: deployment/cron tests pass 17/17. Automatic approval review blocked its production-impacting merge pending explicit owner approval. Production queue acceptance remains pending approved merge and scheduled runner.

## Owner-approved vacancy: SBC Digital Marketing Professional (16 November 2026)

- Owner confirmed verification and explicitly authorised publication. Added one record through the existing owner-vacancy publisher, with SBC Tanzania Limited, Dar es Salaam, full-time, 19 November deadline and sbc-recruitment@sbc.co.tz (subject: Digital Marketing Professional).
- Existing parseOwnerVacancy validation passed for the content, category, deadline and subject-encoded mailto. Source reference and approval evidence are retained in the JSON. No application code, schema, cron, provider or scraper configuration change.
- Production publication and live readback are pending the normal publish workflow; PR #236 records final evidence.

## Current batch: explain original-notice verification blockers

- Read-only inspection of the current public PSRS vacancies page confirms the earlier 10 November audit: the visible rows show position, institution, closing date and Login to Apply, without public vacancy-detail links. Missing detail URLs remain review-only leads; this is not a Chromium installation failure.
- The existing `enrichOfficialAjiraJobs` owner now counts missing detail URLs, unavailable detail pages (including failed renders), unsafe redirects and incomplete/conflicting facts. Each unverified notice gets one aggregate reason; raw exception text is not included.
- `collectAjiraJobs` carries the counters into the existing health JSON, and the runner warning and GitHub health summary expose them. Existing verification/publication decisions, editorial approval, application destinations and production data are unchanged.
- Validation: all 467 tests pass with the real generated Prisma client; the 22 focused Ajira/health tests pass. Lint/build validation is recorded in the PR checks. No schema, cron, provider or production change in this branch.
- Remaining source dependency: a public official role-level notice or documented feed is needed to verify listing-only leads. Existing PSRS PDF tools remain manual-review aids; no guessed IDs, authenticated scraping or automatic PDF approval was added. ReliefWeb HTTP 406 remains a separate source availability issue.

## Current objective

Build Daraja into a secure Tanzania-first work marketplace through small,
tested vertical releases. The current priority is Phase 0 security and privacy
hardening before expanding candidate CV, employer, freelance, payment or AI
workflows.

## Current batch: Phase 1 design foundation (D-039, D-025)

- Owner approved the Figma design (phone, tablet, desktop, Daraja CV, dark mode, prototypes, user flows) on 18 Nov 2026; Phase 1 implements it step by step.
- Step 1 (this change): Material Symbols icons in `NavIcon`, `CategoryIcon` and the job card (bookmark/clock); fonts Inter + Plus Jakarta Sans replace Poppins (`app/layout.js`, `--font-daraja`, new `--font-display` for headings); tokens aligned to Figma (radius input 8 / card 12, borders, text colours) and new status/link tokens.
- All raw hex colours in component CSS and inline styles moved to tokens (about 190 values; CV paper preview and brand-specific colours like WhatsApp green kept). `color: var(--color-navy)` on text became `--color-text` so text stays readable in dark mode.
- Dark mode: Apple-style palette in `styles/tokens.css` (device setting by default), `components/ThemeControls.js` (header moon/sun button and Device/Light/Dark in Account settings), no-flash inline script in the root layout, theme colour for both schemes.
- Home hero headline spacing adjusted for the taller Plus Jakarta Sans.
- Checks: `npm test` 396 pass, 12 fail (the known Prisma-environment suites); lint clean; light and dark screenshots of home, jobs and account settings on desktop and phone checked in the local preview.
- Security: Next.js 16.4.1 -> 16.4.6 (npm audit: moderate cache-leak advisories fixed from 16.4.5); `npm audit --omit=dev` now reports 0 vulnerabilities. eslint-config-next stays 16.3.6 so lint rules do not change in this fix.
- Step 2: English/Kiswahili switch (D-039). `lib/i18n.js` (English text as keys, Kiswahili dictionary, English fallback), `components/LanguageProvider.js` (root layout reads the `daraja-lang` cookie, so pages render in the chosen language without a flash; `<html lang>` follows), `components/LanguageSwitch.js` (EN | SW in the header, English/Kiswahili in the phone menu and Account settings). Translated: header, footer links, dashboard sidebar, phone dock and menus, theme and language settings. Page content follows step by step; Kiswahili wording needs a fluent reviewer before launch. Test: `test/i18n.test.js`.
- Step 3: Kiswahili page content (D-039). `translate()` now fills `{n}`-style placeholders; server pages use `getServerT()` from `lib/i18n-server.js`, client components `useT()`. Translated: home (hero headline per language in `HERO_HEADLINE`), job cards (deadline, posted, experience, job type), jobs page (search, filters, results, paging), job alerts block, footer and visitor counters, sign in and sign up (layout, forms, Google/LinkedIn buttons, errors), and category names for display only (links and filters keep the English name). Still English: job detail page, account and dashboard pages, messages returned by the server. Kiswahili wording needs a fluent reviewer before launch.
- Merged master (16 Nov: SBC vacancy, Fursa discovery reader, Ajira notice counters, staging DB-credential isolation) into this branch; only PROGRESS.md conflicted (both kept).
- Heading spacing for Plus Jakarta Sans: the Poppins-era tracking (-0.035 to -0.045em) collapsed word gaps ("Latestjobs") and pushed the hero headline into the lead line. Display headings now use -0.02em (home, jobs, job detail, PageHero), the hero headline wraps at 640px into three lines like production, with more space under it.
- Next steps: translate page content, desktop/tablet layouts and role menus from Figma (incl. freelancer), sign-in with Apple/LinkedIn, guest sign-in prompts, CV Builder steps; then Daraja CV, freelancer proposals, messaging and community (need new tables and a Neon restore point first).

## Current batch: dashboards for every signed-in role (D-038)

- Owner request (13 Nov 2026, from the live `/employer` page): a stuck "Test Vacancy - Please Ignore" read "Closes 31 Oct 2026" after that date, could not be edited or closed, and the dashboards had no login/profile/settings/sign-out entry points. Reference: a job-seeker dashboard with a dark sidebar, top bar, stat cards, donut chart and lists; keep Daraja colours; one menu per role, also on the phone dock.
- One frame for admins, employers and candidates: `components/dashboard/DashboardShell.js` (navy sidebar, Settings/Help/Sign out, promo card, top bar with search, bell for candidates and the signed-in name), mounted by the `/admin`, `/employer`, `/post-job` and `/account` layouts through `DashboardFrame`. Role menus have one owner, `lib/dashboard-navigation.js`, read by the sidebar and the phone "More" sheet; `activeMenuHref` highlights exactly one item. `AdminShell`, `WorkspaceTabs`, `CandidateAccountTabs` and `EmployerPortalTabs` were removed; `components/admin/AdminUi.js` and `admin.module.css` moved to `components/dashboard/` and gained the dashboard cards (stats, donut, lists, notices, days-left badges).
- Employers: new overview at `/employer`, `/employer/vacancies` (filters; edit and send again draft, in-review or not-approved vacancies; close any open one, audited `JOB_WITHDRAWN_BY_EMPLOYER`), `/employer/vacancies/[id]` and `/employer/profile`. Past closing dates read "Closed <date>", and a published vacancy past its closing date is Closed, as on the public board. Creating and editing share `parseEmployerVacancy` (`lib/employer-vacancy.js`). `publishesWithoutReview` (`lib/employer-access.js`) is the one trusted-employer rule; trusted employers see "Publish vacancy" and their instant publish now refreshes the public job lists. Suspended employers are not shown the paid promo card.
- Candidates: `/account` is a real dashboard (applications donut, closing-soon saved jobs, recent applications, saved jobs, CV and alert status; the old `/account/career` page redirects there), plus `/account/applications` (withdraw while pending or in review) and `/account/saved`. Job pages have a Save button for accounts whose menu has Saved jobs. `/account/settings` serves every role (sign-in methods, password link, notifications, data, sign out).
- Phones (task-first navigation, refined over two owner-shared UX reviews): every dock tab opens a page and only More opens a menu. Candidates: Discover, My jobs (`/account/jobs`: Saved, Applied and Closed tabs with search, replacing the separate Saved jobs and Applications pages, which now redirect), CV (CV Builder), Profile (`/account/profile`). Employers: Overview, Vacancies, Post job (solid navy action button), Account (`/employer/profile`). Admins: Overview, Jobs, Employers with pending-review badges (`lib/admin-queue.js`, one cached count per request, also used by the admin sidebar and overview), More. Profile and Account pages follow the owner's Makarya reference: centred identity, a gear menu (`components/dashboard/ProfileMenu.js`) for Edit (`/account/profile/edit`, `/employer/profile/edit`) and Account settings, and for candidates Experience, Skills and CVs tabs from their own CVs; Account settings is a short list ending with Sign out; the admin More sheet lists Post a job and Users, then rarely used tools as compact links, then Sign out; the visitors' More says job alerts need a free account. Shared menu pieces live in `components/ui/MenuList.js`. Labels read "About Daraja" and "WhatsApp Channel"; menu labels use normal weight. The phone header no longer repeats the account icon (visitors get Sign in, candidates the bell), and phone dashboards drop the duplicate avatar. Dashboard sidebars hide at the dock's 760px breakpoint so tablets always keep a menu. Fixed the "Privacy choices" button rendering at 16px. The header link for signed-in users now reads "Dashboard" and respects the employer-portal switch (`roleHome`).
- Not in this batch (needs new tables and a Neon restore point first): Apply on Daraja, the employer applicant list, interviews and messages.
- Tests: updated the navigation, employer, candidate, CV, feature-flag, skip-link and UI-system suites for the new structure and added behaviour tests for `parseEmployerVacancy`, `vacancyState`, `vacancyFormValues` , `activeMenuHref` and the phone tabs (`secondaryMenuSections`). `npm test`: 396 pass; the 12 failures are the existing suites that need a generated Prisma client (blocked in the sandbox; CI generates it). ESLint clean. Production build (`next build --webpack`, stubbed database) passes; every role checked visually at desktop, tablet and iPhone widths, including each phone menu.
- No schema change, no migration, no provider or cron change.

## Current batch: employer workspace fixes and page titles

- Bug (reported from the live `/employer` page, 13 Nov 2026, signed in as the owner admin): "Post a Job" sent admins to `/post-job`, which redirected to the employer profile form; `POST /api/employer/profile` refuses admin accounts ("Account is not eligible"), so admins hit a dead end. `postJobHref(role)` in `lib/platform-roles.js` now owns where "Post a Job" leads (admins: `/admin/jobs/new`); `SiteNav`, `MobileDock` and `/post-job` use it. `/employer` shows admins (without an employer profile) shortcuts to post a job, review employers and the review queue instead of the profile form.
- The profile form's "Submit for verification" button sat in the two-column form grid and stretched into a large block; it now uses the `portal-actions` row like the vacancy form. Company name is full width; industry and website are marked optional.
- `/employer` now has guidance for every verification state (not started, pending, verified, rejected, suspended). Rejected employers see Daraja's note and a pre-filled form to send corrected details (the existing upsert path); suspended employers see the note and a contact link. `getActor` also selects `industry`, `website` and `verificationNote` for this.
- Suspended employers can no longer reset an administrator's decision by re-posting their profile, or send/resubmit vacancies: `isSuspendedEmployer` guard in `app/api/employer/profile`, `app/api/employer/jobs` and `app/api/employer/jobs/[id]` (403), and `/post-job` redirects them to `/employer`. See D-037.
- "Your vacancies" is a styled card list with status badges (Live, In review, Not approved, Closed, Draft). Admin notes were forced into Title Case by `text-transform: capitalize`; notes and statuses are now shown as written. List bullets restored (Tailwind preflight removed them). Employer copy rewritten in plain language; candidate-privacy meaning unchanged.
- `/post-job`: the "How candidates apply" radio buttons inherited the 46px text-input box style and rendered as huge circles; they are now two tappable options. Plain-language hero/intro; success message says "live" for trusted employers' auto-published vacancies.
- Workspace tabs (`components/ui/WorkspaceTabs.js`, shared with candidate tabs) now mark the current tab (`aria-current="page"`). "Create vacancy" is hidden until the account can create one.
- Page titles: 15 pages set titles ending in "| Daraja" while the root template adds "| Daraja" again ("Employer workspace | Daraja | Daraja", all admin pages, sign-in, account pages, advertise, missing job). The suffix was removed from those titles; a regression test in `test/platform-quality.test.js` rejects new ones. `/employer` is now `noindex` like `/post-job`.
- Tests: `test/employer-ui.test.js` (rewritten for the new states), `test/platform-roles.test.js` (`postJobHref`) and the title test. `npm test`: 378 pass; the 12 failures are the existing suites that need a generated Prisma client (Prisma engine download is blocked in the sandbox; CI generates it). ESLint clean. Production build (`next build --webpack`) passes with a stubbed database client; every employer state, admin view and `/post-job` checked visually at desktop and iPhone widths.
- No schema change, no migration, no provider or cron change.

## Current batch: admin settings validation per format

- Bug (reported from the live admin, 10 Nov 2026): every text site setting was validated as an email sender, so the new "Bookings WhatsApp number", "M-Pesa Lipa Namba" and "Lipa Namba account name" could not be saved; number settings showed a "follower count" error.
- Each text setting in `lib/features.js` now declares `format` (`email`, `phone`, `digits`, `plain`) and `app/api/admin/settings/route.js` validates by it. Phone numbers accept `+255 ...` and are stored as digits; Lipa Namba is digits only; account name is plain text. Number errors now say "Enter a whole number".
- Tests in `test/featured-promotion.test.js` run the real validator against these inputs; related tests pass 24/24.

## Current batch: cron guard aligned with manual deploys (SERVER_RULES Rule 1)

- Conflict fixed: `SERVER_RULES.md` Rule 1 forbids timed deploy cron jobs, but the October cron guard in `ops/cpanel/deploy.sh` still listed the 5-minute `auto-deploy.sh` line as required and would have re-added it during any manual deploy.
- `required_cron_lines` now enforces only the MZH scheduler and MZH backup lines; a test asserts the guard never mentions `auto-deploy.sh`.
- `AGENTS.md`, `CLAUDE.md` and `ops/cpanel/README-auto-deploy.md` now list two locked MZH lines and state that Ajira deploys are run manually once per release.
- `test/cron-guard.test.js` and `test/cpanel-deploy.test.js` pass 17/17.

## Current batch: paid featured jobs (D-036)

- `/advertise` now sells a paid "Featured job" package (WhatsApp Channel post + Featured on Ajira) instead of the TZS 0 pilot. Price, days, bookings WhatsApp number, Lipa Namba and account name are admin settings under "Paid job promotion"; empty WhatsApp/Lipa values hide those details.
- Admins set "Featured until" on the job edit form after payment; `parseFeaturedUntil` sets `featured` and `featuredUntil` (end of day EAT) and an empty value removes the badge. `expireFeaturedJobs` clears expired placements in each scraper lifecycle run.
- Additive migration `20261110090000_job_featured_until` adds `Job.featuredUntil`.
- Monetag setting help text no longer says to keep it off; the owner switches it on in `/admin/settings`.
- Tests: `test/featured-promotion.test.js` (new) and the advertise-page test in `test/whatsapp-recruitment-pilot.test.js` (updated); related admin/public-job tests pass 26/26 and ESLint is clean. DB-backed suites need a generated Prisma client (CI).

## Current batch: closed-job links and branded 404

- Google Analytics (8 Oct - 4 Nov 2026) showed 45 views of the bare "404: This page could not be found" page. Cause: expired vacancies are archived (`active: false`) and `findPublicJob` only reads active jobs, so job links shared on WhatsApp, search results and bookmarks returned Next.js's default 404 once a job closed.
- `lib/public-job.js` now also owns `findClosedPublicJob` (published, archived jobs, minimal fields, same cache tag). `app/jobs/[id]/page.js` renders `components/ClosedJobNotice.js` for those URLs: job title, employer, closing date and links to current jobs in the same category, all jobs, the sector guide, career guides, WhatsApp and alerts. No application link is shown. Old/legacy ids redirect to the closed job's slug.
- Closed job pages are `noindex, follow` with a "Closed: ..." title, so they do not count as thin indexed content; no JobPosting JSON-LD is emitted for them.
- `app/not-found.js` replaces the framework default 404 with a branded `ContentPage` (noindex) linking to jobs, sectors, career guides and contact.
- `test/closed-job-links.test.js` added; `test/job-detail-ui.test.js` updated for the new not-found branch. Related job tests pass 15/15 and ESLint is clean on changed files. (The sitemap test needs a generated Prisma client and fails only in environments without one.)

## Current batch: dynamic admin (D-035)

- 2026-10-22: admin can add / edit / test / remove job websites, manage categories (add, rename, reorder, hide, delete), edit site settings and review rules, trust verified employers, and bulk-moderate jobs. Settings page `/admin/settings`.
- Mobile clean-up: admin drawer, stacked tables, compact row menus; one-line privacy banner and leaner job details on phones.
- Migration `20261022090000_dynamic_admin_sources_categories_settings` (additive: Category, SiteSetting, ScraperSourceSetting columns, Employer.autoPublish). Take a Neon restore point before merging.
- Tests: 376 pass; lint clean; production build passes.

## Current batch: accounts and admin dashboard

- 2026-10-21 (D-034): new `/auth/signin` and `/auth/signup` (Candidate / Employer tabs), `/auth/check-email`, `/auth/forgot-password`, `/auth/reset-password`; API in `app/api/account/*`. Email-link sign-in removed; existing email-link users set a password via "Forgot password".
- Header shows Sign in / Create account (or My account / Admin panel); mobile "More" sheet too.
- `/admin` rebuilt as a sidebar dashboard: Overview (stats, review queue, activity), Jobs (search/filter/paginate, post, edit, publish, archive, delete), Users (role, suspend, reinstate, delete), Employers (add, edit, verify, reject, suspend), Categories (counts, move jobs), Sources (on/off per scraper).
- Migration `20261021120000_admin_suspension_and_source_settings` (additive): `User.suspendedAt/suspendedReason`, `Job.adminEditedAt`, `ScraperSourceSetting`. Take a Neon restore point before merging; the release workflow applies it.
- Email: `RESEND_API_KEY` plus `ACCOUNT_EMAIL_FROM` (falls back to `JOB_ALERTS_FROM_EMAIL`) must be set in cPanel for sign-up confirmation and password reset; without them sign-up asks people to use Google.
- Tests: `test/password-accounts.test.js`, `test/admin-dashboard.test.js`, updated auth/admin UI tests; 370 pass locally; production build passes.

## Current batch: admin dashboard and roles

- 2026-10-21: owner reported landing on the candidate account; the owner user had the default JOB_SEEKER role and `/admin` was hidden behind `EMPLOYER_PORTAL_ENABLED` (off in production).
- Owner email is now always admin (D-033), granted once and audited in `auth.js`; `lib/platform-roles.js` owns owner emails and role dashboards.
- `/admin` works without the employer portal (employer queue still gated) and gains "Users and roles": search users, change Candidate/Employer/Admin via `app/api/admin/users/[id]` (admin-only, same-origin, rate-limited, audited; no self or owner changes).
- `/account` redirects admins to `/admin` and employers to `/employer` when the portal is on.
- Tests: `test/platform-roles.test.js`; `test/request-security.test.js` covers the new route.

## Current batch: scraper field-label titles (AjiraWeb)

- 2026-10-21: AjiraWeb email-application posts with a "label | value" summary table (Employer / Position / Location / Deadline) were read as a vacancy list, so each label became a job title (live example: "Employer at Tata Africa Holdings Tanzania", description "Posts: Tata Africa Holdings (Tanzania) Ltd"). `extractEmailApplicationJobs` in `scraper/sources/ajiraweb.js` now recognises summary tables and uses them for title, company, location and deadline instead.
- Safety net in `scraper/lib/job-policy.js` (`isFieldLabelTitle`): any source producing a bare field-label title is held as PENDING_REVIEW, never auto-published.
- Tests: new cases in `test/ajiraweb.test.js` (pass) and `test/job-publication-policy.test.js`.
- Remaining: already-published label-titled jobs ("Employer", "Position", "Deadline" …) need hiding/correcting from the admin panel; not yet deployed.

## Current batch: homepage redesign (JobBoard-style layout)

- 2026-10-14: homepage sections restyled after the Colorlib "JobBoard" layout (design only, no template code or images). The existing hero (light canvas, bridge animation, search) is kept unchanged by product-owner decision. New: teal stats band with four big counters; new "Latest jobs" list (6 newest public jobs via `getLatestJobs()` in `lib/home-stats.js`, shared `JobCard`); categories; how-it-works; navy "Looking for a job?" band linking to job alerts.
- Site font switched from Poppins to Nunito (JobBoard's typeface) through the single `next/font` instance in `app/layout.js` and the `--font-daraja` token; D-025 updated.
- Phone navigation unchanged: top bar shows logo, notifications and profile only; the bottom dock is the sole menu.
- Job card titles: max two lines with ellipsis (full title in `title`), phone cards use the h4 step (18px) and the title spans the meta column so long deadlines no longer squeeze it.
- Not yet verified on production; deploy pending.

## Current batch: homepage category section redesign

- 2026-10-14: "Browse by category" cards now show a line icon on a tinted tile per category (`components/CategoryIcon.js`), the live open-job count, and are ordered busiest first ("General" last). Empty categories read "New roles soon".
- `lib/home-stats.js` adds `categoryCounts` (one `groupBy` on the public-job filter, inside the existing 5-minute cache).
- Layout: compact horizontal cards (4 columns desktop, 2 tablet), two-column stacked tiles on phones instead of the horizontal scroller. The unexplained mint "featured" tint was removed.
- Tests: `test/home-categories.test.js` (every category has an icon; counts wired in).

## Current batch: job SEO (Google for Jobs, sitemap, titles)

- 2026-10-12: job pages now emit `JobPosting` JSON-LD (`lib/job-seo.js`) when the vacancy has a full description (250+ characters, not "View the official…"), is not expired and has a posting date. Thin listings get no markup, per Google's job posting guidelines.
- Job page titles are now "Role at Employer – Location | Daraja Jobs" (absolute title, so the template no longer drops the suffix).
- `app/sitemap.js` adds every open published job (up to 5,000), regenerated hourly (`revalidate = 3600`); static entries moved to `staticSitemapEntries()`.
- Tests: `test/job-seo.test.js`; `test/platform-quality.test.js` uses `staticSitemapEntries`.
- Note: the earlier "broken /jobs/page-<hash>" finding was a false alarm (Next.js chunk file paths in page source, not real links).
- Next: thin scraped job descriptions still block markup for many jobs; improving descriptions will unlock Google for Jobs for more vacancies.

## Current batch: Monetag paused for AdSense review

- 2026-10-12: AdSense application returned "Meet AdSense program policies". Monetag In-Page Push and Vignette are paused (D-032 update) so the re-review sees a clean site.
- `app/layout.js` passes Monetag zones only when `NEXT_PUBLIC_MONETAG_ENABLED=true`; privacy wording adjusted; `test/google-services.test.js` checks the opt-in.
- Remaining AdSense blockers to fix before resubmitting: thin scraped job descriptions (many say only "View the official ... vacancy") and links to `/jobs/page-<hash>` and `/career-guides/page-<hash>` that return 404.
- To switch Monetag back on after approval: set `NEXT_PUBLIC_MONETAG_ENABLED=true` in cPanel and rebuild.

## Current batch: employer portal ready to switch on

- Employer vacancy form now asks for a closing date (end of day, Tanzania time) and one application method: email or an https application page. `app/api/employer/jobs/route.js` rejects submissions without them, so employer jobs never reach the site with a broken Apply button. Validation is shared with owner vacancies (`parseApplicationDetails` in `lib/owner-vacancy.js`).
- `/admin` now has three queues: employers waiting for verification (Verify / Reject with reason, using the existing audited route), vacancies waiting for review, and live vacancies (searchable, "Remove from site" with a reason) so wrong scraped records can be taken down without database access.
- Publishing an employer-submitted vacancy is refused until that employer is verified.
- `/employer` lists the signed-in employer's own vacancies with status, closing date and rejection reason.
- Tests: `test/employer-portal-launch.test.js`.
- To go live: set `EMPLOYER_PORTAL_ENABLED=true` in the cPanel Node.js app environment and restart. The owner account must already have the ADMIN role to use `/admin`.

## Current batch: Monetag for every visitor

- Owner decision (D-032 updated): Monetag In-Page Push and Vignette now load for all visitors, not only after "Accept", because ads fund free vacancy posting. Google Analytics and AdSense stay consent-gated.
- Banner and privacy policy wording updated to say Monetag ads show to everyone.
- `test/google-services.test.js` now checks Monetag is not consent-gated while AdSense still is.

## Current batch: owner-posted vacancies

- The live site had no working way to post a job: `/post-job` and `/admin` sit behind `EMPLOYER_PORTAL_ENABLED`, which is off in production.
- New `content/vacancies/*.json` (one file per job) published by `scripts/publish-owner-vacancies.js` through the "Publish owner vacancies" workflow on merge to `master`. Jobs are `source: "daraja"`, `PUBLISHED`, keyed by file name (reruns update, never duplicate), audited as `OWNER_VACANCY_PUBLISHED/UPDATED`.
- First vacancy: Radio Presenter & Content Creator (new radio station, Dar es Salaam), email application, deadline 21 October 2026.
- Validation in `lib/owner-vacancy.js`; tests in `test/owner-vacancy.test.js`.
- Next: an owner-only "Post a vacancy" page so posting does not need GitHub.

## Current batch: cron lock and guard fix

- 2026-10-08: the Ajira deploy and MZH backup cron lines were missing again (deleted after 06:50 UTC on 2026-10-07, while only the MZH scheduler line survived). Both were restored in cPanel; the release with Monetag deployed at 06:25 UTC.
- Root cause of the guard not helping: `ensure_required_cron` read its lines through process substitution (`< <(...)`), which fails in cPanel cron shells ("/dev/fd/62: No such file or directory"), so it never restored anything. It now reads a temporary file; `test/cron-guard.test.js` forbids process substitution in `deploy.sh`.
- `AGENTS.md` now has a locked "Shared cPanel cron jobs" section (also referenced from `CLAUDE.md`, `GEMINI.md` and the auto-deploy README): never replace the whole crontab, keep the three required lines, back up and verify around any change.

## Current batch: Monetag ads (AdSense-safe formats)

- Ajira is verified on Monetag (site 3521615) using `public/sw.js` and the `monetag` meta tag.
- Added In-Page Push (zone 11974650) and Vignette (zone 11974652), loaded by `PrivacyControls` (consent-gated at first; now shown to all visitors, see above). No Onclick/Popunder/MultiTag, per D-032, so AdSense stays compliant.
- CSP allows only the named Monetag domains for scripts, connections and frames.
- `test/google-services.test.js` checks the formats stay consent-gated and that no pop-under tag is added.

## Current batch: production cron guard and watchdog

- Root cause found on 2026-10-07: on 2026-10-04 the cPanel crontab was replaced wholesale, silently removing the Ajira auto-deploy, MZH scheduler and MZH daily backup jobs. Ajira stopped receiving releases and MZH backups stopped.
- `ops/cpanel/deploy.sh` (downloaded fresh from each verified release by the installed runner) now runs `ensure_required_cron` on every 5-minute run: it re-adds any missing required line, leaves all other lines untouched, saves the previous crontab as `crontab.before-guard-<UTC>` and never blocks a deployment. MZH lines are only enforced when MZH is installed; the backup line is `0 0 * * *` (server time), matching the job restored in cPanel on 2026-10-07. `touch /home/darajaco/.daraja-deploy/cron-guard.disabled` pauses the guard deliberately.
- `.github/workflows/production-watchdog.yml` checks every 30 minutes that Ajira runs the latest published release, that both sites respond and that ads.txt and the AdSense meta tag remain; GitHub emails the owner on failure.
- Limitation: if the deploy line itself is removed, the guard cannot run until it is restored; the watchdog reports that case.
- `test/cron-guard.test.js` executes the guard against a fake crontab (empty, partial, idempotent, no-MZH and paused cases) and validates the watchdog.

## Current batch: "Before you apply" guidance on job detail

- Job detail pages now show a Daraja-written "Before you apply" block inside the existing content card: who the role type usually suits, how this vacancy's application route works (Ajira Portal, email or employer page), a deadline reminder, a no-fees warning and links to the relevant career guide and sector page.
- `lib/job-quick-guide.js` derives the block only from structured job fields (source, application URL, type, experience, category, deadline); it never restates or invents vacancy requirements, which remain owned by `lib/job-description.js`.
- Styles live in the existing `job-detail.module.css`; no new route, component tree or data access.
- `test/job-quick-guide.test.js` covers Ajira, email, internship and General routes plus rendering; job-detail and quick-guide tests pass and ESLint is clean on changed files.

## Current batch: original career guides and sector pages (AdSense readiness)

- Added ten original Daraja career guides at `/career-guides` (Ajira Portal applications, CVs, application letters, interviews, job scams, email applications, first jobs, reading adverts, documents/referees, career growth). Each is 350+ words of Daraja-written guidance with a Swahili summary.
- Added `/sectors` with an editorial introduction, applicant tips and related guides for every public job category except General. Category names still come only from `lib/job-categories.js`; `lib/sector-guides.js` adds editorial copy and slugs and links to the existing `/jobs?category=` filter rather than a parallel listing.
- Both sections use the shared `ContentPage` layout, are listed in the sitemap and are linked from the footer.
- Purpose: give Ajira substantial original content beyond aggregated vacancy listings ahead of Google AdSense review.
- `test/career-content.test.js` enforces unique slugs, minimum length, Swahili summaries, full category coverage and valid guide links; the sitemap test was updated. Career-content and platform-quality tests pass 21/21 and ESLint is clean on changed files.

## Current batch: resilient cached job-detail reads

- The job-detail metadata, canonical redirect, page content and public job-detail API now share one short-lived cached public-job read instead of issuing separate Prisma queries for the same vacancy.
- The shared detail read reuses the existing `public-jobs` cache tag and 30-second cache window, so moderation invalidation and public-list caching remain aligned.
- Transient Neon database reachability errors are retried a bounded three times before failing; non-retryable database errors still fail immediately.
- This removes the multiple near-simultaneous database reads that could leave a streamed job page on its loading shell when cPanel temporarily could not reach Neon.
- Focused job-detail and routing-contract tests pass 5/5 and ESLint is clean.

## Current batch: server-rendered job detail reliability

- Public job detail pages now load the published vacancy on the server and seed the interactive client with that data, so the position title, employer, content and Apply action do not depend on a second browser fetch after the page appears.
- The public job API and job page share one `lib/public-job.js` loader for active/published and legacy-slug resolution instead of duplicating the lookup rule.
- Client-side fetching remains only as a compatibility fallback when no server seed is supplied.
- This removes the persistent "Loading position..." failure mode seen in live browser verification and improves first render/indexability without changing application ownership or protected data boundaries.
- Focused job-detail/ingestion tests pass 7/7 and ESLint is clean.

## Current batch: application, typography and mobile navigation consistency

- External application destinations continue to be resolved at ingestion, with the shared resolver now following a bounded chain of up to four application/detail/login hops so Apply reaches the deepest verified working destination instead of stopping at an intermediate description page.
- Email-only vacancies still use the employer's verified `mailto:` application method, but clicking Apply now also reveals a copyable recipient/subject fallback when the browser or computer has no configured email handler.
- The floating mobile dock is now the single primary navigation owner across Daraja mobile routes; the mobile header does not expose a competing hamburger menu.
- Candidate/employer workspace tab navigation is hidden at phone widths so it does not appear as a second mobile menu.
- Poppins remains the single Daraja application UI typeface through `next/font/google` and `--font-daraja`. D-025 and D-027 now explicitly document the non-negotiable typography and one-mobile-navigation rules, and tests enforce both.
- Generated CV document font choices remain intentionally separate from the Daraja application UI font.

## Current batch: multi-position AjiraWeb vacancy integrity

- AjiraWeb email-application articles that contain several real roles now publish each role separately instead of turning editorial group headings such as "Administrative and Technical Professional Positions – 5 Posts" into a public vacancy.
- Hyphenated employer names such as "Abdulrahman Al-Sumait University" are preserved instead of being truncated at the hyphen.
- Table-based positions and bold academic role headings are extracted as individual vacancies; group/department headings are rejected as job titles.
- Each extracted vacancy keeps the source article as provenance and gets its own verified employer email application destination with a role-specific subject.
- Narrative deadline wording such as "deadline for submitting applications is 20 October 2026" is recognised and normalised without inventing missing dates.
- Regression coverage reproduces the reported SUMAIT article structure. The focused AjiraWeb test suite passes 8/8, and a live-feed dry run resolves 12 distinct SUMAIT role titles covering the article's 19 advertised posts with the correct employer, verified application email and 20 October 2026 deadline.
- No schema, authentication, payment, DNS or credential changes are included in this batch.

## Current batch: complete shared UI polish

- The shared Daraja navigation is now a white, sticky header on desktop and
  mobile so the header connects visually with the approved light hero system.
- The DARAJA wordmark keeps the teal brand treatment while the
  "Kazi Na Fursa Tanzania" line has more separation, stronger contrast and a
  lower baseline for legibility.
- The homepage hero title uses Poppins 700 with a stronger display hierarchy.
- Public homepage, jobs discovery, job detail, shared workspace heroes, footer,
  alerts, workspace shells and shared cards now inherit one content width,
  gutter system, section rhythm, radius/elevation language and responsive
  spacing from `styles/tokens.css`.
- Custom dark public job heroes were aligned to the same light warm-white
  surface used by the homepage and shared `PageHero`, while preserving Daraja
  teal, job data, application actions and accessibility.
- Shared navigation/search controls were retuned for the light header and the
  desktop navigation now stays sticky just like the mobile header.
- This batch changes visual structure only. Routes, permissions, scraper logic,
  database state, authentication, application destinations and job lifecycle
  rules are unchanged.

## Current batch: global Poppins, mobile bridge and compact consent

- Poppins now owns the shared `--font-daraja` token in the root layout, so
  public pages, protected workspaces, navigation, forms, buttons, filters and
  shared components inherit one typography system rather than page-specific
  font changes.
- The Daraja bridge animation is responsive instead of desktop-only. Tablet and
  mobile use a compact scaled composition with smaller category cards and labels
  while keeping the same CSS-only bridge/traveller sequence and reduced-motion
  behavior.
- Privacy consent now reads the saved choice before rendering, eliminating the
  reload/page-transition flash that made the prompt appear repeatedly.
- Accepted or declined consent is stored in both local storage and a one-year
  first-party cookie shared by `ajira.daraja.co.tz` and its `www` host.
- The consent prompt is now a compact global toast above the mobile dock with
  shorter copy and smaller Accept/Decline actions. It disappears after a choice
  and only reopens through the existing privacy-settings event.
- These changes are centralized in the root layout, design tokens and shared
  components; no route, scraper, database, authentication or job lifecycle
  behavior changes.

## Current batch: mobile hero and search responsiveness

- Mobile hero spacing and headline sizing are now tuned independently from the
  desktop composition instead of relying on a scaled-down desktop layout.
- At 640px and below, the headline no longer runs the desktop word-by-word rise
  sequence; the copy enters as one subtle block so wrapped text remains stable.
- Mobile search fields and the Find jobs button use explicit 16px typography,
  preventing focus-zoom behavior in mobile browsers and keeping controls at a
  consistent 48px height.
- Search is a compact single-column card on small screens with full-width
  controls and reduced shadow/spacing.
- Desktop hero animation, bridge behavior, search semantics and reduced-motion
  support are unchanged.

## Current batch: white hero reference canvas

- The homepage hero now matches the supplied five-second reference video with a
  clean warm-white canvas instead of the photo/grey background.
- Headline and supporting copy use dark neutral text on the light canvas while
  preserving the existing teal accent and animation timing.
- The desktop bridge remains the same server-rendered decorative animation, but
  its deck, hangers, labels and category cards are retuned for the light
  reference background so contrast remains intentional.
- Mobile keeps the same light hero canvas; the bridge remains hidden at 900px
  and below as before.
- The search form, categories, hero animation sequence, reduced-motion behavior,
  favicon, scraper, schema and application flow are unchanged.

## Current batch: Homepage hero animation

- The existing homepage hero in `app/page.js` now plays a five-second,
  CSS-only entrance: eyebrow, headline words, lead, search and popular links
  stagger in, the "forward." underline draws and the Find jobs button gets one
  highlight sweep.
- `components/HomeHeroBridge.js` adds a decorative Daraja ("bridge") visual on
  desktop: the bridge draws from Talent to Opportunity, travellers cross it and
  three real category labels appear. It is server-rendered, `aria-hidden`,
  hidden at 900px and below and has no client JavaScript.
- The headline animates by transform only (no opacity) so it stays visible for
  Largest Contentful Paint; all hero animation is disabled under
  `prefers-reduced-motion: reduce`.
- The search form, categories and links are unchanged. No schema, data,
  provider, credential or feature-flag change.
- Validation is completed by the protected PR workflow before merge; the
  separate invalid `public/images/daraja-career-hero.webp` asset remains out
  of scope for this animation PR.

## Current batch: original Daraja favicon

- The browser favicon now uses the exact 48x48 PNG supplied by the project owner
  at `app/icon.png`, using Next.js file-based metadata rather than an external
  URL or starter favicon.
- No third-party domain, generated replacement or unrelated brand asset is used.
- The 1024x1024 standard/adaptive icon files supplied in the same handoff are
  intentionally not wired yet because Daraja does not currently publish a PWA
  manifest; they remain separate from this focused browser-favicon change.
- This batch changes no route, schema, data, provider, credential or feature flag.

## Current batch: Phase 0 framework security and release gate

- Next.js is upgraded from `16.2.12` to the patched `16.3.3` release and
  `eslint-config-next` is kept on the same version. This responds to the
  25 August 2026 Next.js security release covering critical advisories
  `GHSA-2xp9-vwfh-vxw4` and `GHSA-p293-qw3h-jr36`.
- The refreshed production dependency graph reports zero runtime
  vulnerabilities with `npm audit --omit=dev`; the two high-severity findings
  shown by the full development install are development-only dependencies.
- The cPanel release workflow now runs `npm audit --omit=dev --audit-level=high`
  before tests/build, so a future high or critical production dependency blocks
  release publication.
- This batch changes no database schema, production data, provider credential,
  DNS setting or feature flag.
- Production activation remains pending until the merged safe release is
  published and `/api/health/release` reports its exact commit.

## Current batch: Phase 0 protected write boundary

- Existing candidate, alert, employer and administrator write routes keep their
  current server-side authentication, ownership and role checks; no parallel or
  replacement API was created.
- A single `lib/request-security.js` owner now rejects browser cross-site
  mutations using Fetch Metadata and Origin checks, requires JSON for protected
  JSON writes, validates actual UTF-8 payload size and returns non-cacheable
  security errors.
- Protected mutations have bounded per-client in-process throttling with
  `Retry-After`. This is defense in depth for the current single cPanel runtime,
  not a replacement for a future edge/distributed rate limiter.
- Candidate profile, saved-job, Daraja application, job-alert preference,
  employer profile/vacancy and administrator moderation writes now use that
  shared request boundary.
- The standards-compliant token-based one-click alert unsubscribe POST remains
  intentionally public and separate from authenticated JSON preference writes.
- This batch is schema-free and changes no production data, DNS, provider,
  payment, feature flag or credential.
- Pull request #84 passed cPanel PR workflow #33161209301 on 28 August 2026:
  tests, ESLint, Prisma schema validation, shell validation and the production
  build all completed successfully. Publishing/deployment steps were correctly
  skipped for the pull request.

## Current batch: Phase 0 authentication and session boundary

- Auth.js with the Prisma adapter remains the single authentication owner; no
  parallel authentication stack or replacement route was introduced.
- Database sessions now have an explicit seven-day maximum lifetime and a
  one-day update cadence instead of relying on implicit defaults.
- Auth.js POST operations pass through the shared protected-mutation boundary,
  while OAuth and passwordless-email GET callbacks remain handled by Auth.js.
- Mutation Origin validation no longer trusts forwarded-host headers. Accepted
  origins are derived from the actual request URL plus configured canonical
  `AUTH_URL`/`NEXTAUTH_URL` origins when present.
- This batch is schema-free and changes no provider credentials, production
  data, DNS, payment configuration or feature flag.
- Pull request #85 passed cPanel PR workflow #33161733478 on 28 August 2026:
  tests, ESLint, Prisma schema validation, shell validation, the production
  build, packaging and artifact upload all completed successfully. Release
  publication and cPanel handoff were correctly skipped for the pull request.

## Completed and verified

- Active, expired and all-job filtering with URL-preserved search state.
- Job-source automation runs hourly with isolated source adapters.
- Ajira Portal uses the official vacancy API and job-specific application URLs.
- AjiraWeb imports verified individual roles instead of generic roundup posts.
- Direct employer application links and professional email application links.
- Role-based job categorisation across the shared public category catalogue.
- Mobile job-detail content order:
  title, details, position description, application and related jobs.
- Consistent application CTA wording.
- Responsive email and WhatsApp subscription interface.
- Global browser-security headers, crawl controls and a public sitemap are
  deployed.
- Keyboard skip navigation, visible focus treatment and reduced-motion support
  are deployed.
- Runtime Google Fonts imports have been removed to improve privacy and
  rendering reliability.
- The hourly scraper no longer applies or resolves production migrations.
  Schema deployment is documented as a separate restore-point-gated operation.
- Privacy-aware GA4 tracking is deployed and production measurement is active.
- Candidate funnel events for search, filters, job views, applications, shares
  and subscriptions were merged in pull request #27.

## Completed milestone: immutable URLs and candidate alerts

- Pull request #31 merged into `master` as commit
  `f8c4c941f69f6c81dfcf349998398f12a0d8320e`.
- The permanent Neon production snapshot from 28 July 2026 at 14:36:30 UTC
  remains the recorded rollback point.
- The reviewed additive migrations were applied and schema-verified by the
  protected workflow run on 28 July 2026 at 18:44 UTC.
- Vercel deployed the merge commit successfully.
- Public job browsing remains open without an account.
- Public job links now use immutable position-only slugs, adding an employer or
  short stable suffix only for genuine title collisions.
- Legacy database-key URLs return HTTP 308 to the canonical slug.
- Candidate alert preferences require authentication.
- Google OAuth and passwordless Resend providers are configured and exposed.
- Unauthenticated account access redirects to sign-in and the alert API returns
  HTTP 401.
- Google sign-in initiates successfully with PKCE and the exact production
  callback URL.
- Controlled categories, optional location, experience, work-arrangement,
  organisation and keyword preferences, consent, pause/unsubscribe controls,
  delivery logs, retries and idempotency are deployed.
- Controlled Google and passwordless-email sign-in, preference management and
  unsubscribe checks were confirmed on 28 July 2026.

### Secure unsubscribe flow

- Replaces state-changing email-link GET requests with a confirmation page.
- Adds standards-compliant one-click POST unsubscribe headers for supporting
  email clients.
- Deployed in pull request #29 without a database migration.

### AdSense trust and transparency

- Adds public About, Contact, Editorial Policy and Terms pages.
- Adds site-wide company and legal navigation.
- Publishes the confirmed Google publisher record at `/ads.txt`.
- Keeps advertisement rendering consent-gated and separate from Apply actions.

## Remaining external integration boundary

- WhatsApp delivery remains unavailable until an official WhatsApp Business API
  integration is configured and tested. No unverified channel is shown as an
  active alert option.

## Completed foundation: WhatsApp Business sandbox guardrails

- A template-only Meta WhatsApp Business Cloud API transport is implemented but
  remains disconnected from subscriber delivery and disabled by default.
- The transport requires the official access token, phone-number ID, explicit
  Graph API version, approved template and exact allowlisted test recipient.
- No request can be made until separate bounded send and delivery-status webhook
  evidence IDs plus a verification timestamp from the last 30 days record an
  end-to-end sandbox result.
- Arbitrary recipients, free-form message bodies, malformed template values and
  unsanitized provider failures are rejected deterministically.
- Tests use only a mock HTTP client, fake credentials and a reserved test number;
  no real subscriber contact or WhatsApp recipient is used.
- Official credentials, a verified Meta test recipient and retained end-to-end
  sandbox plus webhook-status evidence remain external gates. No WhatsApp
  publishing or alert delivery is claimed live.
- This batch is schema-free, changes no production flag and leaves public job
  browsing unchanged.
- The August 2 draft has been rebuilt from current `master`; subscriber delivery
  remains deliberately disconnected while official credentials and current
  end-to-end sandbox evidence are absent.
- Validation completed on 27 August 2026: all 127 tests, ESLint, Prisma schema
  validation and the production build passed. The runtime dependency audit
  reports zero vulnerabilities after overriding the newly disclosed vulnerable
  `deepmerge-ts` and `nanoid` transitive releases.
- This batch has no schema migration. Its transport remains a sandbox-only
  library with no public route, scheduled job or subscriber-delivery caller.
- Pull request #73 passed Vercel and cPanel release workflow #33040764228. The
  protected Vercel preview deployed successfully and correctly redirected an
  unauthenticated smoke request to Vercel SSO.
- Pull request #73 merged into `master` as commit
  `5e530e0671f76fdb4f7a40916ed10aa33670d65c`. Its verified cPanel release was
  published without enabling delivery or changing production flags.

## Current professional experience release

- Position-only public URLs are implemented by default, with an employer or
  short stable suffix used only when two live records would otherwise collide.
- The previous readable URL format remains resolvable and permanently redirects
  to the cleaner canonical URL.
- Alert preference forms clear after a successful save and show a durable,
  accessible confirmation summary.
- Missing candidate fields can be submitted as matching keywords and aggregated
  demand signals without fragmenting the controlled category catalogue.
- Creative, Design & Media, Construction & Real Estate, and Security &
  Protective Services are now classified automatically.
- Pull request #35 and workflow run #30392729901 normalized production slugs,
  verified uniqueness and preserved permanent redirects from previous URLs.

## Current release: lifecycle and source-health observability

- Expired vacancies are archived globally even when an individual source is
  temporarily unavailable.
- Every scraper run emits a machine-readable health report with per-source
  counts, timings, lifecycle changes, delivery totals and sanitized failures.
- Individual official vacancy links that cannot be resolved are recorded as
  degraded-source warnings without discarding other verified vacancies.
- GitHub Actions shows the same health information in the run summary and keeps
  the JSON evidence for 30 days, including failed runs.
- This release is schema-free and does not change production access controls.
## Phase 4 release: verified employer sources

- The official Standard Bank Group SmartRecruiters API is the source of record
  for Stanbic Bank Tanzania vacancies.
- Only active postings whose official country code is Tanzania are imported.
- Every imported vacancy keeps its complete official description and exact
  `jobs.smartrecruiters.com` application destination.
- Existing matching AjiraWeb records are promoted to the official source
  identity instead of being duplicated.
- A valid empty Tanzania feed is treated as healthy, while HTTP and malformed
  API failures remain visible in scraper health reporting.
- Empty aggregator cycles preserve existing verified jobs and are reported as
  degraded health warnings without failing healthy official sources.
- Live dry-run evidence on 29 July 2026 found six current Tanzania vacancies.
- This release is schema-free and requires no production migration.

## Completed: secure employer and admin foundation

- Employer and administrator workspaces are protected by authenticated,
  database-backed role checks and an explicit disabled-by-default feature flag.
- Employer profiles enter a pending verification state; only administrators
  can verify, reject or suspend them.
- Vacancy moderation supports publish, reject and archive decisions, with a
  required reason for rejection.
- Verification and moderation changes are transactional and write sanitized
  audit events tied to the authenticated actor.
- Existing public and imported vacancies remain published by the additive
  migration; no current job is deleted or hidden.
- Pull request #42 deployed the reviewed migration. Anonymous vacancy creation
  has since been removed: profile and vacancy submissions now require an
  authenticated employer account, use the server-owned employer identity and
  accept only controlled job categories and employment types.
- The permanent production snapshot from 29 July 2026 at 06:11:39 UTC is the
  recorded rollback point for this reviewed additive migration.

## Completed: candidate career foundation

- An authenticated candidate workspace provides profile metadata, HTTPS-only
  document references, saved vacancies and application status tracking.
- Saved jobs and applications are always scoped to the signed-in database user.
- Daraja applications prevent duplicates and accept submissions only while a
  vacancy is active and open.
- Third-party vacancies preserve their direct official application destination
  instead of collecting an application on Daraja.
- Candidates may withdraw only their own pending or reviewed applications.
- The release is disabled by default with `CANDIDATE_CAREER_ENABLED`.
- Pull request #43 deployed the reviewed candidate career migration and
  protected workspace.
- The production snapshot from 29 July 2026 at 06:11:39 UTC is the recorded
  rollback point for this additive migration.

## Completed: controlled classification quality

- Every source run reports its controlled category distribution and the number
  of low-confidence vacancies requiring review.
- Title matches remain authoritative; employer and description context are used
  only when the role title is not decisive.
- Assisted suggestions can only select an existing controlled category, require
  at least 90% confidence and cannot override a deterministic role match.
- Review evidence is bounded and excludes job descriptions and credentials.
- No external AI service is enabled or claimed by this schema-free foundation.
- Pull request #48 merged into `master`; its complete cPanel release bundle
  passed tests, ESLint, Prisma validation and the production build.
- This schema-free release requires no production database migration.

## Completed foundation: AdSense and Core Web Vitals readiness

- Google Consent Mode defaults analytics, advertising, user-data and
  personalisation storage to denied until the visitor explicitly accepts.
- Core Web Vitals are reported to the configured GA4 property only after
  consent, using bounded metric identifiers and no candidate data.
- AdSense remains disabled unless both the publisher ID and a complete numeric
  slot ID are configured.
- The single job-list placement is clearly labelled, separated from Apply
  actions and reserves responsive space to reduce layout shift.
- Google account approval and creation of the production ad slot remain
  external gates; no advertisement is claimed live before those gates pass.
- This batch is schema-free and does not require a production migration.
- Pull request #49 merged after 94 tests, ESLint, Prisma validation and the
  production build passed. Activating its verified cPanel bundle remains a
  hosting-operation gate; Google approval and a numeric ad slot remain external
  account gates.

## Final release: public-surface security and quality audit

- Public job discovery is read-only; vacancy creation is available only through
  the authenticated employer workspace.
- Employer profile and vacancy forms use accessible status feedback, controlled
  values and server-owned organisation identity.
- Production framework, database client and HTTP/WebSocket dependencies are
  updated to supported patched releases.
- This batch is schema-free and requires no production migration.
- Pull request #52 contains the focused release. Its recovered source tree was
  verified byte-for-byte before publication.
- All 98 tests, ESLint, Prisma validation and the production build passed on
  2 August 2026; the runtime dependency audit reports zero vulnerabilities.
- Merge and production deployment remain gated on required GitHub checks and a
  post-deployment smoke test.

## Current batch: idempotent NMB source identity

- NMB records use the canonical `nmb-bank-careers` source identity while still
  discovering and upgrading records created under the legacy `nmb-bank` alias.
- A concurrent source-identity insert is recovered as an idempotent update
  after the initial lookup, without weakening database uniqueness.
- The batch is schema-free and does not delete or migrate production records.
- Regression coverage exercises both legacy-source reconciliation and
  concurrent unique-identity recovery.

## Current batch: permanent cPanel deployment recovery

- Production database credentials were rotated and the reviewed additive
  candidate milestone migrations were applied to the `daraja` database after
  creating the non-expiring Neon snapshot
  `pre-job-slug-migration-2026-08-09`.
- Public pages and the jobs API return HTTP 200 with valid job data, and three
  consecutive scraper runs completed successfully after the repair.
- The deployment script now detects when its commit marker disagrees with the
  installed Next.js bundle, handles CloudLinux activation safely and validates
  the real jobs API before recording success.
- A misplaced application-local `node_modules` directory is preserved with a
  timestamp and replaced by CloudLinux's required virtual-environment symlink;
  no dependency directory is deleted.
- Failed releases restore the prior build, public assets and startup file.
- The release workflow publishes the deploy runner with its own checksum,
  installs that verified runner over fingerprint-authenticated SSH and then
  activates the release. This closes the stale-server-script bootstrap gap
  without storing a GitHub token on cPanel.
- This batch is schema-free and never runs a Prisma migration or database push.
- Validation completed on 9 August 2026: 108 tests, ESLint, Prisma schema
  validation, workflow YAML parsing, shell syntax validation and the production
  build passed; the runtime dependency audit reports zero vulnerabilities.

## Current batch: feature-aware employer entry points

- Public navigation, homepage calls to action and the sitemap advertise the
  employer workspace only when `EMPLOYER_PORTAL_ENABLED` is active.
- Employer, administrator, vacancy-submission and candidate workspaces evaluate
  their feature flags at request time instead of freezing disabled CI values
  into the release bundle.
- Disabled employer and administrator routes continue to return not found, and
  all existing authentication, role and verification checks remain unchanged.
- Candidate job browsing, account navigation and direct source applications
  remain public or protected exactly as before.
- The feature flag is evaluated on the server without exposing configuration to
  the browser or adding a database dependency to public metadata generation.
- This batch is schema-free and requires no production migration.
- It supersedes the stale runtime-feature-flags draft in pull request #56.
- Validation completed on 10 August 2026: all 110 tests, ESLint, Prisma
  validation and the production build passed; the runtime dependency audit
  reports zero vulnerabilities.

## Current batch: safe Ajira title reconciliation

- Rendered Ajira vacancy URLs are decoded back to the stable numeric vacancy
  identity so corrected titles update existing records instead of creating
  parallel jobs.
- Generic application and navigation labels are archived reversibly by setting
  `active=false`; records are never deleted.
- Retired financial-institution crawler rows are archived only when the stored
  title exactly matches the stored employer. Legitimate role titles ending in
  words such as âBankâ are explicitly preserved.
- The live jobs API returns valid job JSON, resolving the original production
  gate. Activating this cleanup still depends on the verified cPanel release.
- This batch contains no schema migration or record deletion.
- Validation completed on 10 August 2026: all 113 tests, ESLint, Prisma
  validation and the production build passed; the runtime dependency audit
  reports zero vulnerabilities.

## Current batch: Next.js-aware cPanel release verification

- The cPanel deployer no longer assumes that Next.js publishes the legacy
  `/_next/static/<BUILD_ID>/_buildManifest.js` path. That false assumption
  caused the healthy 10 August release to be rolled back after five HTTP 404s.
- Release verification now loads the deployed homepage, selects a same-origin
  JavaScript file actually referenced under `/_next/static/`, and requires a
  non-empty response with a JavaScript MIME type.
- The public jobs page and structured jobs API checks remain mandatory, and any
  failed check still restores the previous frontend atomically.
- The asset-selection guard cannot follow third-party script URLs.
- This batch is schema-free and does not run or require a database migration.
- Validation completed on 10 August 2026: all 113 tests, ESLint, Prisma schema
  validation, shell syntax validation and the production build passed. The
  replacement check also selected and validated a live same-origin Next.js
  asset with the `application/javascript` MIME type.

## Current batch: bounded stale-worker deployment recovery

- The deployed release is verified against a JavaScript asset referenced by the
  installed homepage artifact, so an older but otherwise healthy frontend can
  no longer satisfy the release gate.
- Matching commit markers are revalidated against production instead of
  bypassing health checks on later deployment runs.
- A mismatched frontend first receives an application-scoped CloudLinux
  stop/start cycle and the documented Passenger restart signal.
- LiteSpeed `lsnode` cleanup is attempted only when exactly one Node application
  is registered for the cPanel account; multiple or unknown applications fail
  closed instead of receiving an account-wide process signal.
- The public homepage, jobs page and structured jobs API were independently
  verified after the 11 August 2026 manual stale-worker recovery. The new search  navigation is live and disabled employer entry points remain hidden.
- This batch is schema-free, runs no Prisma migration or database push and
  preserves the existing atomic frontend rollback.
- Validation completed on 11 August 2026: all 115 tests, ESLint, Prisma schema
  validation, shell syntax validation and the production build passed. The
  release-specific asset set selects the homepage route chunk rather than a
  shared vendor chunk.

## Current batch: exact production release observability

- A public, read-only release-health endpoint reports only the full Git commit
  recorded inside the installed Next.js bundle.
- Missing, shortened or malformed markers fail closed with HTTP 503 and never
  expose filesystem paths, environment values, credentials or database state.
- Responses are dynamic and explicitly non-cacheable so hosting and CDN caches
  cannot make an older worker appear current.
- The cPanel deployer requires the reported commit to exactly equal the signed
  release marker before recording deployment success, in addition to the
  existing frontend-asset, jobs-page and structured jobs-API checks.
- Public job browsing remains open. This schema-free batch runs no migration or
  database push and changes no feature flag, access control or subscriber data.
- Validation completed on 11 August 2026: all 118 tests, ESLint, Prisma schema
  validation, shell syntax validation and the production build passed; the
  runtime dependency audit reports zero vulnerabilities.

## Completed: closed-vacancy lifecycle and guarded Apply destinations

- Open job queries now require vacancies to be active, published and not past
  their deadline; Expired and All views remain restricted to published records.
- Successful non-empty snapshots from Ajira, AjiraWeb, NMB and Standard Bank
  archive source records that disappeared by setting `active=false`. Empty or
  malformed snapshots fail safe and never mass-archive existing vacancies.
- Job-detail responses preserve direct email applications and route external
  HTTP applications through a dedicated no-store redirect endpoint.
- Server-side application-page resolution is restricted to exact source-owned
  HTTPS hosts, validates every redirect before following it, rejects credential
  URLs and IP literals, and caps HTML responses at one megabyte. Other verified
  destinations open in the candidate browser without turning Daraja into an
  unrestricted proxy.
- Known ATS recognition uses exact hostname boundaries so lookalike domains
  cannot inherit trusted direct-application handling.
- This batch is schema-free, deletes no records, changes no credentials and
  sends no message or payment. Public job browsing remains open.
- Validation completed on 27 August 2026: all 139 tests, ESLint, Prisma schema
  validation and the production build passed; the runtime dependency audit
  reports zero vulnerabilities.
- Pull request #75 merged the source lifecycle release into `master` as commit
  `55fbfe2f19a2c97f66cae12aa81614f9d854f557`.
- Pull request #76 merged the focused resolver hardening as commit
  `98e43c7620f8ae868cc53daeae513f1301c36ad9` after its protected preview and
  validation workflow passed.
- Pull request #77 connected the visible job-detail Apply action to the guarded
  final-destination resolver and merged as commit
  `5956dcb322654adb21ce51000dc46d41af294765`.
- Pull request #78 separated malformed location labels from embedded deadline
  metadata and merged as commit `5c4c9909c3c6c1e8ea449ce77494fc230bd2eba4`.

## Current batch: canonical public search and shared categories

- The global navigation and jobs results page now share one canonical
  `search` query parameter, so a submitted title or employer reaches the API
  filter instead of silently showing every vacancy.
- Existing links that used the former `q` parameter remain compatible and are
  normalized to the canonical URL without losing the search term.
- Search terms, page numbers, statuses and categories are normalized and
  bounded before becoming browser history state.
- The public category filter uses the same controlled catalogue as candidate
  preferences and employer vacancy forms, including Creative, Construction and
  Security roles added by the classification release.
- This batch is schema-free, preserves anonymous job browsing and changes no
  feature flag, payment, message delivery or subscriber record.
- Validation completed on 27 August 2026: all 146 tests, ESLint, Prisma schema
  validation and the production build passed; the runtime dependency audit
  reports zero vulnerabilities.
- Pull request #79 passed Vercel and cPanel release workflow #33064566841. The
  protected `/jobs?search=data` preview returned the expected HTTP 302 Vercel
  SSO redirect with private, noindex response headers.
- Production activation remains a cPanel hosting-operation gate. This release
  does not require or authorize a database migration.

## Current batch: verified outbound cPanel release handoff

- The cPanel workflow contract now tests the outbound pull deployment path
  instead of requiring the retired inbound SSH action and hosting secrets.
- Every published release contains checksummed deployment and auto-deployment
  runners, and CI validates both scripts before publishing any artifact.
- The cPanel pull runner uses an exclusive lock, bounded downloads and a private
  temporary directory, then verifies the deploy-runner checksum and shell syntax
  before installing or executing it.
- Compatibility with the hosting account's older curl is protected by a test;
  unsupported `--retry-all-errors` flags cannot silently return to this path.
- The release workflow never receives cPanel SSH credentials. The production
  account only makes an outbound HTTPS request to the public verified release.
- This batch is schema-free, runs no Prisma migration or database push, and does
  not change payments, messages, access controls or public job browsing.
- Validation completed on 27 August 2026: all 147 tests, ESLint, Prisma schema
  validation, shell syntax validation and the production build passed; the
  runtime dependency audit reports zero vulnerabilities.
- Production release health reported commit
  `f2c9ded54fc94412cf7f3dbd2759cdc944ef19fa` before this CI repair. The batch
  is not considered live until the exact merged release is reported publicly.

## Current batch: privileged admin mutation boundary

- The two current consequential administrator write routes retain their
  database-backed `ADMIN` role checks and transactional audit events.
- Employer verification and vacancy moderation now require an explicit browser
  `Origin` matching Daraja's request or configured canonical Auth.js origin;
  missing or cross-site origins fail closed.
- Privileged moderation writes use a 20-per-minute in-process abuse budget keyed
  to the server-derived authenticated administrator ID, so protection does not
  depend on proxy IP headers being present. Ordinary protected routes keep the
  existing client-IP defense-in-depth behavior.
- Admin mutation payloads remain JSON-only and capped at 4 KB.
- This batch is schema-free and changes no production data automatically,
  provider configuration, credentials, DNS, payment behavior or feature flag.
- Validation completed on 29 August 2026: all 171 tests, the production
  dependency audit, ESLint, Prisma validation, cPanel shell validation,
  production build, packaging and Vercel passed on pull request #96.
- Production activation remains pending until the merged release is published
  and `/api/health/release` reports the exact merge commit.

## Definition-of-done evidence

Every batch must record:

- Migrations and rollback/restore assumptions.
- Test, lint, type-check and production-build results.
- Preview deployment URL and smoke-test result.
- Commit and pull-request links.
- Remaining external configuration or production blockers.

## Current batch: October 2026 runtime security refresh

- The existing cPanel runtime-audit release gate blocked pull request #97 before
  UI validation after newly published September 2026 advisories entered the
  installed production dependency graph. The audit gate was preserved and the
  UI release was paused rather than bypassing the failure.
- Next.js is updated from 16.3.3 to 16.3.6, which is the patched 16.3.x release
  for the critical `next/og` ImageResponse advisory surfaced by the gate.
- Axios resolves to 1.20.0, sharp to 0.35.4, fast-uri to 3.1.8, undici to
  7.29.1, and mysql2 to 3.23.1. These versions clear the high/critical runtime
  advisories present in the prior lockfile.
- The dependency refresh changes no database schema, production data, provider
  credentials, DNS, feature flags or application business logic.
- Pull request #98 passed the runtime production dependency audit, full tests,
  ESLint, Prisma validation, cPanel shell validation, production build,
  packaging and Vercel preview on 1 October 2026.
- Production activation remains pending until the merged master release is
  published and cPanel reports its exact merge commit through
  `/api/health/release`.


## Current batch: complete Jobtex-inspired UI rollup

- The remaining public and protected web surfaces now use one Daraja-owned,
  Jobtex-inspired visual language instead of a mix of legacy page treatments.
- Public job detail now uses an opportunity summary, job overview, position
  description, guarded application action and related-category navigation while
  preserving the existing application resolver and current share behavior.
- Candidate Career, Job Alerts and Privacy & Data pages now share a consistent
  account workspace treatment. Candidate-document upload remains disabled until
  malware scanning is verified under issue #93.
- The shared JobAlerts section now uses an explicit CSS module rather than
  component-local styled-jsx, closing the styling reliability concern raised
  during UI QA.
- Employer workspace, vacancy submission and protected admin moderation now use
  a consistent portal layout while preserving all server-side verification,
  ownership, ADMIN and audit boundaries.
- Candidate sign-in and one-time email verification now share the public Daraja
  navigation and the same authentication visual system without changing Auth.js
  provider or safe-callback behavior.
- Decision D-024 records that licensed templates inform flow and interaction
  patterns but never replace Daraja brand, architecture, security or business
  logic.
- This rollup is schema-free and changes no production data, provider
  configuration, credentials, billing, payment or message-delivery state.
- Pull request #108 passed Vercel and cPanel PR workflow #36898051093,
  including the production dependency audit, full tests, ESLint, Prisma
  validation, production build, standalone-runtime smoke test and package
  creation. Publication and cPanel handoff were correctly skipped on the PR.
- Performance work remains intentionally separate: initial jobs SSR/cache,
  Neon query/index review, host-level recaptcha behavior and production
  resource verification remain Gate B in issue #103.
- Production activation and exact live-release verification remain pending until
  the merged master release is published and
  `/api/health/release` reports the exact merged commit.


## Current batch: server-rendered initial jobs

- The public `/jobs` route now reads its first 20 vacancies directly in the
  Server Component and sends those results in the initial HTML instead of
  waiting for browser hydration and a second `/api/jobs` request.
- One shared `lib/public-jobs.js` read model now owns the Prisma
  `findMany` plus `count` query for both the Server Component and the public
  jobs API, removing duplicate query construction.
- The existing client listing hydrates from the server result, skips its first
  API fetch and keeps the existing API for subsequent search, filter and
  pagination interactions.- Canonical job-search URL normalisation remains intact, including legacy
  `q` links, without forcing a duplicate initial database read.
- This slice changes no schema, index, lifecycle rule, moderation boundary,
  provider configuration or production data. Caching and index work remain
  separately reviewable performance steps.
- Pull request #109 passed Vercel and cPanel PR workflow #36899304601 on the
  code head, including runtime audit, full tests, ESLint, Prisma validation,
  production build, standalone-runtime smoke test and packaging. The final
  docs-only head must retain the same checks before merge.


## Current batch: centralized Daraja UI system

- Daraja now has one design-token source at `styles/tokens.css`, including
  Poppins typography, brand colours, spacing, radii, shared content widths and
  workspace sizing.
- Repeated protected-area UI is centralized in `components/ui/` through
  `PageHero`, `WorkspaceShell`, `SurfaceCard` and `WorkspaceTabs`.
- Candidate Career, Alerts and Privacy pages consume the same shared hero and
  workspace shell.
- Employer, vacancy submission and protected admin pages consume the same hero,
  shell, card and tab primitives.
- Candidate sign-in and email verification reuse the shared hero and surface
  card while retaining their existing Auth.js provider and callback behaviour.
- Candidate and employer tab wrappers now share one tab implementation instead
  of two duplicated CSS modules.
- Page-specific CSS was reduced to workflow-specific content styling; shared
  brand/layout values now come from tokens.
- This is a schema-free refactor. No route, API, provider, permission,
  authentication, database or production-data behaviour changes.


## Current batch: mobile bottom navigation and template reference map

- The Jobko mobile template and Jobi dashboard template were reviewed as
  interaction references alongside Jobtex.
- `docs/UI_REFERENCE_MAP.md` now records which patterns Daraja adopts,
  defers or rejects.
- A shared `components/ui/MobileDock` provides the public/candidate mobile
  navigation using Home, Jobs, Alerts and More.
- Secondary destinations live in the More sheet rather than crowding the dock.
- The dock is rendered from the root layout, uses the centralized Daraja tokens,
  respects iPhone safe-area insets and does not use gradients or template fonts.
- Public/candidate mobile routes no longer need the duplicate hamburger
  navigation while the dock is active.
- Employer, admin, post-job and authentication routes keep their existing
  navigation until dedicated role-specific mobile navigation is approved.
- This batch changes no route ownership, database state, permissions,
  authentication, provider configuration or business logic.


## Current batch: candidate profile and notification readiness

- A real authenticated `/account/profile` page now edits the existing private
  candidate profile through `/api/candidate/profile`.
- Candidate profile selection/form ownership is centralized in
  `lib/candidate-profile.js`.
- A dedicated authenticated `/account/notifications` route is ready as the
  in-app notification centre.
- The notification centre intentionally shows no fabricated unread state while
  no persisted notification model exists. It surfaces current profile and job
  alert readiness using real account data.
- The mobile dock now has separate Home, Jobs, Updates (bell), Profile and More
  destinations when candidate career tools are enabled.
- The dock already accepts a future unread count and has badge styling ready,
  but renders no badge until a real count is supplied.
- Job Alerts moved into the More sheet so email alert preferences stay distinct
  from in-app notifications.
- Candidate account tabs now include Profile and Notifications alongside Career,
  Job Alerts and Privacy.
- No schema migration or production-data mutation is included in this batch.


## Current batch: top-right mobile account actions

- Candidate Notifications and Profile no longer occupy bottom-dock slots.
- The mobile header now owns two icon-only account actions at the top-right:
  bell → `/account/notifications`, user → `/account/profile`.
- The bottom dock returns to navigation-only ownership: Home, Jobs,
  Internships and More.
- Future unread-count support remains on the bell but no badge is rendered
  unless a real count is supplied.
- The user/profile icon remains feature-gated by the existing candidate career
  flag.
- No route, schema, permission, authentication or production-data change is
  included.

## Current batch: short public jobs cache

- The existing `lib/public-jobs.js` read model remains the single owner for
  public jobs list reads used by both the server-rendered `/jobs` page and
  `/api/jobs`.
- Repeated public job reads now use a narrowly scoped 30-second Next.js data
  cache instead of repeating the same Prisma `findMany` plus `count` work on
  every request.
- Existing published/active/deadline filtering remains authoritative inside the
  cached read; no job lifecycle or moderation rule changes.
- Administrator publish/reject/archive mutations revalidate the public-jobs
  cache tag so moderation does not wait for the ordinary short cache window.
- The change does not enable Cache Components globally, add a database index,
  change schema, mutate production data or alter authentication/permissions.
- Validation and production activation remain pending until the focused pull
  request passes the normal protected checks and the exact merged release is
  verified live.


## Current batch: mobile web shell and jobs discovery redesign

- The public/candidate mobile header is now sticky so Daraja branding and
  account actions remain available while content scrolls.
- The shared floating mobile dock is smaller and lighter, with page clearance
  adjusted so it does not dominate or cover primary content.
- Privacy consent no longer leaves a permanent floating control after the user
  accepts or declines optional services. The choice stays stored and the prompt
  remains hidden until the user deliberately opens Privacy choices from the
  mobile More menu.
- The public jobs page no longer renders its full filter form in the primary
  mobile page flow. Filters open on demand in a dedicated bottom sheet while
  search and job results remain immediately visible.
- Mobile job cards, hero spacing and result controls are tightened to improve
  information hierarchy without changing job data, routes, lifecycle,
  authentication or application behaviour.
- This redesign now inherits Poppins, Daraja colours, shared UI ownership and the
  existing Home / Jobs / Internships / More navigation model.
- The batch is schema-free and changes no production data, provider credentials,
  permissions, authentication or job-source logic. Production activation remains
  pending final responsive QA and the normal protected pull-request checks.


## Current batch: source/apply separation, source media and focused UI fixes

- The Opportunity Overview card no longer uses sticky positioning; it remains in
  normal layout flow on desktop and mobile.
- The mobile jobs filter opens as a viewport-centered modal with bounded margins.
  Body scroll is locked with scrollbar-width compensation so opening the filter
  does not shift page content.
- The Job model adds nullable `applicationUrl`, `companyLogo` and
  `representativeImage` fields while preserving the existing `sourceUrl` as
  the canonical source/detail page.
- Ajira, NMB, Standard Bank/SmartRecruiters and AjiraWeb ingestion now keep source
  and application destinations separate. Email applications preserve the source
  recipient and required subject without inventing message text.
- Source-page extraction can detect direct application forms, ATS destinations,
  explicit login/register-to-apply flows and same-page application forms.
- Source media extraction prefers structured/official organisation logos, then
  relevant source/job imagery. Public job cards and job detail use logo, then
  representative image, then initials as a neutral fallback.
- The job detail API exposes source/application/media separately. The Apply route
  prefers the stored application destination and keeps the existing bounded
  resolver only as a compatibility path for legacy records.
- Existing enabled-source jobs can be repaired safely by normal source refresh
  because source identities remain stable. Disabled/unknown legacy records are
  not assigned guessed application URLs or branding.
- The migration is additive and nullable only. It must not run in production
  until a fresh Neon restore point exists and deployment is explicitly approved.
- Fixture coverage includes direct application, external ATS, login-required
  application, email application, source-page application form, official logo,
  representative image and no-media fallback.
- The supplied Magnific career image is now stored locally as
  `public/images/daraja-career-hero.webp` and rendered through `next/image`.
  The homepage keeps copy/search ownership separate from the image, with a
  responsive two-column desktop composition and a bounded mobile image block.


## Current batch: shared hierarchy-first job cards

- Public job results now render through one shared `components/ui/JobCard` owner instead of keeping the listing-card hierarchy and styling embedded inside `JobsPageClient`.
- The card hierarchy is intentionally title-first, followed by employer, location, compact job attributes, closing status and posted context.
- Employer media keeps the existing source priority through `JobBrandMedia`: official logo, representative image, then initials fallback.
- Closing dates receive stronger visual treatment, including distinct soon/expired states, without competing with the job title.
- Mobile uses the same component with a compact two-column composition rather than a separate duplicate card implementation.
- The reference pattern was adapted rather than copied: no fabricated experience requirement and no decorative save/bookmark action was introduced because those card-level data/actions are not currently verified owners.
- This change is schema-free and does not alter job data, source/application destinations, authentication, permissions, filters, pagination, analytics ownership or production data.


## Current batch: compact mobile job card alignment

- Mobile job cards now use a strict three-column row alignment matching the approved reference: logo/title/save visual, company/location, then type/category/deadline.
- Right-side mobile details stay flush to the card's inner right edge instead of being pushed by left-side content.
- Long company names truncate safely so location and deadline remain aligned rather than wrapping unpredictably.
- Mobile deadline wording now uses `Deadline: <date>` with a compact calendar icon; posted-time text is hidden on mobile to reduce visual noise.
- Desktop card composition remains unchanged.
- The heart is visual-only in this UI pass; no false saved state or new saved-job mutation was introduced.
- This is a presentation-only change with no schema, authentication, permission, job-source, application-route or production-data impact.


### Mobile card follow-up: repeated employer mark
- The approved mobile job card now repeats the employer mark on the second row before the company name, matching the exact three-row composition supplied by the user.
- The second-row mark is mobile-only; desktop remains unchanged.
- Company/location and tags/deadline keep their fixed left/right grid alignment so left-side text cannot push the right-side details.


### Mobile card correction: one employer logo
- Removed the repeated mobile employer mark.
- The single logo now spans the title and company rows on the left.
- The company name sits directly under the job title.
- Job type/category start beneath the logo, while location and deadline remain anchored to the right.
- Desktop remains unchanged.


## Current batch: dynamic employer media discovery

- Employer media discovery is now centralized in the scraper pipeline instead of being hardcoded per employer.
- Existing verified media is reused from earlier jobs with the same employer, so successful discoveries improve future imports without a new schema or a static employer map.
- For non-Ajira sources, Daraja first derives likely official websites from verified source URLs and corporate email domains, then validates the employer identity before accepting any logo.
- If no official site can be derived, Daraja performs a bounded Google web-search fallback for the employer's official website, filters out social networks, job boards, ATS hosts and aggregators, verifies the employer name on the candidate site, and only then extracts official media.
- Search is capped per scraper run through `EMPLOYER_MEDIA_SEARCH_BUDGET` (default 8) so discovery cannot flood external sites or slow the hourly scraper indefinitely.
- Standard Bank/SmartRecruiters jobs still use their verified public posting page first when the API omits branding; NMB careers still falls back to NMB's official corporate site.
- Ajira preserves employer media only when the official portal exposes it. When Ajira has no employer media, the public card uses a neutral government-source glyph rather than inventing an employer logo.
- Generic UI icons, social images, unrelated stock imagery and unverified search results are never promoted to employer branding.
- This remains schema-free and keeps source/application URL behavior unchanged.

## Current batch: homepage hierarchy, live counters and navigation

- Public navigation now prioritizes Home, Jobs, Freelance and About, with Employers included when the employer portal is enabled. Internships remain discoverable inside Jobs and the mobile More sheet instead of occupying a primary navigation slot.
- The mobile Apple-style dock now uses Home, Jobs, Freelance and More.
- The homepage hero bridge now communicates the broader market mix through Private sector & Institutions, Government, and Bank & Finance.
- The former light trust strip is now a dark-mint live counter band using real active-job data: live opportunities, represented employers/institutions and active sources, plus the existing hourly refresh cadence.
- Homepage counters are read server-side through a five-minute cache and use the same active-job rules as public job results; no manual numbers are embedded.
- Contact remains a dedicated trust/support page for listing corrections, privacy and application-source questions.
- Visitor measurement remains owned by the existing analytics layer rather than adding a public, bot-inflatable page-view number to the homepage.

### Mobile bottom navigation reference refinement

- The mobile dock now follows the reviewed bottom-navigation guidance more closely: four primary tabs, 24px icons, at least 50px item height, short one-line labels and a clearer selected state.
- Active tabs use Daraja teal plus stronger label weight and a restrained icon highlight instead of boxing every navigation item.
- Freelance now has a real query-aware active state; Jobs is not left selected when the user is on the Freelance filter.
- The dock remains visually separated from page content through its existing floating glass surface, border, shadow and safe-area spacing.

### Role-aware mobile dock

- The bottom dock now adapts its third primary action to the authenticated user instead of showing the same destination to everyone.
- Guests and freelancers see Freelance; signed-in job seekers see Career when the candidate workspace is enabled; employers see Employer when the employer portal is enabled; admins see Admin.
- Home, Jobs and More remain stable anchors across roles, so the navigation does not become unpredictable.
- Role awareness comes from the authenticated server session already used by Daraja; no client-side role guessing or hardcoded email/account checks were added.

## Current batch: verified recruitment-source expansion

- Added a shared `verified-agency` scraper that can discover vacancy pages from a verified official listing page or, where the official careers UI is not server-readable, from a bounded Google search restricted to an allowlisted official ATS host.
- Search results are discovery-only. Daraja fetches the official vacancy page before publication and rejects closed pages, non-Tanzania jobs, missing required deadlines and past deadlines.
- Enabled six active Tanzania recruitment sources in this batch: Empower Tanzania, Shugulika Africa Limited, Career Options Africa Group - Tanzania, CVPeople Tanzania, Q-Sourcing Servtec Tanzania and eKazi / Exact Manpower Consulting Ltd.
- Empower, Shugulika, Career Options and eKazi use their own official listing pages. CVPeople and Q-Sourcing use bounded Google discovery only to locate vacancy URLs on their exact official Zoho Recruit hosts, then verify the official page.
- Added authoritative-snapshot handling so jobs disappearing from a healthy verified agency feed are archived without deleting history.
- Added tests for official-host restrictions, Google-result filtering, closed/expired vacancy rejection, relative expiry handling, structured JobPosting parsing and empty-cycle preservation.
- Recorded the October 2026 source audit in `docs/RECRUITMENT-SOURCE-AUDIT-2026-10.md`. Manpower Tanzania, Radar Recruitment, HR World and Reveurse remain disabled until each exposes a reliable current vacancy surface suitable for safe automation.

## Current batch: privacy-safe visitor counter

- Added a real monthly visitor counter backed by the production database; no placeholder or fabricated visitor number is shown.
- The counter records only after the visitor has accepted Daraja's optional analytics/privacy choice.
- Deduplication uses a short-lived first-party HttpOnly month marker, so no persistent visitor identifier, fingerprint or device ID is stored.
- Obvious crawler/bot user agents are excluded and the write endpoint is same-origin protected and rate-limited.
- The public homepage counter now shows the measured monthly visitor total alongside live opportunities, represented employers and active sources.
- Visitor measurement follows the Africa/Dar_es_Salaam calendar month and the privacy policy documents the behavior.

### cPanel dynamic-home release gate

- Production deployment health no longer assumes the homepage is statically prerendered to `.next/server/app/index.html`; the homepage became dynamic after live counters and role-aware navigation.
- The deploy gate now fetches the public homepage, selects a same-origin Next.js JavaScript asset, maps it to the installed runtime and byte-compares the public asset to the verified release asset before accepting the frontend.
- The exact public release marker remains mandatory, so a stale LiteSpeed worker still fails closed.
- Production Prisma migrations now run in the verified GitHub release workflow on non-PR runs before the cPanel bundle is published. The thin cPanel pull deployer remains migration-free.

## Current batch: professional recruiter-source correction

- Recruitment agencies are now discovery inputs, not public destination brands.
- Agency-discovered jobs must identify the actual hiring company/institution and a direct employer-authorized application channel before publication.
- Recruiter-only Apply buttons, unnamed-client vacancies, editorial roundup titles and non-Tanzania locations are rejected.
- Tanzania filtering now uses the vacancy's explicit location instead of broad page text, preventing Lagos/Nigeria listings from passing because another part of the page happens to mention Tanzania.
- Agency titles are normalized from editorial forms such as "Hub Manager at Jaza Energy Inc October 2026" into Daraja fields: Position = Hub Manager, Company = Jaza Energy Inc.
- Recruiter logos/images are discarded at ingestion; Daraja's employer-media enrichment may then resolve the real company's official media. If none is verified, the Daraja placeholder remains.
- The public job detail overview now follows the fixed professional format: Position, Company / Institution, Location, Category, Job type and Deadline. Recruiter/source branding and the old source link are no longer shown there.
- Healthy agency snapshots that contain zero publishable jobs may now archive stale recruiter-sourced listings, while genuine source failures still preserve existing records.
- The homepage is explicitly force-dynamic so the current release UI is not served from stale static HTML, mobile counters are more legible, and Talent / Opportunity labels have protected mobile spacing below the bridge.

### Production-origin and scraper identity follow-up

- Production release verification now treats `https://ajira.daraja.co.tz` as the primary user-facing origin and also verifies the `www` alias release marker before recording deployment success.
- Site metadata now uses the same user-facing origin so canonical URLs match what mobile visitors actually open.
- Standard Bank / legacy-source reconciliation now checks the exact `source + sourceId` identity before cross-source title matching, preventing a duplicate unique-key update from degrading the full scraper run.

## Current batch: stated job facts on the list card

- The scraper normalizer (`scraper/lib/jobs.js`) is now the single owner of employment-type mapping; the three duplicate adapter mappers were removed.
- Employment type, experience and number of openings are stored only when the vacancy states them. Missing values stay null instead of defaulting to Full-time, and a vacancy with no stated employer is dropped instead of being labelled "Government of Tanzania" (the Ajira adapter still sets its own institution).
- Experience is extracted from English and Swahili wording, including number words and "minimum/usiopungua" (open-ended) phrasing. Deadlines now parse Swahili months and long-form English dates.
- Migration `20261004120000_job_card_stated_facts` adds nullable `experienceMinYears`, `experienceMaxYears`, `openings` and makes `Job.type` nullable. Additive; existing rows are unchanged until their next source refresh.
- The job card shows stated facts as chips (experience, job type, openings when more than one, salary when stated) and hides any chip without data. The category chip moved off the card; category remains in filters, alerts and the detail page.
- Closing dates count calendar days in East Africa: "Closes today", "Closes tomorrow", "Closes in N days" within a week, otherwise "Deadline: <date>". Cards with no deadline show the posted date in that slot on mobile.
- Tests: `npm test` 263/263 passing (Prisma client stubbed locally because engine binaries could not be downloaded in the build sandbox), ESLint clean on changed files. Not yet verified: `next build`, migration against a database, visual check on device.
- Next planned steps: scraped-job review gate, cross-source duplicate merge, fee/scam blocking, learned source trust.

## Current batch: scraped-job trust gate

- `scraper/lib/job-policy.js` is the single owner of the ingestion publication decision: fee blocking, review signals, source auto-publish approval and source precedence.
- Vacancies asking candidates to pay (English and Swahili wording, including mobile-money instructions) are stored as REJECTED with the matched wording. Fee disclaimers ("no application fee", "hakuna ada ya maombi") and job duties mentioning fees are not blocked.
- Sources must carry `publishPolicy.autoPublish: true` in the catalog to publish automatically. All ten currently enabled sources were given it, so live publishing is unchanged; any newly enabled source starts in review.
- Messaging-app-only applications (WhatsApp/Telegram links) go to review.
- Cross-source duplicates (same position, employer and closing day) are stored once; the higher-precedence source becomes canonical. This generalizes the previous hardcoded Standard Bank/AjiraWeb pairing, which remains only as a legacy identity alias.
- Scraper refreshes never overwrite an administrator's moderation decision; a newly detected fee request does reject an automatically published record.
- `/admin` now lists up to 50 PENDING_REVIEW vacancies with Publish and Reject (reason required) actions using the existing audited moderation route. The page remains behind `EMPLOYER_PORTAL_ENABLED` and the ADMIN role.
- The scraper health summary reports held-for-review, blocked and merged-duplicate counts per source.
- Tests: `npm test` 275/275 passing (Prisma client stubbed in the sandbox), ESLint clean on changed files. No schema change in this batch.

## Current batch: employer-page verification for recruiter vacancies

- Found in production: a Jaza Energy "Hub Manager" vacancy showed the recruiter's location (Dar es Salaam) instead of the employer's (Mwanza), no contract type or experience, category "Health" (from the phrase "financial health"), and an Apply link that opened a blank applicant page.
- Recruiter-discovered vacancies now open the employer application link (`inspectEmployerPage`), rendering JavaScript applicant systems with Playwright when static HTML is empty. Employer-stated location, employment type, experience and deadline outrank the recruiter's copy; closed employer pages stop the import; links that do not show the vacancy hold it for review.
- Automatically managed records now follow the latest evidence: held for review when a problem appears, re-published when it clears. Administrator decisions are never overwritten.
- Categorization checks title, then employer name, then requires the strongest description rule to match at least twice, so a single passing word no longer decides a sector.
- Tests: `npm test` 282/282 (Prisma client stubbed in the sandbox), ESLint clean. Rendering itself is exercised in the scheduled scraper workflow, which installs Chromium.

## Current batch: Apply goes straight to the employer application

- Recruiter vacancies now store the employer's own apply, login or registration page as the Apply destination when that page opens, instead of the employer's vacancy description page. Blank apply links fall back to the employer vacancy page; a vacancy page that contains the application form stays the destination.
- The shared renderer now returns rendered HTML as well as text so apply links on JavaScript applicant systems can be found.
- Tests: `npm test` 285/285 (Prisma client stubbed in the sandbox), ESLint clean.


## Current batch: footer-owned live platform insights

- The homepage no longer uses a separate counter/trust strip between the hero and content.
- Live opportunities, represented employers/institutions, verified active sources and the privacy-safe monthly visitor count now appear together in the homepage footer, where platform context and visitor insight belong.
- The insight area uses Daraja navy `#1b2a3f` and preserves the existing Poppins typography, Daraja colours and brand system; licensed template styling is not imported.
- Visitor measurement, consent gating, bot exclusion, monthly deduplication and the existing database-backed counter remain unchanged.
- Other pages keep the existing footer without querying or fabricating homepage metrics; the live insight block is rendered only when real stats are supplied by the homepage.
- Schema, authentication, analytics consent, production data and visitor-storage behavior are unchanged.
- Pull request #149 validation passed on 4 October 2026: 285/285 tests, runtime production dependency audit, ESLint, Prisma validation, production build, self-contained cPanel runtime smoke, packaging and Vercel all completed successfully.
## Current batch: deepest Apply destination for every source and structured job descriptions

- Every source's application link is now followed (up to two hops, rendering JavaScript pages when needed) to the page where the application starts: an apply form, sign-in or registration page. Links already pointing at application systems (Ajira Portal login, ATS hosts, apply/login URLs) are kept; blank destinations are never used.
- `lib/job-description.js` regroups source text into professional sections (Role summary, What you'll do, What you need, Nice to have, What we offer, About the employer, How to apply) using English and Swahili headings, splits glued sentences and list items, and removes repeated lines. It never adds content; text with no headings stays as "About the role".
- The job detail page renders those sections and lists experience and number of openings when stated.
- Tests: `npm test` 289/289 (Prisma client stubbed in the sandbox), ESLint clean.

## Current batch: recruiter descriptions keep their structure

- Recruiter vacancy descriptions (JSON-LD and page HTML) now keep their headings and line breaks instead of being flattened into one paragraph, so the structured job-page sections from #150 have headings to work with.
- When the employer's own vacancy page has a fuller description than the recruiter's excerpt, the employer's description is stored.
- Tests: `npm test` 290/290 (Prisma client stubbed in the sandbox), ESLint clean.


## Current batch: sitewide UI ownership and code cleanup

- Public traffic numbers are now owned by the shared footer instead of being passed only from the homepage. The footer reads aggregate monthly metrics from the existing first-party visitor endpoint, so Home, Jobs, job detail and generic content pages show the same public traffic numbers wherever the shared footer is rendered.
- The visitor endpoint now supports a read-only GET for aggregate totals; POST remains the only path that increments visits/page views.
- Compact number formatting moved to one shared helper instead of living inside the footer.
- Public navigation links moved to one shared source used by the default SiteNav, PublicSiteNav and Jobs page; mobile dock navigation remains deliberately separate because it has a different approved information architecture.
- Generic content pages now compose the existing shared PageHero, WorkspaceShell and SurfaceCard primitives rather than maintaining a parallel hero/card shell.
- Homepage live platform counters no longer render in a separate strip. Live opportunities, represented employers/institutions, verified sources and category count are passed into the shared footer beside the existing privacy-safe visitor insights; that footer insight surface uses Daraja navy `#1b2a3f`.
- Shared semantic tokens now include warm public hero surfaces/borders, on-dark text and focus color. Public home/jobs/job-detail/alerts/navigation components use shared design tokens instead of repeating Daraja brand hex values.
- Email scraper templates remain self-contained intentionally because CSS custom properties are not reliable across email clients.
- No job ingestion, Apply routing, authentication, permissions, schema, payment, scraper or candidate-data behavior is changed by this cleanup batch.


## Current batch: Tanzania-first Smart CV Builder foundation

- Candidate career workspace now includes a protected Smart CV Builder at `/account/career/cv`.
- CVs are first-class private records owned by the signed-in candidate. The additive `CandidateCv` model supports Master and Tailored versions, General and Tanzania Public Service modes, target role/job context, language, structured CV content, theme settings and a stored ATS-readiness score.
- The builder starts from candidate-approved Daraja profile facts and never requires a public CV URL or document upload.
- Users can create multiple versions, duplicate a Master CV for a specific vacancy, edit structured sections, reorder sections and export through an A4 print-to-PDF view.
- Public job detail pages now offer `Tailor CV for this job`, passing the Daraja vacancy into the builder so the readiness engine can compare supported CV language against the selected job.
- The first smart layer is deterministic and provider-free: completeness checks, Tanzania public-service requirements, experience/bullet quality checks, role-relevant keyword coverage and supported keyword-gap suggestions. It does not claim or calculate a guaranteed interview/shortlist probability.
- Tanzania Public Service mode adds postal-address and three-referee readiness checks in line with common PSRS application requirements. General mode stays lean for private-sector, NGO and bank applications.
- Design freedom is separated from CV facts: users can choose template treatment, unrestricted six-digit hex accent color, ATS-safe font, density, header alignment, heading style and section order. The preview/export remains semantic text-first single-column HTML without skill bars, canvases or text embedded in graphics.
- CV versions are included in Daraja account-data export and explicitly erased with candidate account deletion.
- Candidate document upload remains independently scanner-gated and is not enabled by the CV Builder.
- No paid AI/provider dependency is introduced in this batch. Future AI wording assistance remains subject to D-007/D-015 review-and-approve rules and must never invent candidate facts.


### Smart CV Design Studio expansion

- The CV Builder now uses a combinatorial ATS-safe design engine instead of relying on a small fixed-template catalogue.
- Candidates can generate a fresh design without changing any CV facts. The generator adapts its design pool for Tanzania Public Service, finance/banking, technology, NGO/health/social-sector and general private-sector contexts.
- Design controls now combine base personality, unrestricted six-digit hex accent colour, ATS-safe font, density, header alignment, header treatment, section-heading treatment, bullet style, contact separator, name scale, page margin and section order. These combinations create effectively unlimited presentation variants while preserving one semantic single-column document structure.
- Added Verdana and Tahoma to the existing ATS-safe font choices.
- Custom colours remain unrestricted, but the preview derives a separate readable text accent when a chosen colour is too light, so design freedom cannot make the name or headings illegible.
- The preview remains HTML text with semantic headings/lists; no canvas, skill bars, text-in-image or multi-column parsing risks were introduced.
- The product now explicitly encourages candidates to reach 90+ ATS readiness while keeping job-match scoring separate. Both remain quality/relevance indicators, not promises of shortlisting or interview.


## Minimal candidate account hub

- Added protected `/account` as the candidate account home, using the previously supplied job-board profile references as layout inspiration while keeping Daraja's shared typography, colors and spacing.
- The account hub intentionally avoids the large PageHero/dashboard-card pattern. It uses one compact identity header, a real profile-completion status, and a single list of account actions.
- Account actions point only to working Daraja features: Personal information, Smart CV Builder, Career workspace, Job alerts, Notifications, Privacy & data and Sign out.
- CV count and alert status are shown only when backed by current account data; no placeholder metrics or fake activity are displayed.
- The mobile header user icon now opens `/account`; the mobile More sheet also exposes My account. Existing account subpages include Account as their first shared tab.


## Current batch: Next.js 16.4.1 critical security patch

- The production dependency gate detected newly reviewed Next.js advisories on 23 October 2026 while Daraja was on Next.js 16.4.0.
- Next.js is patched to 16.4.1, including matching runtime `@next/env` and platform SWC lockfile entries. The existing `sharp >= 0.35.5` override remains in place.
- This responds to GitHub-reviewed advisories `GHSA-2464-fhr4-w9xw`, `GHSA-p3m5-59mp-jv5r` and `GHSA-673q-mjm6-r5xr`, all of which list 16.4.1 as the patched Next.js 16 release.
- The focused PR changes no schema, production data, provider configuration, DNS, payment behavior or feature flag.
- Validation on PR #203: production dependency audit, full tests, ESLint, Prisma validation, production build, self-contained cPanel runtime smoke and packaging passed before the final documentation commit; the final head is revalidated before merge.

### 4 December 2026: release #262 and migration lock fix

- #262 (vacancy expiry, replaces #259) released: migration `20261203120000_job_listing_expiry` applied, deployed `4e5ef82`. Before: Neon backup branch `pre-release-262-2026-12-04` (expires 11 Dec). After: cron unchanged (both MZH lines), sw.js inert, public pages 200, no-deadline jobs without a review date show as closed, scraper re-run green.
- The first release attempt failed safely (nothing applied): Prisma's migration lock 72707369 was still held by an idle pooled connection left by the #258 release. With owner approval that one connection was ended and the release re-run. #262 leaked the lock again, so the cause is structural: `prisma migrate deploy` ran through Neon's PgBouncer pooler.
- Fix (in #263): both migration steps now use Neon's direct endpoint (`-pooler` removed from the host; same database and credentials).
- #260 replayed on master as #263 (#260 closed). Cleanup data is not applied: it needs a fresh dry run and owner approval of the exact count.

### 4 December 2026: Phase 1.1 cleanup verification

- Fresh read-only dry run on production: 45 name/title corrections (1 live), 8 manual, 164 deadline corrections (6 live). Live cases were checked against the adverts (docs/JOB-DATA-CLEANUP-DRY-RUN.md).
- Applied with owner approval (audited, no deletion): "Sales & Reservation Officer" archived (advert closed 27 Nov); "Legal Officer" (SimplePay) returned to review (conflicting advert dates).
- Cleanup tool: owner-approved overrides file (exclusions, official full names, verified records with explicit time and timezone) and a manual GitHub workflow (dry-run / apply with the approved count, direct database endpoint). Not applied yet: awaiting the owner's approval of the exact count from the workflow dry run.
- #265 merged (5153ae0; tooling only, no data change; the merge triggered one routine scraper collection, which couldn't be cancelled by the assistant).
- Follow-up: apply now needs the exact approved change set (SHA-256 fingerprint + count), checks every original value in one transaction (all or nothing), and a rollback mode restores originals from the audit trail. Full report artifact with ids, values, reasons and evidence. Verified end-to-end on an isolated local database.

### 9 December 2026: Phase 1.1 cleanup applied

- #267 merged (ed23790): exact change-set approval, all-or-nothing apply, audited rollback.
- Owner-approved change set applied (154 records / 156 field changes, fingerprint e651b9aa…a06a); follow-up dry run: 0 changes. Overrides file retired.
- Niajiri: not the employer per its own listing ("a smart talent and recruitment platform"); the advert serves Ennovate Ventures brands but no page names the hiring employer. "Content & Strategy Associate" to be returned to review (waiting for admin sign-in in the browser).
- Phase 1.2 (backlog, 19 quarantined jobs) and 1.3 (queue, Neon baseline, cron) waiting for Neon/cPanel sign-in in the browser.

### 9 December 2026: Phase 1.2 and 1.3 (owner-approved production actions, audited)

Vacancy backlog:
- 19 quarantined jobs (3 Dec): 6 already expired and not public; 13 open. Each open one was checked against its official advert.
  - Published with descriptions rewritten from the official advert (JOB_PUBLISHED audit with evidence link): 7 World Vision Tanzania (FCI, closing 15 Dec), Ifakara Health Institute Assistant Nursing Officer (5 posts, 15 Dec), Innovex Senior Tax Consultant (12 Dec), and 2 roles at National Bank of Commerce (NBC) (16 Dec). Stored deadlines match the adverts.
  - Archived: AngloGold Ashanti "Operator 1 – Equipment" (advert: position filled).
  - Kept in review: Jume & Company "Operations Manager" (email only, no official advert found).
- "Content & Strategy Associate" returned to review: the listing names Niajiri Platform, which describes itself as a recruitment platform; the advert serves Ennovate Ventures brands but no page names the hiring employer.

Operations:
- Release `abe8d11` deployed (no app change since 092ec2f; tooling/docs). Cron unchanged, both MZH lines present, sw.js inert, public pages 200, rollback copy present.
- Watchdog had failed 25 times in a row because live (092ec2f) did not match the latest published release; cleared by the deploy. Lesson: every merge to master publishes a release, so docs/tooling merges also need a deploy (or the watchdog alarms).
- Scheduled runs are throttled by GitHub: since 4 Dec the scraper ran 2-3 times a day instead of 7, at irregular times; the watchdog ran every few hours instead of every 30 minutes. Needs a fix (open).
- Scraper run #1019 failed only because CRDB careers returned HTTP 503; other sources completed and 13 expired jobs were archived.
- No database outage since 4 Dec, so the durable queue has not been exercised in production; persistence was shown by drill runs #1007/#1008. No stale migration lock after the direct-endpoint fix.
- Server: load about 10-11, 66 GB memory available, /home 74% used. 58 old `runtime.failed.*` deploy folders remain (cleanup needs owner approval).

Neon baseline (free plan, since 1 Dec): 29.51 CU-hours on 9 Dec 18:00 UTC. About 3.35 CU-hours a day both before (11.59 by 4 Dec 11:00) and after the Batch B deploy, so no measurable saving yet. Measurement plan: read the project usage at the same time each day for 7 days without manual SQL sessions, and compare with the scraper and watchdog run counts. At the current rate the month ends near 104 CU-hours; compare this with the free plan's monthly compute allowance shown in Neon billing.
- Fix (owner-approved, 9 Dec): notes-only merges (`**.md`, `docs/**`) no longer publish a release, so the watchdog does not alarm for them. The watchdog now starts the scraper when GitHub skipped its scheduled run (no run in 200 minutes, 03:00-21:59 UTC only; least privilege `actions: write`). The watchdog's own runs are still subject to GitHub delays; a free external uptime check is the remaining option (needs an owner account, not done).
- Deleted the 58 old `runtime.failed.*` deploy folders (owner-approved; nothing referenced them; live and rollback copies kept; health ok; /home 74% -> 73%).
- Admin gap found: no "Return to review" action (only Edit / View / Reject). Planned for Batch E as an extension of the existing moderation action.

### 10 December 2026: Phase 1 accepted; Phase 2 hardcoding audit

Board accepted Phase 1 with operational limitations under monitoring.

Phase 2 result: `docs/HARDCODING-REGISTER.md` (27 verified findings, classified A-H, with location, impact, correction, mechanism, priority and workstream). No code changed. Highlights:
- No committed credentials (tracked files and history scanned). No P0 found.
- Advertising: AdSense and Analytics IDs repeated in 3 places; Monetag provider details and CSP hosts hardcoded (CSP allows Monetag hosts even while it is off). For Batch C.
- Job collection: one hand-written adapter per website; source IDs hardcoded in snapshot, precedence, alias and resolver logic; platform and social host lists repeated in 7 files; private-address checks repeated 3 times and text-only (no DNS check). Safe today (the production server fetches only two allowlisted hosts) but a required gate before Phase 3 admin-added URLs. No employer directory.
- Existing mechanisms to reuse: site settings registry (16 keys), source settings over the catalogue seed, categories, environment.
- Obsolete: in-process scheduler with node-cron, 4 unused dependencies (to confirm with a build), 5 starter SVGs and a test snapshot. Unused payment/plan/freelancer models kept (deferred by decision).
- Justified hardcoding kept: fee/scam rules, 14-day expiry, Tanzania time, timeouts, MZH cron guard, production origin fallback, email wording.

Operations follow-ups:
- Neon allowance verified in the Neon billing page and docs: Free plan includes 100 compute-hours per project per month; at the limit the compute is suspended until the next billing period and connections fail (neon.com/docs/introduction/plans). Compute is fixed at 0.25 CU, so 3.3 CU-hours a day is about 13 hours awake a day. Usage 32.19 on 10 Dec; projection 100-104 for December: no buffer. Escalated to the owner. Options, none applied: (1) reduce database wake-ups (watchdog database check every 3 hours instead of hourly; scraper 5 runs a day instead of 7; note the new watchdog catch-up restores up to 7 runs and adds usage); (2) a usage alert at 80 compute-hours; (3) Launch plan at $0.106 per CU-hour (about $11 for 100 CU-hours; paid, needs approval). Seven-day measurement continues.
- cPanel cron as a scheduler (evaluated, not implemented): server cron runs to the minute and costs nothing. (a) Health check from cron: `curl` the release and pages and email the owner through cPanel mail on failure; needs no credential; one new crontab line added by single-line edit (never replacing the crontab, MZH lines untouched). Recommended if the Board wants reliable monitoring. (b) Starting GitHub scraper runs from cron needs a GitHub token stored on the shared host (fine-grained, actions:write on this repository only, file mode 600); adds a credential to rotate; not recommended unless (a) and the catch-up prove insufficient.

### 10 December 2026: Phase 2 hotfix release, Neon protection and three-run schedule

Board decision of 10 Dec. Each code change was merged and verified separately, against the current master.

Releases (canonical cPanel deploy, each followed by the post-deploy checks):

| PR | Commit | What | Production check |
|---|---|---|---|
| #272 | `d0a7912` | Automatic publication follows the source setting again (D-046); stale review reasons refreshed; expired pending vacancies leave the review queue | Live `d0a7912`; pages 200; crontab unchanged; `sw.js` 0 `importScripts`; `runtime.previous` kept |
| #273 | `316dae2` | Visitor counter batched (one database visit at most every 15 minutes per process); watchdog database checks every 3 hours; daily Neon usage check | Live `316dae2`; same checks; `/api/visitors` answers from the buffer |
| #274 | `365deac` | Normal collection 3 runs a day (06:30, 12:30, 19:30 Tanzania); one catch-up per missed time; one run at a time; run titles show the reason | Live `365deac` (no app change); run title "Daraja Job Scrapers (push)" confirmed |
| #271 | `d42a172` | Phase 2 hardcoding register (docs only; no release) | All 27 findings kept |

Automatic publication, verified on the first scraper run with the hotfix (run #1030, 10 Dec 12:43 UTC) and in the database:
- Published automatically: 0. No collected vacancy was eligible this run; the safeguards held each one for a recorded reason.
- 37 scraper-held records were written with their current review reason (10 new Fursa leads, 27 existing records). The 5 CRDB vacancies that showed the stale "secondary discovery lead" note now show their real reason: the editorial draft keeps too much of the original wording (originality review). The Ajira and AjiraWeb vacancies show "not verified at the original source".
- Fursa: 10 new and 17 updated discovery leads, all held; 3 identified as duplicates of more authoritative listings. 0 blocked by fee, scam or block rules this run.
- Administrator decisions: 0 human-moderated records changed (8 Fursa and 2 Career Options records held by a person stay held).
- Active review queue: 296 (admin dashboard and database agree). Expired pending vacancies excluded from active review: 236 (Fursa 218, CRDB 7, Career Options 6, ReliefWeb 3, Daraja 2). Nothing deleted, republished or re-dated.
- In active review by source: Fursa 275, AjiraWeb 9, CRDB 5, Standard Bank 3, Ajira 2, ReliefWeb 1, Career Options 1.
- The 14-day expiry for verified vacancies without an official deadline (D-045) is unchanged: it applies when an administrator publishes; automatic publication still requires an official deadline.

Configuration changes:
- Fursa Tanzania: automatic publication switched off in /admin/sources (collection and discovery stay on; vacancies, configuration and history kept). Fursa items were already held as discovery leads; this removes the misleading override.
- Repository variables: `SCRAPER_RUN_TIMES=06:30,12:30,19:30` (catch-up times) and `NEON_PROJECT_ID`. The Neon usage check needs the owner's `NEON_API_KEY` secret (organization key for the Daraja project); until it is added the check reports that it is skipped.

cPanel availability monitor (installed 10 Dec, approved by the Board):
- `~/.daraja-monitor/health-check.sh` (copy of `ops/cpanel/health-check.sh`, sha256 `880d5b4f…32fa`, mode 0700, folder 0700). Checks `ajira.daraja.co.tz/api/health/release` (reads the release file, no database) and `daraja.co.tz/` (a separate Laravel site on its own MySQL database, verified in its `.env` without printing secrets). 20-second timeouts, `flock` against overlap, logs capped at 200 lines.
- Recipient: the existing cPanel cron email address (owner's choice), stored in `~/.daraja-monitor/health.conf` (mode 0600).
- Test with a copy pointed at a missing page: one DOWN email after the second failed check, nothing on the third, one RECOVERED email when it answered again. Test copy removed.
- Cron: one line added through cPanel > Cron Jobs after backing up the crontab (`.daraja-deploy/crontab.manual-backup-20261210…`). Both MZH lines verified present and unchanged; new baseline `~/release-checks/crontab-after-monitor-20261210.txt`. Final crontab (MAILTO hidden): MZH scheduler, MZH backup, Studio cron, process monitor, nproc guard, THA health import, and `*/10 * * * * /bin/bash /home/darajaco/.daraja-monitor/health-check.sh >> /home/darajaco/.daraja-monitor/cron.log 2>&1`.
- It does not prove the database is healthy; the watchdog's 3-hour database checks remain for that.

Baseline for the seven-day measurement (Neon project API, read without waking the database):
- 10 Dec 11:50 UTC: 32.62 CU-hours (3.44 a day, database awake about 13.6 hours a day, projected 106.5 for December).
- 10 Dec 13:37 UTC, after the releases: 33.04 CU-hours. Today's figure includes deploy checks, three scraper runs and the verification queries, so it is not a measure of the savings.
- Measure daily at about the same time: CU-hours per day, projection, scraper runs (by reason), failures, catch-ups, active review backlog and automatic publications. No saving is claimed until a full week has run with all three changes. If the projection stays above 100 after the first days, escalate before the allowance runs out; any paid plan needs separate owner approval.

Adaptive collection scheduling (Board item 4), checked against existing data:
- Not supported by existing data, so it goes to Phase 3. Visits are stored only as monthly totals (`VisitorCounter`) and job views only per day (`JobViewDay`); there is no hourly activity, no search log and no source publication time (`Job.createdAt` is when Daraja found a vacancy, not when the employer published it). Scraper start, finish and outcome are available from the GitHub run history.
- Smallest safe first step for Phase 3: an hour-of-week bucket on the existing buffered counters (no personal data, bots already excluded), written in the same 15-minute batch so it adds no database wake-ups. A weekly calculation can then suggest `SCRAPER_RUN_TIMES` within the 3-run limit, with the fixed times as fallback. Not built now.

### 10 December 2026 (later): operational workstream closed

- Neon usage alert working: the owner created an organization API key limited to the Daraja project and stored it as the `NEON_API_KEY` repository secret (the key was never shown to or handled by the assistant). Manual run #2 read the project usage without waking the database: 33.25 of 100 CU-hours, 3.46 a day, projected 107.2, so it raised the "projected overrun" alert as designed. A Neon "Install & Authorize" GitHub app page (write access to code, secrets and workflows in all repositories) was opened by mistake and closed without installing.
- Repeated alerts removed: the check now fails, and GitHub emails, only when the level rises (projected overrun, then 80, then 90); the level already reported is kept in the Actions cache for the billing period. Every run still writes the figures to the run summary.
- cPanel monitor emails were not arriving: Gmail rejected them because the server sends as `darajaco@c8.my-control-panel.com`, which fails SPF (bounce: "550-5.7.27 ... SPF authentication didn't pass"). The monitor now sends from `noreply@daraja.co.tz` (SPF `+a` covers the server; DKIM published). The owner confirmed the test email arrived; a full down/recovery test ([TEST 5]) produced one DOWN and one RECOVERED message and no bounce. Installed copy sha256 `7a588c48…`.
- Same root cause, not changed (outside this workstream; MZH lines are locked): the crontab `MAILTO` warnings (for example the process monitor) also come from the server host name and are rejected by Gmail.

### 10 December 2026: Phase 3.1 shared URL-safety guard; D-047

- D-047 recorded (DECISIONS, PRODUCT): Daraja is an inclusive opportunity platform; jobs at every level now, and later scholarships, training, grants, legitimate financing, entrepreneurship and youth programmes. The extra modules are not built; collection and verification are designed for reuse.
- Phase 3 plan added to ROADMAP (steps 3.1-3.7).
- 3.1: `lib/url-safety.cjs` replaces three text-only private-address checks and seven host lists (HC-08, HC-09). It adds a DNS check against private and reserved IPv4/IPv6 ranges, including mapped and NAT64 forms, and re-checks every redirect by hand, with hop and time limits. It is used by the configurable agency reader (including the admin Test action, which runs on the production server), employer-website discovery, source-page reading and the discovery feed. Admin-entered source URLs are text-checked when saved.
- Host semantics kept per use: application links still exclude social and ad hosts; WhatsApp application links are still held as messaging-only, not treated as unsafe. Slightly stricter in three places: IP-literal URLs are rejected everywhere; job boards (AjiraWeb, Indeed and others) are never independent evidence for the no-deadline expiry, as D-045 already states; and www.whatsapp.com application links are now also held as messaging-only.
- Correction to the register: the production server did fetch administrator-entered URLs through the Test action, so HC-09 was a real path (admin-only). Fixed by 3.1.
- DNS rebinding closed at the request boundary (Board condition before merge): real requests are made with node:http(s) and a guarded socket `lookup`, so the address that is checked is the address the connection uses. Bodies are read uncompressed and capped at 5 MB. Test doubles keep the pre-check.
- Tests: guard tests (address ranges, DNS, redirect chain to a metadata address blocked before it is fetched, hop limit, size limit, a request to a local service refused at connection time), plus a test DNS helper so no test depends on real DNS. 577/577; build OK.

### 10 December 2026: Phase 3.1 released and verified; Phase 3.2 built

Phase 3.1 (#277, `b225c33`), owner-approved:
- Before merging: real requests now run through a pinned client. The checked address is the connected address, which closes DNS rebinding. A request to a local service is refused at connection time (test).
- A manual scraper run on the branch returned Fursa and AjiraWeb HTTP 415 and ReliefWeb 406. A run of the old code minutes later was clean. The same new code re-run on another runner was clean (Fursa 30, AjiraWeb 12, ReliefWeb 2, CRDB 9, Ajira 13; Career Options read 80 links in about 100 seconds). AjiraWeb's code did not change, so these were runner refusals, not a regression. On the server, the pinned client read the Career Options jobs page (2 MB) and the Fursa feed (200).
- Deploy: live `b225c33`; pages 200 (/, /jobs, /career-guides, /auth/signin, /sitemap.xml); crontab unchanged (both MZH lines); `sw.js` 0 `importScripts`; `runtime.previous` kept; cPanel monitor ok.
- Source testing in production: the Empower Tanzania Test checked 28 links through the guard (0 jobs, as in scheduled runs). Career Options' Test stopped at the existing 45-second limit; its full run takes 84-100 seconds, before and after this change.
- Application destinations: the apply route still sends candidates to employer destinations (CRDB sign-in pages, NIC mailto addresses checked).
- Neon: 33.66 CU-hours at 17:17 UTC (33.04 at 13:37). The interval includes three extra scraper runs, two deploys and verification, so it is not a measure of the savings. The projection is still above 100; the daily check reports each rise once.

Phase 3.2 (in review): source-specific collection rules moved from code into catalogue `collection` settings (HC-06), with tests proving the same behaviour:
- `authoritativeSnapshot`: the same 10 sources;
- `sourceIdAliases`: Standard Bank adopts earlier AjiraWeb copies, NMB its legacy ID;
- `applicationResolverHosts`: Ajira portal and NMB careers for the apply route;
- `searchEmployerWebsite: false` for Ajira, whose employers are public bodies;
- Ajira precedence 2.
New: `deniedStatuses` per source (ReliefWeb 406, Fursa and AjiraWeb 415). A refusal keeps the last known vacancies and warns instead of failing the whole run. Admins cannot set these from `/admin/sources`. Left as they are: the audited one-off cleanup tool and the Ajira quick guide, which checks the government host, not a source ID.

Additional Board requirements (10 Dec) mapped to Phase 3: discovery and verification notes kept out of descriptions, automatic search for the employer's own advert, reconsidering existing leads (3.5); informal application channels with proportionate checks (3.5b); coverage of every work level (3.4); adaptive scheduling within 3 runs a day (3.7). Future opportunity types stay documented under D-047 only.

### 10 December 2026: Phase 3.2 released; Phase 3.3 slice 1

Phase 3.2 (#280, `26649e5`), owner-approved. CI was green before merging. Deploy checks:
- live `26649e5`; pages 200; crontab unchanged (both MZH lines); `sw.js` 0 `importScripts`; `runtime.previous` kept; cPanel monitor ok;
- apply links redirect to CRDB sign-in pages.

The post-merge scraper run (#1035) succeeded. ReliefWeb's 406 was handled from its catalogue setting ("ReliefWeb Tanzania denied this run (HTTP 406); existing jobs preserved"). Fursa 30, AjiraWeb 12, CRDB 9, Ajira 13. Vacancy expiry is unaffected by source failures: the global lifecycle step (`archiveExpiredJobs`) runs before any source is collected and covers every source.

Phase 3.3 slice 1 (in review): `scraper/sources/platforms/smartrecruiters.js` is one reader for any employer on SmartRecruiters, configured by the source's `platform` settings (company, country, default employer name, ID prefix). It has a detector that proposes the adapter for a pasted SmartRecruiters URL. Standard Bank now runs on it with the same vacancy IDs; `standardbank.js` is a thin wrapper for existing imports. Admin selection of platform adapters comes in a later slice, with the admin form.

### 10 December 2026: Phase 3.3 slice 1 released; slice 2 (Workday)

Phase 3.3 slice 1 (#281, `520d64c`), owner-approved. CI green before merging. Deploy checks:
- live `520d64c`; pages 200; crontab unchanged (both MZH lines); `sw.js` 0 `importScripts`; `runtime.previous` kept; cPanel monitor ok.

Post-merge scraper run #1036: no failures; lifecycle step ran (0 due to expire); Fursa 30 (3 blocked as cross-source duplicates), AjiraWeb 12, CRDB 9, Ajira 13. Standard Bank found 0, the same as every run since at least `1ce9edd` on the old code: Stanbic has no Tanzania postings on SmartRecruiters at present, so there is no live posting to compare; the reader ran without error. Note: the SmartRecruiters reader calls the fixed host `api.smartrecruiters.com` with plain `fetch` (only the posting-page media lookup goes through `safeFetch`); the #281 description said all its fetches go through the guard, which was inaccurate. The host is fixed and the company id is validated, so no user-controlled address is fetched.

Phase 3.3 slice 2 (in review): `scraper/sources/platforms/workday.js` is one reader for any employer on Workday, configured by `platform` settings (tenant, instance, site, country name, closing-time offset, default employer, optional employer-name map, ID prefix). It uses Workday's country filter (fails loudly if the filter disappears, returns nothing when the country has no postings), fetches only through `safeFetch` (HTTPS only, no redirects), and keeps only postings whose page is on the same Workday site. Closing time, confirmed before merge against Workday's admin guide ("Job Posting End Date and Time Left to Apply": the job is unposted after 23:59 on the day before the end date, in the primary location's time zone) and live data (Absa Kenya postings with an 11 Dec end date were gone by 09:17 EAT on 11 Dec; "3 days left" for a 15 Dec end date at 09:20 EAT): the stored closing time is 23:59:59 EAT on the day before the end date, only when the primary location is in Tanzania. A posting whose primary location is elsewhere gets no closing time (its zone is unknown; the snapshot still removes it when Workday unposts it). No end date means no deadline. None of the 13 World Vision adverts states a different closing date in its text. Detector included.
- World Vision (`world-vision-careers`) now points at its Workday site and is enabled with `autoPublish: false`: vacancies are held for admin review. The real reader mapped all 13 current Tanzania postings (drivers, officers, advisers; Dar es Salaam, Arusha, Kigoma) from responses captured in the browser; nothing was written to the database.
- Absa (`absa-tanzania-careers`) is configured but stays disabled: Absa's Workday site lists no Tanzania postings at present (Botswana, Ghana, Kenya, South Africa only).
- Both are authoritative snapshots: a posting no longer listed is archived.

### 11 December 2026: Phase 3.3 slice 2 released; World Vision refused the runner

Before merging #282 the Workday closing-time rule was confirmed against Workday's own admin guide and live data (see the slice 2 entry); postings whose primary location is outside Tanzania get no closing time. #282 merged as `6085e65` (owner-approved), after rebuilding the branch's PROGRESS.md on master so the #279/#283 notes were kept. CI green. Deployed with the canonical command: live `6085e65`; pages 200; crontab unchanged (both MZH lines); `sw.js` 0 `importScripts`; `runtime.previous` kept; cPanel monitor ok.

Post-merge scraper run #1038: World Vision's first request was refused with HTTP 429 within 27 ms, so nothing was collected or written for it; other sources ran normally (lifecycle step ran). The same requests succeed from a normal browser. The different browser and runner responses suggest an environment-dependent refusal (as with ReliefWeb 406 and Fursa/AjiraWeb 415 earlier) but do not establish its exact cause. The watchdog starts a catch-up only when no run started, so failed sources cause no extra runs. Fix (#284): World Vision lists 429 in `collection.deniedStatuses`, the existing per-source setting: a refusal is a warning, existing vacancies are kept, and the next ordinary scheduled run retries (no extra runs, no faster retries). This improves the handling of HTTP 429 only; successful World Vision collection is still pending verification. Coverage: existing tests prove empty snapshots never mass-archive and expiry is independent of sources; new `test/source-refusal.test.js` proves only a source's own configured statuses count as refusals (503, missing country filter and 429 on other sources still fail), a refused source does not fail the run while real failures still do, and a refusal is handled before anything is saved, with deadline expiry running before any source. Extraction quality, employer names, deadlines and apply links remain verified only against the 13 real postings captured before merge, not yet from a production run. Separately, catch-up run #1037 (old code) failed on CRDB HTTP 503 and Shugulika HTTP 403; unrelated.

### 11 December 2026: #284 released; Phase 3.3 slice 3 (Greenhouse)

#284 merged as `439c527` (owner-approved; scope: World Vision 429 setting, one-line export, `test/source-refusal.test.js`, progress notes). CI green. Deployed with the canonical command: live `439c527`; pages 200; crontab unchanged (both MZH lines); `sw.js` 0 `importScripts`; `runtime.previous` kept; cPanel monitor ok. The merge itself started the existing on-push scraper run (#1039; the workflow runs on every master change under `scraper/`); no other run was triggered. In #1039 World Vision was refused again (HTTP 429) and reported as the warning "denied this run (HTTP 429); existing jobs preserved, retry on next schedule"; Ajira 13, Fursa 30, CRDB 10; lifecycle step ran; Shugulika HTTP 403 was still reported as a failure. AjiraWeb and ReliefWeb were also refused and preserved.

Outstanding verification: World Vision collection from an ordinary scheduled run (two refusals so far, both from GitHub runners; the browser is not refused). If it succeeds: check saved descriptions, employers, deadlines, official apply links and duplicate handling before calling the source operational. If refusals continue: options using existing resources only are (a) keep it as a warning and enter World Vision Tanzania vacancies through the existing admin form with the Workday page as evidence, or (b) ask World Vision whether automated reading of their public careers API is acceptable. No paid service, proxy or access workaround.

Phase 3.3 slice 3 (in review): `scraper/sources/platforms/greenhouse.js` reads a Greenhouse Job Board (public API, through `safeFetch`, HTTPS only, no redirects). Configured by `platform` (board, country name, default employer, optional employer-name map, ID prefix). Keeps only postings whose stated location or office names the country (template placeholders such as `{{Fill In}}` never count: the real One Acre Fund Tanzania board also carries a Burundi role with that placeholder). Deadlines: Greenhouse's structured `application_deadline` first, otherwise the advert's own labelled date via the existing `extractDeadlineText` ("Application Deadline" heading then "14 February 2027" on the real advert); a stated time is kept exactly in Tanzania time; a time in another zone, or none stated, means no time is guessed; no date means no deadline. Apply link: the Greenhouse job page (tracking parameters dropped), else the board's own job URL. One Acre Fund (`one-acre-fund-careers`) now points at its Tanzania board, enabled with `autoPublish: false`. Pre-merge review found a gap: a reader drops a posting whose location is unclear (for example a `{{Fill In}}` placeholder), and an authoritative snapshot would then close an existing job that nothing says has closed. There is no shared way yet for a reader to report an incomplete collection. So One Acre Fund is not an authoritative snapshot (`authoritativeSnapshot: false`): its jobs close by their own deadline or the normal listing expiry. Follow-up (separate approval): a shared incomplete-snapshot signal in the save step, used by the Greenhouse and Workday readers; World Vision (Workday) has the same gap but collects nothing yet. Focused tests added for the gaps found: placeholder description, missing deadline and missing employer are held by the existing publication checks (nothing filled in); locations without a country are not assumed to be Tanzania; a repeated posting is saved once with a stable ID; One Acre Fund jobs are not closed by the snapshot rule. Lever: searched for Tanzania employers on it and found none, so no reader was built.

### 11 December 2026: #285 released and checked; duplicate defect found and fixed (in review)

#285 merged as `a4a7e67` (owner-approved). Before merging, the review found and closed one gap (One Acre Fund not an authoritative snapshot; see the slice 3 entry) and added focused tests; 600/600; CI green. Deployed with the canonical command: live `a4a7e67`; pages 200; crontab unchanged (both MZH lines); `sw.js` 0 `importScripts`; `runtime.previous` kept; cPanel monitor ok.

Code deployed is not the same as collection verified. Automatic run #1041 (on `a4a7e67`): One Acre Fund found 1 Tanzania vacancy, created 1, held 1; the Burundi placeholder role was left out. In admin (normal workflow): "Tanzania Human Resource Senior Coordinator", One Acre Fund Tanzania, Iringa, Tanzania, Full time, closing 14 Feb 2027 (the advert's own text), application link the Greenhouse job page; status Needs review (source not approved for automatic publication; the editorial draft retains substantial original wording and needs the existing originality review). It stays held. World Vision was refused again (HTTP 429) in scheduled run #1040 and in #1041: three refusals, all from GitHub runners, all recorded as warnings with records kept. Shugulika HTTP 403 still reported as a failure.

Defect found in that check: the same vacancy was saved twice. Fursa (job board, discovery lead) already had "Human Resource Senior Coordinator", One Acre Fund, Iringa, closing 14 Feb 2027, waiting for a description; the employer's own advert was saved as a new job. Cause: `findCrossSourceDuplicate` (`scraper/lib/store.js`) matched only identical titles and employers (ignoring capitals), so "Tanzania ..." and "One Acre Fund Tanzania" did not match; and once two copies exist, each source keeps refreshing its own copy and never compares again.

Fix (in review, #286; corrected 11 Dec after owner review): a matching position, employer and closing day (compared without country words, company-type endings, punctuation or a trailing "at <employer>") only makes two adverts POSSIBLE duplicates. They are treated as the same vacancy only with corroborating evidence: the same vacancy-specific official link, accepted only where a supported job-link structure gives the identifier its meaning (Greenhouse `/jobs/<id>` or `gh_jid`; Workday `/job/..._<requisition>`; SmartRecruiters `/<company>/<id>`; Lever `/<company>/<uuid>`; BrassRing `jobid`; otherwise a job segment such as `/jobs/`, `/vacancies/` or `/job-posts/` followed by a non-year number, a code with digits or a slug of three or more words). Numbers anywhere else (organisation IDs, tenants, years, page or campaign numbers) are ignored; sign-in, authentication and registration pages, general careers pages and email addresses never count, because one portal or inbox serves many vacancies (corrected again 11 Dec after owner review: `careers.example.com/auth/login?tenant=123` and `careers.example.com/careers?year=2026` had counted as identity because a parameter contained three or more digits) or the same employer-issued reference stated in the advert ("Ref", "Job ID", "Vacancy no.", "Requisition"). Conflicting locations ("Iringa" vs "Arusha"; "Iringa" and "Iringa, Tanzania" agree) or conflicting references mean different vacancies. Without evidence the records are kept apart: nothing is merged, skipped or archived. This also applies to exact title matches, which were merged without evidence before #286; such pairs may now both appear in the review queue. With evidence: a more authoritative source takes over the weaker listing (existing behaviour; admin edits and decisions are preserved by the existing write rules); when a source refreshes its own copy and a more authoritative source already lists the same vacancy, that copy is archived, only if it is unpublished, unedited and has no recorded administrator decision (`moderatedById` or `moderatedAt`). The real pair is covered by evidence: the Fursa lead's application link is the same Greenhouse job page (`job-boards.greenhouse.io/oneacrefundtanzania/jobs/8392351`). Descriptions are read only for possible candidates, to keep database work small.

Tests (`test/cross-source-duplicates.test.js`, written first; 5 failed on the first #286 version, and the 3 link regressions failed on the second): the real pair via the shared link; Driver in Iringa vs Arusha kept apart; conflicting references kept apart even with the same link; a matching reference corroborates; no evidence, a login page, an email address or a generic careers page keep records apart; archiving only with evidence; adminEditedAt, moderatedById, moderatedAt alone, or published each protect a copy (and it is not looked up); an authoritative copy is never archived by a weaker one; no-deadline lookups unchanged; general links (auth/login with a tenant number, careers with a year, register with a campaign number, sign-in with an organisation ID, job lists with page numbers, a year after /vacancies/) give "unknown" and do not cause a distinct vacancy to be skipped, overwritten or archived; supported structures (the real Greenhouse link, gh_jid, Workday, SmartRecruiters, Lever, BrassRing, CRDB job-posts, /jobs/<id>, 3-word slugs) still match, different IDs on one structure do not, and employer references still corroborate. Three existing precedence tests give their pairs a shared vacancy link. 613/613.

Effect on existing jobs after release: through normal runs only. The Fursa lead for this vacancy would be archived on Fursa's next run (unpublished, unedited, no decision, same official link); the One Acre Fund job stays held for review. No bulk change.

Missing-description problem: stays open. This fix lets a discovery lead be replaced by the employer's verified advert when Daraja collects that advert; leads whose employer advert Daraja cannot collect still show "Complete description" and stay held. Finding the original advert for those (Phase 3.5) is not done.

Open items: World Vision collection unverified (blocked by refusals); shared incomplete-snapshot signal (prepared next, for approval); One Acre Fund originality review (admin).

### 11 December 2026: shared incomplete-run signal (in review, #287; builds on #286)

What could fail: a source marked as an authoritative snapshot closes saved jobs that are missing from a run. The platform readers (Greenhouse, Workday, SmartRecruiters) drop adverts they cannot read, so an unread advert would have been treated as a closed vacancy. This is why One Acre Fund went live without the snapshot rule. World Vision (Workday) and Standard Bank (SmartRecruiters, already a snapshot source) had the same exposure.

Change: a reader reports adverts it could not read (`health.incompleteSnapshot`, with a count). The runner turns that into save options (`saveOptions`, shared with the tests), and the save step then closes nothing missing from that run, with the warning "N posting(s) could not be read; jobs missing from this run were not closed". Deadline expiry is unaffected. Each advert has one of three outcomes: read; positively outside the target country; or unread. Greenhouse: outside only when a stated place names a real country other than Tanzania (country names from the standard region list built into Node, `Intl.DisplayNames`) and no place names Tanzania; a comma, a city alone ("Kigali", "Iringa"), "Head Office", "Remote", an empty value or a template placeholder is uncertain and counts as unread, as does a Tanzania advert that fails any check (corrected 11 Dec after owner review: a Tanzania advert with a missing title had been counted as foreign). Workday and SmartRecruiters: adverts already identified as local by the platform's own country filter or code count as unread whenever they cannot be mapped. The shared clean-up step (`deduplicateJobs`) now reports how many adverts it dropped (no title or employer), and the three platform readers count those as unread too. With this in place One Acre Fund is an authoritative snapshot again.

Tests (`test/incomplete-snapshot.test.js`): the regression (one valid Tanzania advert plus one with a missing title, through collection and saving: run marked incomplete, missing jobs stay open, expiry still runs; failed before the correction); an incomplete run closes nothing while a complete run still does; country classification (Kenya and the real Burundi role are elsewhere; mixed Kenya/Tanzania is ours; comma-only, city-only, Head Office, Remote, empty and placeholder are uncertain); Greenhouse missing title, unusable link, city-only; SmartRecruiters off-platform local posting (a Kenya posting is elsewhere); Workday off-site posting; adverts dropped for no employer. 628/628 on master with #286 and #288. Local validation: tests, ESLint, deploy-script syntax and the production dependency audit pass; Prisma generate/validate and the production build cannot run in this workspace (blocked downloads: Prisma engines, Google Fonts), so the full build runs on GitHub with both changes together.

Limitations: other sources' readers do not report unread adverts yet; the save step is protected only where a reader reports.


### 16 December 2026: #286 and #289 released; reconciliation and category corrections (in review)

Released (owner-approved 16 Dec). Master had moved on with #288 (Fursa role details in review drafts, merged 14 Dec), so both changes were first re-tested on it: 628/628. #286 merged as `dfe8903`. #287 could not merge cleanly: its branch began before #286 and #288, so GitHub saw a false conflict in PROGRESS.md. The same reviewed 12 files were placed on a fresh branch from master as #289 (CI green) and merged as `2dede40`; #287 was closed with a note. Deployed with the canonical command: live `2dede40`; pages 200; crontab unchanged (both MZH lines); `sw.js` 0 `importScripts`; `runtime.previous` kept; cPanel monitor ok.

First runs on the new code (two on-push runs, one per merge; no failures, no jobs wrongly closed). World Vision collected for the first time in run #1057: 5 Tanzania vacancies saved and held for review (World Vision Tanzania, VisionFund Tanzania Microfinance Bank, and "World Vision" for a global role); Wash Finance closes 17 Dec 2026 (Workday end date 18 Dec), the others have no stated end date and no deadline; checked in admin: official Workday application link and full description; held for the existing originality review. One Acre Fund: its job had been published by an administrator, so the scraper left it unchanged (`preservedPublished`). Standard Bank: no Tanzania postings.

Two defects found in that check, both fixed in review (branch `fix/reconcile-and-categories`):

1. Duplicate reconciliation from the authoritative side. What failed: the Fursa lead for the One Acre Fund vacancy (same Greenhouse job link) stayed in the review queue. Cause: a weaker copy was only retired when the weaker source re-read it, and Fursa no longer lists that November lead. Change (`scraper/lib/store.js`): when a source refreshes its own job, or takes over a weaker listing, every weaker copy of the same vacancy (same evidence rule: a shared vacancy-specific link or employer reference, no location or reference conflict) is archived, only if it has no administrator edit, decision (`moderatedById` or `moderatedAt`) or publication. The authoritative job itself is never archived and a published or edited one is not changed. Tests: the real pair (retired when the employer's published job is refreshed); no evidence, a general page, a location conflict, an edited, decided, decision-time-only or published copy are all kept; a weaker source never retires a more authoritative copy; a takeover retires further weaker copies. Two earlier assertions changed on purpose: the authoritative refresh now does retire the weaker copy, and protected copies are now looked up (they are still never archived). Extra database work: one lookup per job a source refreshes. Existing jobs: the Fursa lead would be retired on One Acre Fund's next run.

2. Category classifier. What failed: World Vision's "Information Communication & Technology Officer" was filed under Sales & Marketing and "Director of Monitoring, Evaluation, Research and Learning" under Education. Cause: `scraper/lib/categories.js` took the first rule that matched anywhere in the title, in a fixed order; the Technology rule knew only "ICT" and "information technology", so "communication" matched Sales & Marketing first, and "research" matched Education before anything about monitoring and evaluation. Tests also showed common vocational and casual work (plumber, mason, carpenter, welder, tailor, machine operator, cleaner, waiter, farm worker, cashier, courier, monitoring and evaluation) falling into General. Change: for the title (and employer), the category with the most specific matching term (the longest match) wins, ties keeping the rule order; administrator keywords and the internship, graduate and trainee rule still decide first. Generic job vocabulary added in English and Swahili (no employer or vacancy names): the spelled-out ICT phrase; monitoring and evaluation, M&E, MEAL, MERL; plumber, mason, carpenter, welder, steel fixer, tiler, fundi bomba/seremala/uashi, mwashi; tailor, seamstress, machine operator, mshonaji; waiter, waitress, bartender, barista, cleaner, mhudumu, msafishaji; farm worker/hand/attendant/manager, shamba; cashier, shop attendant, merchandiser, keshia, muuzaji; courier, delivery rider, loader; watchman, askari. Tests (`test/category-classifier.test.js`): 35 representative professional, vocational, skilled, casual and entry-level titles (15 were wrong before); plain research and communications roles keep Education and Sales & Marketing; admin keywords keep priority; unmatched titles fall back as before. On the 72 job titles in the test fixtures only the intended ones changed. Existing jobs: re-classified only through normal runs, and never where an administrator edited the job. Admin category keywords are all empty in production, so the built-in rules decide.

635/635 tests, ESLint clean. Still open: missing descriptions for job-board leads whose employer advert Daraja cannot collect (unfinished); World Vision and One Acre Fund jobs awaiting administrator originality review.


### 16 December 2026: #290 released; retired copies stayed in the review queue (fix in review)

#290 merged at the verified head as `51689fb` (owner-approved; CI green). Deployed with the canonical command: live `51689fb`; pages 200; crontab unchanged (both MZH lines); `sw.js` 0 `importScripts`; `runtime.previous` kept; cPanel monitor ok.

Production outcome (on-push run #1058; no failures, no expiry problems): One Acre Fund reported one weaker copy retired (`supersededArchived` 1) and its published, administrator-edited job kept unchanged (`preservedPublished` 1). World Vision was refused again (HTTP 429, recorded as a warning, records kept), so its jobs were not re-read: the two wrong categories (ICT Officer under Sales & Marketing, the monitoring and evaluation director under Education) remain until a World Vision run succeeds. Unresolved: the Fursa lead still appears in the admin "Needs review" queue, and its active state cannot be confirmed from the admin screens.

Cause found: retiring a copy only set `active: false`. The admin review queue (`reviewQueueWhere`) selects by review status only, so a retired copy that was still waiting for review stays in the queue (and could be published by mistake). The queue cannot simply hide inactive jobs, because employer submissions are saved inactive while they wait for review. Fix (in review, branch `fix/retired-copies-leave-queue`): a retired copy is now also archived (`moderationStatus: "ARCHIVED"`) with the note "Archived automatically: the same vacancy is listed by <source> (same official link or employer reference)"; no administrator decision is recorded. When looking for weaker copies, the save step now also finds copies an earlier run made inactive while still waiting for review, so the Fursa lead is archived on One Acre Fund's next run. An inactive copy never counts as the better listing; employer submissions (source `daraja`, the most authoritative) are never archived by a scraper. Tests: four failed on the live code (including the regression for an earlier-retired copy) and pass now; 638/638, ESLint clean.


### 16 December 2026: #291 released (duplicate resolved); admin platform selection (in review)

#291 merged at the verified head as `587a9e3` (owner-approved; CI green). Deployed with the canonical command: live `587a9e3`; pages 200; crontab unchanged (both MZH lines); `sw.js` 0 `importScripts`; `runtime.previous` kept; cPanel monitor ok. On-push run #1059: no failures; One Acre Fund archived one weaker copy (`supersededArchived` 1) and kept its published job unchanged (`preservedPublished` 1). In admin: the Fursa lead "Human Resource Senior Coordinator" now shows Archived with the note "Archived automatically: the same vacancy is listed by one-acre-fund-careers (same official link or employer reference)", the Needs review filter returns no copy of this vacancy, the One Acre Fund job is still Live and edited by admin, and the "Posted on Daraja" (employer submission) count is unchanged at 22. World Vision was refused again in #1058 and #1059 (HTTP 429, warnings, records kept), so its two wrong categories remain until a World Vision run succeeds.

Phase 3.3 admin platform selection (in review, branch `phase3/admin-platform-choice`). In /admin/sources an administrator pastes a careers link; Daraja checks it (new admin-only `POST /api/admin/sources/detect`, which reads nothing from the link) and proposes the matching reader (SmartRecruiters, Workday or Greenhouse), or the website reader when none matches; the administrator may always choose the website reader. One shared list (`scraper/sources/platforms/index.js`) pairs each reader with its link detector and its own settings check. A platform source is configured only from the link, Tanzania and the employer name, validated by the reader itself; other countries are refused, a board Daraja already reads (catalogue or admin) is refused, and fields such as precedence, collection rules or ID prefixes cannot be set this way. New sources still start switched off and held for review (existing rule). (Superseded in #293: they are snapshot sources under the complete-list rule.) Edit is allowed for website-reader sources and for platform sources an administrator added; catalogue platform sources (World Vision, Absa, Standard Bank, One Acre Fund) keep their catalogue settings. Test runs the platform reader once and saves nothing. The sources table shows a "<platform> reader" badge. No database migration (settings live in the existing `ScraperSourceSetting.config` JSON) and no new dependency. Tests (`test/admin-platform-selection.test.js`): detection for each platform and none; link-only settings with injected fields ignored; website reader choice; refusals (unsupported link, other country, World Vision and One Acre Fund boards already read, editing the same source allowed); an admin-added platform source merges into a runnable source; route rules (start off and held, catalogue platform sources not editable, test saves nothing, detect is admin-only). 644/644, ESLint clean. Not checked visually here (the production build needs Google Fonts, blocked in this workspace); the GitHub build compiles the form.
