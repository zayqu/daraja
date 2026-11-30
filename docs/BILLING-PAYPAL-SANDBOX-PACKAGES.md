# Daraja billing: PayPal sandbox and package specification

Status: **proposed, documentation only — 30 November 2026**  
Workstream: E — Payments and billing  
Owner: Daraja billing domain. No live checkout, provider registration, schema migration, or entitlement activation is authorised by this document.

## 1. Decision and current evidence

- The operator reports a Tanzania-registered PayPal business account that can receive money. **Receiving payments is user-reported, not independently verified for the Subscriptions REST API.** Do not infer recurring-billing API eligibility, currency availability, business verification or settlement terms from the ability to receive a normal payment.
- PayPal supports subscription products, plans and lifecycle webhooks, but the October 2026 integration guidance says the described integration is available to select partners and may require onboarding / a BN code. Confirm this merchant's eligibility in **Sandbox**, with PayPal, before any plan or button is enabled.
- **TZS is not listed** in PayPal's published REST supported-currency list (as checked 30 November 2026). Do not send `TZS` to PayPal as if supported and do not silently relabel TZS figures as USD. USD may be evaluated only as a **separately quoted, owner-approved price** with explicit conversion/disclosure, currency, taxes and refund handling.
- The current repo's legacy `Subscription` and `Payment` Prisma models are not reliable for recurring collection: `Payment.amount` is `Float`; subscription lacks provider identifiers, renewal and failure states. Do not extend Float accounting. This spec introduces **no schema change**.
- Production is cPanel/Neon; GitHub review and Vercel previews are not production activation. Latest `PROGRESS.md` reports Neon compute constraints, so **no production migrations or database test writes**.
- Existing domain decisions take priority: D-036 featured vacancy is **TZS 30,000** for **14 days** (configurable under `promo.price` and `promo.days`) and is manually confirmed with M-Pesa/WhatsApp; D-043 candidate extras are **off** until a verified payment flow exists.

## 2. Package catalogue (no new public pricing decisions)

| Code (proposed internal identity) | Customer | Benefit | Charge model | Amount / activation |
| --- | --- | --- | --- | --- |
| `candidate_free` | Candidate | Public jobs, ordinary alerts and currently available free career tools | Free | TZS 0; never require billing to browse/apply |
| `featured_vacancy` | Verified / moderated employer booking | One WhatsApp Channel job post plus featured vacancy placement | **One-time** | Current admin setting default **TZS 30,000 / 14 days**; fulfil only after verified payment **and** approved vacancy; preserve manual workflow until replacement is approved |
| `employer_basic` | Verified employer | Employer dashboard and baseline permitted hiring features | Recurring, candidate | **Price, billing cycle, vacancy limits and entitlements not approved**. Do not publish price or start checkout |
| `employer_pro` | Verified employer | Higher-tier verified-employer hiring capability | Recurring, candidate | **Price, billing cycle, limits and premium capabilities not approved**. Do not publish price or start checkout |
| `candidate_tailoring` | Candidate | Optional tailored CV copy | One-time, future | Existing admin default TZS 15,000; `candidate.paidExtras` remains false |
| `candidate_cover_letter` | Candidate | Optional cover letter | One-time, future | Existing admin default TZS 5,000; `candidate.paidExtras` remains false |
| `freelancer` | Freelancer | Future service/project capabilities | Future | No price or subscription offer approved |

The codes are **specification labels, not a second runtime catalogue**. When implementing, the existing billing / entitlement owner must own a single versioned catalogue, with effective dates and immutable purchased terms. Avoid parallel hardcoded price tables in pages or provider adapters.

### Feature and plan limits before monetisation

- Preserve currently free capabilities and employer permissions. A paid entitlement must not bypass employer verification, job moderation, candidate privacy or anti-scam checks.
- Trial eligibility, employer Basic/Pro features, usage quotas, billing cadence, renewal price and grace period require separate owner approval. Do not invent or backfill those numbers.
- Distinguish a featured booking (one-time inventory/fulfilment) from a recurring employer seat or account plan. The two may share payment reporting but **must not share an ambiguous subscription state**.
- `/advertise` remains the existing user-facing owner of the featured package and existing `promo.*` settings until an approved replacement flow is proven.

