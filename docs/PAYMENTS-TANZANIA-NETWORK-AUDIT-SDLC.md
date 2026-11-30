# Daraja Payments — Tanzania network API audit and engineering delivery gates

Research date: **30 November 2026**. Workstream E (payments). **Research/planning only.** No merchant onboarding, payment initiation, schema change, API keys, commercial commitment, licence application or deployment is authorised here.

## Decision

Build one internal, multi-application **payment orchestration API**, not a new funds-holding or multi-merchant payment gateway. An approved licensed payment provider settles funds. Each Daraja application keeps its own account, ownership, plans, invoices and entitlements. Use one contracted provider per **payment attempt**; allow explicit new attempts after failures without simultaneously charging by multiple providers.

**Do not assume direct integrations are cheaper.** A direct operator may need separate merchant agreement, security review, settlement account, public egress IP, callbacks, operator-specific support, and refund/reconciliation operations. Compare the contracted cost and operational overhead against an aggregator.

### Why this network list is complete for Tanzania

TCRA **Communications Sector Performance Report, September 2026** lists six mobile-money subscription operators: M-Pesa (41.43%), Mixx by Yas (31.92%), Airtel Money (15.53%), HaloPesa (10.15%), T-Pesa (0.87%), Azam Pesa (0.10%). Market shares are **subscription shares, not merchant API eligibility or expected sales conversion**.
Source: https://tcra.go.tz/tovuti/2026/mamlaka-website/documents/quarterly-statistics/Communications_Sector_performance_report_September_17112026_c2a82b1dd3.pdf

## Direct network/API evidence (as of 30 Nov 2026)

| Network | Official evidence | API and merchant classification | Unverified/blocked before implementation |
| --- | --- | --- | --- |
| **Vodacom M-Pesa Tanzania** | Official https://business.m-pesa.com/developers/ and https://business.m-pesa.com/vodacom-tanzania/business-onboarding-tanzania/ | **Confirmed direct developer programme**: C2B, reversals, transaction status, sandbox; organisation/shortcode and API product approvals required | Merchant eligibility, exact Tanzanian endpoints, sandbox secrets, callback auth, fees, cross-network API behaviour, recurring debit consent |
| **Airtel Money Tanzania** | https://developers.airtel.co.tz/home and Airtel official announcement https://airtel.africa/assets/pdf/press-release/Airtel-Africa-Developer-Portal_ENGLISH.pdf | **Confirmed direct developer programme**: register app, test API, obtain production approval; Airtel Africa describes collections and disbursements | Tanzania product-level permissions, collection method, callback, sandbox, IP allowlist, fees and settlement |
| **Mixx by Yas** | https://yas.co.tz/business-faqs/ and https://yas.co.tz/consumer-faqs/ | **Officially advertised secure API for online payment button**, and Lipa Kwa Simu merchant product receiving across MNOs | Public API schema/docs, merchant onboarding, whether programmable cross-network checkout is supported, status/webhook/refund, sandbox and fees |
| **HaloPesa** | https://halopesa.co.tz/ | **Merchant acceptance confirmed**; no public direct integration contract verified | Official direct API availability, onboarding contacts, sandbox, status callbacks, rates |
| **T-Pesa / TTCL** | https://ttcl.co.tz/t-pesa-lipa | **Lipa merchant collection product confirmed**; no public direct API contract verified | Direct developer access, status verification, endpoints/sandbox, merchant agreement, rates |
| **AzamPesa wallet** | https://azampesa.co.tz/en/faq-english | **Wallet and merchant payments confirmed**; no distinct direct wallet API independently verified | Direct AzamPesa API and commercial terms; do not confuse with AzamPay aggregation |

**Critical classification rule:** Being able to receive payments from another network via merchant number / TANQR / bank interoperability is **not** proof that a merchant developer can initiate, confirm and reverse a payment from that network through the same API. Require signed integration contract and end-to-end sandbox confirmation.

