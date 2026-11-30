# Daraja Payments — Software Requirements Specification (SRS)

**Document ID:** DP-SRS-001 | **Revision:** 0.1 | **Status:** Draft for review | **Date:** 1 December 2026  
**Owner:** Workstream E — Payments and billing  
**Scope decision:** Daraja Payments serves **only platforms owned and operated by the same organisation**. No external third-party merchant onboarding, funds pooling, payment switching for unrelated merchants, escrow or public gateway offering is authorised.

## 1. Purpose, scope and success criteria

Build a reusable **internal payment orchestration API** that allows multiple first-party Daraja platforms to request payment, receive verified status, reconcile provider settlements, bill approved packages and expose application-specific subscription entitlements. The service **never holds customer money** or takes raw payment-card credentials. Licensed/contracted providers perform collection and settlement.

**Pilot:** Daraja Ajira's existing featured-vacancy booking, initially a one-time TZS purchase. Existing manual WhatsApp/M-Pesa booking remains unchanged until separate approval of a working replacement. General access to public jobs and job applications remains free. Employer subscription prices, benefits, trials and renewal policies are **not approved**.

**Success for sandbox MVP:** A first-party application can create one immutable invoice/payment intent, run simulated checkout, receive a verified idempotent provider event, reconcile its amount/currency and safely record success/failure with **no duplicate collection or cross-application data leakage**, while live collection remains disabled.

## 2. Stakeholders and responsibility

| Party | Responsibility |
| --- | --- |
| Platform owner | Approve business scope, price/fee/refund terms, vendors, operational budget and go-live |
| Product / payments lead | Own requirements, workflow, acceptance criteria and commercial decisions |
| Security/privacy reviewer | Threat model, access boundary, secrets, retention and regulator/legal consultation |
| Engineering | OpenAPI contract, transactional database design, provider adapters, tests and operations |
| Operations/finance | Merchant agreement, fees, settlement reports, reconciliation, refunds, incident handling |
| Each Daraja platform | Own products, buyer-facing consent, fulfilment and its own entitlements; never trust a client success redirect |
| Licensed provider | Payment collection, customer authorisation, provider status, settlement, disputes as contracted |

Regulatory status, business entity alignment and merchant-account-per-platform rules require legal/provider confirmation. This SRS does not assert any licence exemption.

## 3. Functional requirements — prioritised

Priority definitions: **MUST** = sandbox MVP; **SHOULD** = next vertical release; **LATER** = separate approved release. Identifiers stay stable for traceability.

| ID | Priority | Requirement | Verifiable acceptance |
| --- | --- | --- | --- |
| FR-001 | MUST | Register and enable only explicitly allowlisted first-party applications, each with stable app ID and isolated credentials. | An unknown app or revoked key is denied; one app cannot enumerate another app's resources |
| FR-002 | MUST | Authenticate server-to-server caller and authorise requested operation per app, environment and resource ownership. | Cross-app reads, checkout, refund and event callbacks consistently return denied without revealing existence |
| FR-003 | MUST | Provide a canonical server-owned product/price version; no unapproved public price or limits. | Client-supplied amount/discount/currency is rejected or ignored; immutable approved snapshot is used |
| FR-004 | MUST | Create invoices and one payment intent per explicit attempt with ISO currency and exact integer minor-unit/decimal-safe amount. | TZS 30,000.00 persists as 3,000,000 ISO cents internally; a documented adapter converts exactly to whole-shilling provider amount 30,000 when required; no floating-point transformation |
| FR-005 | MUST | Enforce idempotency within application + environment + operation, bound to identical request fingerprint. | Same key and payload replay produces same result; same key with different payload conflicts; concurrent requests do not double-create |
| FR-006 | MUST | Simulate a provider offline with success, pending, rejected, timeout, reversal and duplicate/out-of-order callbacks. | Tests prove unverified input never marks an invoice paid |
| FR-007 | MUST | Use one provider per collection attempt and preserve original immutable attempt references. | Alternate provider retry uses a separate new attempt only after state/risk reconciliation |
| FR-008 | MUST | Verify authenticity and authoritative status before a transactional transition to paid; dedupe provider event ID and transaction ID. | Duplicate events settle once; bad signature, wrong amount, merchant, app, currency or env fail closed |
| FR-009 | MUST | Write auditable invoice, attempt, event and ledger/reconciliation records with exact amounts and timestamps. | Every paid invoice has linked verified provider evidence; mismatch is flagged, not silently balanced |
| FR-010 | MUST | Provide app-scoped payment read/status and authenticated outgoing webhook notifications to that platform with retries. | Delivery is signed, bounded and idempotent; no provider secrets or private customer info are leaked |
| FR-011 | MUST | Keep all new payment functionality disabled by default in production, with distinct sandbox identities and credentials. | Production fails closed without explicit gate; no live call is possible from test environment |
| FR-012 | MUST | Integrate billing events into canonical account export/erasure and lawful minimum payment-evidence retention. | Deletion removes active user linkage; retained records use opaque deletion reference under documented policy |
| FR-013 | SHOULD | Implement one approved Tanzania provider with official sandbox credentials and provider-specific status/webhook reconciliation. | Provider sandbox matrix passes, including uncertain states and merchant mismatch |
| FR-014 | SHOULD | Build an admin/finance reconciliation view scoped by app, merchant, provider and reporting period. | Unmatched, delayed, reversed and partial settlements are visible without granting privileges |
| FR-015 | SHOULD | Support operator-controlled refund/reversal requests, approval and confirmed provider results. | Refund requests and state transitions audited; delayed success cannot override reversal |
| FR-016 | SHOULD | Connect Daraja Ajira featured vacancy booking after independent sandbox acceptance. | Only approved genuine vacancies can be fulfilled; existing manual workflow remains functional during rollout |
| FR-017 | LATER | Enable recurring plans, billing cycles, renewals, cancellation, past due and paid-period entitlement policies. | Provider-approved mandate/renewal contract and commercial rules documented, tested and approved |
| FR-018 | LATER | Offer multi-currency, cross-border payments, tax/invoice extensions and additional provider adapters. | Currency/FX explicit and disclosed; no automatic unsupported TZS-to-USD conversion |