## 3. One billing domain, provider-specific adapters

Target separation:

1. **Product catalogue / price versions** — package identity, term, exact currency, integer-minor-unit or decimal-safe amount, tax basis, published status, effective dates, feature limits.
2. **Billing intent / invoice** — authenticated buyer / employer ownership, agreed snapshot of package+price, environment, amount+currency, idempotency key, provider, provider references and expiry; no browser-trusted price or user ID.
3. **Provider adapter** — provider-specific create/get/cancel/suspend subscription and checkout operations; server-only credentials; sandbox base URL; strict allowlisted host; timeouts and bounded errors. PayPal and AzamPay are adapters to the **same billing owner**, not overlapping billing systems.
4. **Verified webhook inbox / reconciliation** — authenticated webhook signature (PayPal verify-webhook-signature), event ID deduplication, provider resource lookup, immutable event evidence, idempotent transition and reconciliation jobs. Use exact expected merchant, provider account, currency, amount, plan, buyer and environment.
5. **Entitlement projection** — authoritative access derived from paid invoice / trial policy / effective term and current verification status, not from a client return URL or a raw `ACTIVE` string. Recompute/revoke on refund, reversal, chargeback, cancellation or expiration as policy requires.
6. **Audit and account erasure** — record privileged adjustments; include new ownership in existing export/deletion owners; retain lawful payment evidence only under privacy-minimised, opaque deletion references.

No PayPal product/plan IDs should be baked into packages. Maintain a **sandbox price-version-to-provider-plan mapping** when supported. Do not create sandbox resources on the merchant account until test merchant/API permissions are explicitly confirmed.

### State machines proposed for implementation

- One-time: `DRAFT -> AWAITING_PAYMENT -> PAYMENT_UNKNOWN | PAID | FAILED`; separate fulfilment `WAITING_REVIEW -> APPROVED -> FULFILLED` (or `REJECTED/REFUNDED`). Payment success never auto-publishes an unverified vacancy.
- Recurring: `DRAFT -> APPROVAL_PENDING -> PENDING_FIRST_PAYMENT -> ACTIVE -> PAST_DUE | SUSPENDED | CANCELLED | EXPIRED`. Trial requires separately approved policy; a PayPal subscription `ACTIVATED` event alone is not sufficient to assert that money was collected.
- Distinguish provider-side cancellation from entitlement end-of-paid-period. Failed renewals require a documented retry/grace policy before feature removal.
- Duplicate, delayed, out-of-order and contradictory webhooks must converge on the same final record through transactional idempotency. Refund/reversal evidence must not be overwritten by a late success event.

## 4. PayPal Sandbox adapter contract

**Prerequisites (must be confirmed, not presumed):**

- PayPal app/environment: distinct *Sandbox* client ID and secret, never committed and never exposed in `NEXT_PUBLIC_*`.
- Confirm Tanzania business is actually eligible for REST subscription onboarding and that the Sandbox merchant can create a catalog product, billing plan, and approved subscription. For October 2026 integration docs, select-partner / onboarding / BN restrictions may apply.
- Confirm settlement currency and available receipt/withdrawal method. PayPal REST TZS is **not currently documented as supported**. If USD is permitted, obtain owner-approved USD amount and full disclosure before even enabling a sandbox price. Never silently convert TZS prices into USD.
- Register Sandbox webhook ID and verify each delivery using the official verification API and a server-held webhook ID. Verify subscription/invoice state via PayPal API when making consequential entitlement decisions.
- Use only PayPal sandbox endpoints `https://api-m.sandbox.paypal.com` with least-privilege scopes, bounded retries, sanitized errors and explicit request idempotency where supported.

**Safe test sequence (when provider approval and test account are available):**