## Aggregator benchmark (retain until contract comparison)

- **Selcom Checkout:** https://developers.selcommobile.com/ — documented TZS checkout, multi-channel gateway and order status; direct Selcom merchant sandbox URL and callback signing vector not yet confirmed. Existing PR #254 provides an offline status evaluator, not live Selcom calls.
- **AzamPay:** https://azampay.com/products/payment-gateway — publicly advertises multi-wallet, card and bank aggregation. Existing PR #226 includes sandbox-focused featured-vacancy work and its own provider-specific security gates.
- **Do not remove either** until direct operators confirm merchant/API access, all six-network coverage, total delivered cost, settlement/reversals and live support. Fallback may be one contracted aggregator for hard-to-reach wallets, **not an automatic duplicate charge**.
- **PayPal** is a separate international / subscriptions candidate. Current PayPal account showed a visible subscription-plan UI, but merchant REST recurring permission and TZS currency support remain unverified. Never force currency conversion without approved pricing and disclosure.

## Formal software development lifecycle (SDLC)

This is the engineering process required **before** gateway code or a migration is merged.

| Gate | Required artifacts and checks | Exit condition |
| --- | --- | --- |
| **0 — Charter & legal boundary** | Product/merchant ownership, in-scope applications, payment funds flow, who holds funds, Bank of Tanzania regulatory/licensing counsel review, data processing/residency | Approved internal orchestration scope; no third-party pooled funds unless licensed |
| **1 — Requirements & provider RFI** | Functional requirements, non-functional SLOs, operator API matrix, merchant contracts, fees/settlement/refund questions, recurring capability, currencies, support & incident windows | Signed-off vendor comparison and official sandbox access for pilot |
| **2 — Architecture & threat modelling** | ADRs, context and sequence diagrams, trust/tenant boundaries, money/currency model, API version policy, key management, callback identity, signature/replay/SSRF analysis, data retention | Security review approves architecture and contract |
| **3 — Design & database migration plan** | OpenAPI 3.1 spec, response/error schema, idempotency contract, state machine, immutable invoice/price snapshots, ledger journal, migration/rollback plans, account export/delete | Data design reviewed, **isolated** test database set up; production restore point required for any future deployment |
| **4 — Test-driven implementation** | One canonical billing owner, provider interface, authentication, per-app tenancy, fake provider first; unit/contract/property tests | Static checks and negative test suite pass; no hidden payment side effects |
| **5 — Provider sandbox verification** | Real approved sandbox merchant, signed callback fixtures, retry/out-of-order tests, payer consent, all failure and refund paths, daily reconciliation | End-to-end sandbox reports pass for selected provider |
| **6 — Security, quality & operational readiness** | SAST/dependency checks, secret leakage scan, pentest/OWASP API, access control tests, performance/load, disaster recovery, backups, observability, runbooks, PCI scope review | Documented sign-off from product/security/operations |
| **7 — Controlled production release** | Owner-approved commercial terms, approved merchant API, deployment/release approval, rollback, feature flags off by default, small canary and reconciliation | Explicit owner authorization and verified funds settlement; not part of research stage |

### Engineering conventions

- Reuse Daraja's `AGENTS.md` / `docs/START-HERE.md`: **Read → Understand → Plan → Modify existing owner → Test → Clean up → Update docs → Hand off**, with one vertical outcome per PR.
- Backend uses authenticated and authorised application identities; separate tenant API credentials and signing keys, per-tenant rate limits and per-tenant data access. One application must never see another application's customers, orders, provider tokens or reports.
- Server-authoritative amount, ISO currency and immutable price/version snapshot; integer whole TZS or explicitly modelled minor units (not Float or ambiguous *100).
- Idempotency per application + operation + attempt, database uniqueness and transactional state transitions. No paid/active transitions from customer redirect or raw webhook; verify with provider and reconcile.
- Raw provider signatures must be checked against signed bytes before parsing; store bounded, redacted references/events; deny unrecognised status/amount/currency.
- Every transaction has immutable journal entries, invoice status and provider fees/settlement reconciled daily. Refunds, chargebacks, partial payments, disputes, stale pending and timeouts require manual paths.
- ISO payment status contract, versioned `/v1` paths, OpenAPI, golden request/response test vectors and backward-compatible error schema. Client SDKs only after stable contract.
- No card PAN/CVV storage. Apply relevant PCI DSS scope and privacy/retention, and get counsel to review whether any switching/routing function creates a Bank of Tanzania licensing obligation.