### Out of scope for the sandbox MVP

Third-party merchant onboarding; multi-merchant funds custody; payment switching as a commercial service; settlement or payouts to unrelated sellers; licensed escrow; card vault/PAN/CVV storage; autonomous dispute adjudication; automatic mobile-money debits; production billing; real customer notifications; external public APIs/SDKs.

## 4. Non-functional and compliance requirements

| ID | Requirement | Verification |
| --- | --- | --- |
| NFR-001 Security | OWASP API threats reviewed; least privilege, CSRF/origin controls where session cookies apply, mTLS/service auth as appropriate, TLS, secret rotation, input limits, allowlisted URLs, audit events. | Threat model and independent review; negative auth tests |
| NFR-002 Isolation | No app/merchant/test environment can access another's payer, invoices, status, credentials or ledger. | Adversarial cross-tenant matrix and database constraint tests |
| NFR-003 Integrity | Idempotent transactions, integer-safe money, atomic settlement, immutable journal and double-entry representation for financial posting when money movements are ledgered. | Concurrency and invariant/property tests; reconciled totals |
| NFR-004 Privacy | Store minimum payer identifiers; protect PII, mask reports; prevent payment secrets in logs; apply deletion and lawful retention. | Data inventory, export/erasure and log review |
| NFR-005 Reliability | Durable provider inbox/outbox and retry/backoff; unknown state never becomes paid by timeout. | Simulated duplicate, drop, restart, outage and reordered events |
| NFR-006 Observability | Structured status/latency/failure metrics by provider/environment/app without sensitive payloads; correlation ID. | Synthetic monitoring and runbook exercises |
| NFR-007 Recovery | Backups and verified restoration, rollback plan, deployment isolation, no destructive migration. | Isolated restore rehearsal; production restore point before approved schema deploy |
| NFR-008 Operability | Document runbooks for reversals, reconciliation variance, provider outage and credential compromise. | Tabletop incident walkthrough |
| NFR-009 Interoperability | Versioned OpenAPI 3.1, predictable errors, idempotency key semantics and timestamp formats; EN/SW customer UX at client. | Contract validation and backwards-compat tests |
| NFR-010 Performance | Latency, uptime, throughput and recovery SLOs are **TBD** after projected volume, provider SLAs and operational capacity are approved; do not invent numeric commitments. | Approved load-test profile and benchmarks |

## 5. Initial pilot scenarios

**Happy path:** Verified Ajira employer creates an approved featured booking → Daraja Payments snapshots TZS 30,000 (or current approved `promo.price`) and 14-day period (or current `promo.days`) → creates invoice/attempt → fake provider sends authenticated completion → verified settlement marks payment paid → Ajira admin approves fulfilment and posts WhatsApp/sets featuredUntil. Payment never automatically publishes a vacancy.

**Failures:** browser retries checkout; duplicate callbacks; invalid auth; same idempotency key different payload; wrong mobile number; wrong provider merchant; unknown/5xx; timeout after customer payment; partial payment; mismatched amount; status query contradicts webhook; refund/reversal; app revoked; user account deleted; original provider and alternate provider both return late success. All require deterministic results and audit trails.

## 6. Existing Daraja decisions preserved

- `DECISIONS.md`: D-008 topology; D-009 production protection; D-010 currency-safe money; D-023 erasure; D-036 manual featured booking / admin `promo.*` price default TZS 30,000 for 14 days; D-043 candidate paid extras remain **off**, with settings defaults TZS 15,000 tailored CV and TZS 5,000 cover letter.
- `SECURITY.md`, `ARCHITECTURE.md`, `AGENTS.md`, `docs/START-HERE.md`: mandatory authentication, ownership, audit, provider boundary and review rules.
- Draft PR #74 owns older sandbox billing/entitlement logic; #226 owns AzamPay-featured checkout; #254 owns offline Selcom status assessment; #253 contains this specification. **Do not merge conflicting schemas or duplicate payment owners**.

## 7. Unresolved approvals / traceability

- Business entity/platform inventory, merchant agreement ownership and regulatory review.
- Provider shortlist contract, sandbox details, API reliability and fee/settlement evidence.
- Employer Basic/Pro pricing and feature limits, trial and billing cycle.
- Tax/receipt, cancellation/refund, disputes, retention periods, paid-period access.
- Operational staff / incident escalation, service SLOs, deployment budget.
- Production schema migration with verified fresh restore point and explicit owner authorisation.

**Exit gate for SRS v1.0:** owner and security/finance reviewers sign off this scope and all MUST requirements; unresolved items are either decided or explicitly outside MVP. Draft is not implementation approval.