1. Query provider capabilities in Sandbox with a test-only merchant; no money flow and no credentials in tickets/logs.
2. Create one test catalog product and a clearly named sandbox plan using a **synthetic, owner-approved supported-currency amount**. Do not reuse live price IDs.
3. Create a sandbox buyer subscription; check approval URL origin and saved intent ownership; do not rely on client callback to grant anything.
4. Exercise `APPROVAL_PENDING`, `ACTIVATED` without captured payment, first verified payment, renewal, payment failure, cancellation, expiry, refund/reversal and webhook reordering. Test concurrency (same event at least 10 times).
5. Reconcile each provider resource with internal invoice/entitlement state and verify every record belongs to the expected sandbox tenant/user and plan version.
6. Verify account cancellation, data export/deletion, retry exhaustion, admin adjustment audit, alerts and a rollback that leaves paid historical evidence intact.

## 5. Safety gates

- **Off by default.** All checkout controls, routes and provider callbacks must be unavailable to users unless sandbox flags, test merchant credentials and a test-only data store are configured. Production must fail closed even if flags are accidentally set.
- No payments on a real account, no user emails, no actual subscriptions, no live webhooks and no production Neon migration in this preparation batch.
- Server-side identity, employer ownership, capability checks, CSRF protections, scoped rate limits, idempotent transaction boundaries, private/no-store billing responses and audit records are mandatory.
- No raw card/CVV storage, no subscription activation from redirects, no direct writes to the legacy Float `Payment.amount`, and no false escrow or payment-guarantee claims.
- Never switch on `candidate.paidExtras` or change the existing featured job booking until its replacement has been approved and reconciled.

## 6. Existing workstream integration and order

**Avoid simultaneous schema or billing-owner edits.**

- **PR #74** (draft, older) proposes guarded sandbox billing/entitlements, invoice ledger and billing API. Rebase/review against current master before use; its migrations and model changes **must not be applied to production** without a fresh restore point and explicit approval.
- **PR #226** (draft) proposes AzamPay mobile-money Featured booking with a separate ledger and callback verification. It owns the provider-specific featured-payment vertical, not the general entitlement catalogue. Review the overlap with #74 before merging either.
- Treat current master `Subscription` / `Payment` as legacy placeholders. A new billing schema must be an additive, reviewed, coherent change; plan how to migrate/deidentify historical records and update existing account export/deletion in that same workstream.
- This document is the **shared contract** to reconcile #74 and #226, not a third competing adapter. Start coding only after selecting the canonical owner and reconciling those PRs. Keep prices/entitlements stable through the migration.

## 7. Explicit approval gates

1. **Merchant capability:** account-level PayPal Subscriptions REST permission and supported settlement/billing currencies confirmed (receiving generic payments is not enough).
2. **Commercial:** Basic/Pro feature matrix, per-term prices, taxes, renewal dates, cancellation/refund policy, invoices/receipts, paid-period access and trial policy approved.
3. **Security:** test merchant/credentials, isolated sandbox DB, verify signatures, ownership/idempotency tests and account erasure reviewed.
4. **Schema:** migration plan/restore point and coordinated PR owner approved before touching production.
5. **Launch:** independent sandbox sign-off, accessibility/Swahili review, production configuration, payment legal/compliance review and explicit owner authorization before charging users.

## References (verified 30 November 2026)

- PayPal Subscriptions overview: https://developer.paypal.com/platforms/subscriptions/
- PayPal Subscriptions integration restrictions: https://developer.paypal.com/platforms/subscriptions/integrate/
- PayPal currency list: https://developer.paypal.com/api/codes/currency
- PayPal subscription webhook events: https://developer.paypal.com/docs/subscriptions/reference/webhooks/
- PayPal webhook verification: https://developer.paypal.com/api/rest/webhooks/rest/
- Daraja repository: `PRODUCT.md`, `ROADMAP.md`, `ARCHITECTURE.md`, `SECURITY.md`, `DECISIONS.md` (D-036/D-043), `prisma/schema.prisma`, `lib/features.js`, `app/advertise/page.js`, `WORKSTREAMS.md`.