## Provider RFI — obtain written replies before selecting the direct path

Ask EACH direct operator:
1. Does a **Tanzania-registered merchant** have an API for **C2B payment initiation**, **transaction status lookup**, **refund/reversal** and **webhook confirmations**? Can it collect from **other networks** programmatically, or only their own wallet?
2. What are the **official documented endpoints, API versions, authentication keys, signing rules, sandbox hostname, test accounts**, callback retry policy, IP/network restrictions and SLA?
3. What are onboarding prerequisites (KYC, TIN, incorporation, bank account, dedicated till/paybill/shortcode), standard and negotiated merchant charges, taxes, and settlement windows?
4. Does it support recurring collections? Is a **customer mandate / direct debit** required? How are cancellations and failed renewals handled? Are subscription APIs permitted for our merchant category?
5. How do refunds, partial reversals, duplicate notifications, status inconsistencies, outages and dispute escalation work?
6. Can one business use these merchant integrations across multiple first-party platforms? What separate merchant agreements/settlement accounts are needed?

Do not send credentials, API secrets, sensitive merchant IDs or copies of identity documents in a public GitHub issue or PR.

## Initial estimates (planning assumptions, NOT delivery commitments)

Assuming **2 experienced engineers**, one part-time QA/security reviewer, responsive merchant onboarding and an isolated test environment:

- Provider discovery + product/security/legal design: **2–4 weeks**.
- Shared internal API foundation, fake gateway, tenancy, invoices, reconciled ledger and contract tests: **4–7 weeks**.
- One actual direct C2B provider sandbox integration and failure/reconciliation tests: **3–5 weeks**.
- App integration, performance/security QA, release readiness: **2–4 weeks**.

These stages can overlap. **A scoped internal sandbox MVP is approximately 10–16 weeks**, conditional on provider approval. With one engineer, competing project work, changing specs, or uncooperative onboarding, plan for longer. Adding each new direct operator may involve **2–6+ weeks** of integration/testing plus unpredictable merchant approval; this is not a promise. A regulated public third-party gateway is a **different, considerably larger programme** and requires licensing review before estimating.

**Milestone to fund first:** complete Gate 0 and Gate 1, get written API/fee answers for M-Pesa, Airtel, Mixx, HaloPesa, T-Pesa, AzamPesa, Selcom and AzamPay, and compare **total 12-month cost** at realistic transaction volume. Do not commit to direct-only architecture before vendor replies.

## Official references

- https://tcra.go.tz/tovuti/2026/mamlaka-website/documents/quarterly-statistics/Communications_Sector_performance_report_September_17112026_c2a82b1dd3.pdf
- https://business.m-pesa.com/developers/
- https://business.m-pesa.com/vodacom-tanzania/business-onboarding-tanzania/
- https://developers.airtel.co.tz/home
- https://yas.co.tz/business-faqs/
- https://yas.co.tz/consumer-faqs/
- https://halopesa.co.tz/
- https://ttcl.co.tz/t-pesa-lipa
- https://azampesa.co.tz/en/faq-english
- https://developers.selcommobile.com/
- https://azampay.com/products/payment-gateway
- https://www.bot.go.tz/PaymentSystem/regulations?lang=en
- https://oagmis.oag.go.tz/portal/acts/revised/537/download
