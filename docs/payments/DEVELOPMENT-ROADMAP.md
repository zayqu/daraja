# Daraja Payments — Development Roadmap, Quality Gates and Acceptance Plan

**Document ID:** DP-PLAN-001 | **Revision:** 0.1 | **Status:** Planning baseline (not a project start or cost approval) | **Date:** 1 December 2026  
**Project:** Internal first-party API only. Production charging and database migrations prohibited until later explicit approval.

## 1. Delivery principles

1. **A smaller complete sandbox vertical slice** takes precedence over building four unfinished provider adapters.
2. Follow repository process `docs/START-HERE.md`: read → understand → plan → modify existing owner → test → cleanup → docs/progress → handoff.
3. One coherent payment owner. Reconcile legacy PRs **#74**, **#226** and **#254** before shared schema or entitlement changes; preserve the approved features and manually fulfilled TZS 30,000 / 14-day Ajira promotion.
4. Code review, QA, finance reconciliation and separate security sign-off; all changes scoped to drafts until gates met.
5. Keep live billing disabled; no external providers, merchant credentials or migrations during requirements work.

## 2. Milestones and dependencies

| Stage | Planning duration* | Deliverables | Exit / acceptance gate |
| --- | --- | --- | --- |
| M0 — Charter / regulatory and financial boundary | 1–2 weeks overlapping M1 | Legal-entity/app inventory, funds-flow diagram, compliance inquiry, owner-approved MVP scope | Owner and reviewer agree no custody, third-party merchants or unauthorised switching |
| M1 — Requirements and vendor RFI | 2–4 weeks | Signed-off `SRS.md`, direct/aggregator RFI replies, weighted evaluation, initial cost scenarios | Choose one provider candidate and obtain **documented** sandbox access; open issues recorded |
| M2 — Architecture and threat model | 2–3 weeks overlapping M1/M3 | ADR, OpenAPI, data/ledger model, auth boundary, callback threat model, schema migration/rollback plan | Security/design review; one canonical billing implementation selected |
| M3 — Internal sandbox core | 4–7 weeks | Authenticated multi-app API, price snapshots, invoice/attempt model, idempotency, fake provider, ledger/outbox, tests | Multi-app isolation/concurrency and money integrity proven in isolated DB |
| M4 — First provider sandbox | 3–5 weeks | One official Tanzania provider adapter; status/webhook verification; reconciliation and failures | Provider contract tests and real approved sandbox end-to-end pass |
| M5 — Pilot app and release hardening | 2–4 weeks | Daraja Ajira featured booking sandbox, staff workflows, monitoring, runbooks, security/load/recovery tests | Full acceptance; commercial/legal and production gates pending owner approval |

* **Estimate, not deadline:** With two experienced engineers, part-time QA/security, responsive merchant onboarding and limited scope, **10–16 calendar weeks** for an internal sandbox MVP with overlapping stages. Provider delays, procurement, security findings, one-engineer staffing or scope expansion extend this. No commitment to background work or deployment is implied.

Additional direct wallet adapters are separately justified on coverage, fee and support data; plan **2–6+ weeks per provider**, not all at once. Full regulated third-party payment gateway is **out of scope**.

## 3. Stage deliverable packages

### M0 — Charter

- Confirm first-party platform names, ownership and legal entities; map settlement merchant accounts (shared only if provider contracts permit).
- Resolve internal orchestration vs regulated payment-system status with legal/compliance reviewer.
- List invoicing, tax/receipt, disputes and deletion-retention obligations by platform.
- Approve responsible owner, available staffing, risk tolerance, change management and sign-off workflow.

**Blocker:** no compliance determination is currently recorded; do not assume exemption.

### M1 — Provider evidence and requirements

- Send one RFI to **Vodacom M-Pesa, Airtel Money, Mixx by Yas, Selcom and AzamPay**, request API/sandbox terms for HaloPesa, T-Pesa and AzamPesa; PayPal subscription eligibility separately.
- Record evidence links and dates, partner/merchant requirements, named wallets, fees, settlement, incidents, refunds, API environments, status reconciliation, recurring mandates.
- Build 12-month TCO scenarios using **actual** transaction volumes/ticket size (not invented figures).
- Explicitly approve or defer every open SRS requirement.

**Blocker:** missing sandbox keys is not resolved by guessed endpoints or community SDKs.

### M2 — Design/security approval

- Agree target architecture in `SYSTEM-ARCHITECTURE.md`, OpenAPI contracts and error policy; decide whether app module is extracted at future milestone.
- Draw STRIDE-style threat model and cross-app ownership matrix.
- Define single canonical `Invoice`, `PaymentAttempt`, `ProviderEvent`, `LedgerEntry`, `PriceVersion` and `WebhookOutbox` owners.
- Plan account deletion/export integration and audit retention.
- Review PR #74 billing/entitlement limits and placeholder prices against D-036/D-043; reconcile #226 separate AzamPay ledger, then preserve #254 Selcom pure evaluator.
- Propose only additive Prisma migration with test fixture backfill and **fresh production restore point approval reserved for release**, not stage M2 execution.

### M3 — Build / CI

- Implement test-only canonical service boundary without a second unowned billing implementation.
- Fake provider for signed callback simulation, pending/failed/unknown and idempotent retries.
- Tests for currency-safe math, 20-way concurrent duplicate, app isolation, replay, refunds, provider outage, deletion, audit integrity, durable outbox.
- Quality gates: unit + isolated real PostgreSQL integration, lint, Prisma validate, production build, SAST/dependency and secrets checks; require maintained CI success **on current head**.
- Avoid new cron or automated production migrations.

### M4 — Provider sandbox

- Operator-provided merchant-specific official sandbox host/credentials, callback verifier test vectors, API version and merchant ID.
- Perform synthetic low-value sandbox checkout with distinct test buyer and no real consumer; test negative / delayed / duplicate / refunded / reversed paths.
- Reconcile provider settlement evidence and billable reference; never promote API ACK to paid.
- Maintain provider failure kill-switch and replay/runbook.

### M5 — Pilot and readiness

- Connect only approved Ajira featured-vacancy sandbox booking; **manual booking stays available** and featured admin review remains separate.
- Run phone and desktop EN/SW UX; access/permission tests; accessibility and provider-outage fallback.
- Run backup restoration and rollback table-top exercises; security review and acceptance evidence.
- Prepare *separate production-change request* detailing legal/merchant readiness, financial approval, fresh database restore point, rollout, reconciliation, incident ownership and rollback. No release without owner approval.

## 4. Acceptance traceability

| Acceptance test | SRS requirement | Gate |
| --- | --- | --- |
| No cross-app invoice/status/keys leakage | FR-001/002, NFR-002 | M3 |
| Concurrent same-key requests create one attempt; mismatched payload conflicts | FR-005 | M3 |
| All amounts exact: TZS 30,000 = 3,000,000 ISO minor units internally, and exactly 30,000 whole shillings at a provider boundary requiring that unit | FR-003/004, NFR-003 | M3 |
| Bad signature / replay / wrong merchant, amount, currency never pays | FR-008, NFR-001 | M3/M4 |
| Paid cannot follow only a redirect or status lookup ACK | FR-006/008 | M3/M4 |
| Provider outage, callback loss and out-of-order events reconcile | FR-009/010, NFR-005 | M3/M4 |
| Refund/reversal posts audit and compensating journal | FR-009/015 | M3/M4 |
| Existing Ajira manual featured booking remains unchanged while flag off | FR-011/016 | M5 |
| Account erasure detaches active account while preserving minimum evidence | FR-012, NFR-004 | M3/M5 |
| No live billing / production migration until authorisation | FR-011, NFR-007 | Every gate |

## 5. Decision log and blockers

| Question | Current state | Owner/action |
| --- | --- | --- |
| Scope | **Approved:** only own platforms, no public third-party gateway | Preserve |
| Pilot offer | **Existing accepted decision:** featured job via admin-configured TZS 30,000 default / 14 days | Preserve D-036 |
| Paid CV extras | **Disabled:** TZS 15,000 and TZS 5,000 settings defaults | Preserve D-043 |
| Employer subscriptions | Unpriced; features, quotas, cadence and trial need approval | Product owner before checkout |
| Pilot provider | Not selected, await formal RFI and account-specific sandbox | Finance/product/engineering |
| Legal/regulatory status | Not confirmed | Qualified local legal/compliance review |
| Merchant agreements across apps | Not confirmed | Provider and platform owner |
| Production DB migration | **Not authorised** | Separate explicit approval + verified restore point |
| Billing deployment | **Not authorised** | Separate explicit approval + rollback/reconciliation review |

## 6. Coordination and handoff

- Parent draft: **PR #253** (requirements and research). Do not assume docs PR merge authorises runtime rollout.
- Related drafts: **#74** billing foundation (older, needs rebase/limits review), **#226** AzamPay booked payment (overlap), **#254** Selcom offline status evaluator (CI success last verified 30 November).
- Next accountable work: obtain written vendor replies, complete compliance review and secure commercial approval. Only then write one reconciled implementation PR.
- Record each test run, migration, security review and deployment as separate verifiable evidence. Never label untested work finished.

**Roadmap exit gate:** owner signs off scope, staffing, budget ceiling, selected provider and readiness rules; only then commence M2/M3 implementation. This roadmap itself is not an expenditure or production change approval.
