# Daraja billing: PayPal, Selcom, AzamPay and Vodacom M-Pesa sandbox/package specification

Status: **proposed, documentation only — 30 November 2026**  
Workstream: E — Payments and billing  
Owner: Daraja billing domain. No live checkout, provider registration, schema migration, or entitlement activation is authorised by this document.

## 1. Decision and current evidence

- The operator reports a Tanzania-registered PayPal business account that can receive money. Screenshots show the business dashboard, the Subscriptions menu and a `Create Plan` control, with no existing plans visible. **The UI proves the plan-creation interface is exposed, not that the Subscriptions REST API, production recurring collection or settlement is enabled.** Do not infer recurring-billing API eligibility, currency availability, business verification or settlement terms from the ability to receive a normal payment.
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
3. **Provider adapter** — provider-specific create/get/cancel/suspend subscription and checkout operations; server-only credentials; sandbox base URL; strict allowlisted host; timeouts and bounded errors. PayPal, Selcom, AzamPay and Vodacom M-Pesa are adapters to the **same billing owner**, not overlapping billing systems.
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

## 5. Selcom Tanzania — future provider readiness (not connected)

**Approved scope from owner:** prepare for future Selcom integration alongside PayPal and AzamPay; no Selcom merchant account, credentials, live transaction or production switch is authorised in this batch.

### Verified documentation (30 November 2026)

- The Tanzania **Selcom Developers** documentation at https://developers.selcommobile.com/ describes a Checkout API supporting card and mobile-money payments. Its **Create Order Minimal** endpoint is `POST /v1/checkout/create-order-minimal` and explicitly accepts `currency: TZS` or `USD`; it states that minimal orders are **not for card payments**. Standard `POST /v1/checkout/create-order` is the hosted full-checkout option for card/mobile payment methods. Treat the choice as a provider capability, not a universal checkout flag.
- `GET /v1/checkout/order-status?order_id=...` returns the provider payment status, amount and transaction reference. Distinguish an HTTP/API request with `result: SUCCESS` (successful status lookup) from the **actual order's `payment_status: COMPLETED`**. Failure, pending, in progress, cancellation and unknown cases must never grant an entitlement.
- Selcom describes headers `Authorization: SELCOM ...`, `Timestamp`, `Digest-Method`, `Digest`, and `Signed-Fields`. Requests use signed fields and HMAC or RSA as documented. Payment callbacks include a signed payload with order and transaction identifiers. **Verify callbacks using the confirmed merchant contract, then reconcile with the order-status endpoint**; do not trust a redirect or an unauthenticated callback.
- The Selcom Checkout docs describe stored-card/on-demand recurring card payments, but that **does not establish automatic recurring mobile-money collection**, merchant entitlement, customer consent or available sandbox simulation. Recurring/card-token use requires separate Selcom commercial and compliance approval. No charging a stored instrument by cron by default.
- Be careful not to confuse `https://developers.selcommobile.com/` (Tanzania Checkout reference) with other similarly named Selcom products or regional providers whose APIs, environments and webhook signatures differ.
- Public documentation reviewed does **not establish a reliable Tanzania Checkout sandbox base URL or test-account entitlement**. The separate `developer.selcom.business` portal documents a different Business API for transfers; its `sandbox.selcom.business` hostname must **not** be assumed to be the Checkout sandbox. Request exact Checkout credentials, sandbox URL, endpoint set, callback signing format and test cards/mobile-money fixtures from Selcom before any outbound API call.

### Proposed provider capability matrix

| Capability | PayPal | Selcom Checkout (Tanzania) | AzamPay (existing draft #226) |
| --- | --- | --- | --- |
| Preferred role | International recurring subscriptions if merchant API eligible | TZS hosted checkout, mobile money and cards after onboarding | TZS featured vacancy payment as developed in #226 |
| TZS checkout | Not listed in PayPal REST currencies | Documented for Checkout | Confirm per existing AzamPay contract |
| Recurring billing | Subscription API, eligibility gate | Stored-card/on-demand described; automatic recurring contract and consent **unverified** | Not assumed |
| Provider references | Product/plan/subscription/payment IDs | Order ID + provider transaction/reference | Booking/attempt + verified provider transaction reference |
| Settlement verification | PayPal event verification plus resource lookup | Signed callback + order-status query | RSA-signed callback + contract-specific checks |
| Sandbox readiness | No tested merchant API access | No confirmed Checkout sandbox account/base URL | See #226 staging gates |
| Live charges | **OFF** | **OFF** | **OFF** |

### Selcom adapter contract for the canonical billing owner

- Use a single internal `billingIntent` with `provider="selcom"`, `environment="sandbox"`, `orderId`, immutable approved amount/currency (TZS), owner identity, idempotency key, expected merchant and expiry. Preserve exact provider responses only in a bounded, secrets-redacted private event store.
- `createCheckout(intent)` chooses full hosted checkout or mobile-money-only minimal order **only according to the authenticated customer flow and approved Selcom configuration**. Build the signed request server-side; never send the API secret or HMAC material to a browser, and never accept client-posted price, employer ID or callback host.
- `getPaymentStatus(intent)` verifies the returned `order_id`, amount, currency, merchant and `payment_status`, with provider API-level `result` treated separately. Require confirmed `COMPLETED` and matching provider transaction reference before marking an invoice paid.
- `handleWebhook(event)` first authenticates the raw request with the merchant-confirmed signing specification and replay window, then deduplicates the event/transaction reference and performs authoritative status reconciliation. A timeout, failed status lookup or contradictory event stays `UNKNOWN/PENDING` for retry or manual review; fail closed.
- A one-time Selcom payment **must not** turn into a renewable subscription simply because an account was charged. Implement recurring only after approved consent, stored-card token scope, merchant eligibility, renewal notice, cancellation and refund paths are documented and tested.
- Isolate provider IDs and credentials per merchant and environment, keep callbacks on explicitly allowlisted HTTPS origins, enforce bounded retries, and provide a dedicated disable switch. No public checkout links in this preparation batch.

### Selcom onboarding and acceptance checklist

1. Obtain Selcom Tanzania merchant Checkout agreement, merchant/vendor ID, capabilities (cards and specific wallets), fee/settlement schedule, applicable taxes and supported currencies.
2. Confirm whether Selcom offers **an isolated Checkout sandbox**, test credentials, simulator, allowed endpoints and webhook test deliveries. Until confirmed, keep integration in mocked-contract testing only.
3. Obtain official signing samples and verify valid/invalid signature fixtures, timestamp/replay checks and order-status field semantics against merchant-enabled docs.
4. Test synthetic TZS 30,000 one-time order and failures without moving actual money; test duplicate callbacks, delayed webhooks, order-status mismatch, refunds, offline provider and unknown state.
5. If recurring billing is negotiated, separately verify tokenized-card authority, customer opt-in, cancellation and renewal state. Do not assume auto-debit mobile money.
6. Review interaction with draft #226: determine which local gateway becomes primary for one-time featured bookings; **do not connect two providers to the same booking attempt** or duplicate settlement in two ledgers.
7. Only after owner approval and isolated sandbox evidence may the canonical billing PR add a Selcom adapter, secured webhook endpoint and audited entitlement projection. No production migration or real charge in the current draft.

## 6. Vodacom M-Pesa Tanzania — direct C2B provider readiness (not connected)

Owner-supplied developer reference: https://openapiportal.m-pesa.com/getting-started/dev#SupportandDocumentation

**Documentation access limitation (30 November 2026):** this exact portal URL renders a JavaScript-required shell to unauthenticated web retrieval. The following verified points come from the official M-Pesa Business information site, not from authenticated portal API schema screens:
- https://business.m-pesa.com/developers/ describes C2B payments, reversals, transaction-status queries, application management, registered API keys/public keys, organisation linking, testing in an isolated sandbox, and formal validation before production.
- https://business.m-pesa.com/vodacom-tanzania/business-onboarding-tanzania/ outlines Tanzania business KYC and contract, organisation registration, a unique shortcode (6 or 7 digits), then developer registration, product selection, M-Pesa team approval, sandbox and organisation end-to-end testing before go-live.

### Scope and strategic position

- This is **Vodacom M-Pesa OpenAPI for Tanzania**, distinct from Safaricom's Kenya-specific Daraja API and distinct from a Selcom or AzamPay payment routed over M-Pesa rails. Do not reuse credentials, request signatures, endpoints or country codes across them.
- Direct M-Pesa is a **future TZS mobile-money collections adapter**. Existing manual M-Pesa payment on `/advertise` remains canonical until a provider checkout is explicitly approved.
- Selcom and AzamPay may already accept payments from M-Pesa wallets through their own aggregator contracts. Do not create simultaneous direct-M-Pesa and aggregator attempts for the **same** invoice, booking or idempotency key. Select one provider per attempt; record the underlying wallet/network separately from the contracted provider.
- Do not add recurring M-Pesa debits or direct-debit enrolment simply because C2B is available. Automatic renewal requires separate approved Direct Debit product entitlement, explicit payer mandate/consent, cancellation/revocation flow, supported merchant account and isolated testing. If unavailable, use explicit customer-initiated renewal instead.

### Future direct adapter contract

- `createCollection(intent)`: only after authenticated user/employer ownership, approved and fixed TZS amount, one provider per attempt, valid merchant shortcode, allowed wallet identifier, rate limiting and a saved pending intent. Credentials remain server-side. No caller-supplied monetary amount or privileged reference.
- `queryCollectionStatus(intent)`: authenticated API status query matching the saved merchant, environment, internal and provider references and amount/currency. Never conflate request acknowledgement with settled payment, and never grant access solely from a mobile prompt or front-end redirect.
- `handleCollectionNotification(event)`: use the verified merchant-specific authentication/callback contract provided after onboarding. Deduplicate events, ensure retry/replay safety, reconcile authoritative status, then hand off to the single billing settlement owner. Unknown, timed-out, unmatched or contradictory responses require retry/manual review.
- `reverseOrRefund(payment)`: only authorised by reviewed rules, with provider reversal and customer-balance evidence, audit and entitlement consequences. Payment callbacks may arrive out of order. Never overwrite a verified reversal with a delayed success event.
- User experience: display clear TZS amount and business/merchant name, mobile approval expectations, possible timeout, status pending, cancellation and accessible retry. Keep payment-flow messages in EN/SW with no promise of guaranteed success.

### Direct M-Pesa readiness gates

1. Obtain a genuine **Tanzania** M-Pesa merchant organisation / shortcode and verify the required registration, business KYC, contracts and authorised merchant users.
2. Create a developer organisation/application with C2B products authorised by M-Pesa. Obtain **sandbox-only** API key, public key, service-provider code, correct Tanzanian market identifiers, approved API endpoints and test mobile numbers from the portal. Do not copy credentials, assumed demo shortcodes, unverified endpoint paths or keys from third-party tutorials.
3. Confirm the exact authentication/session-key protocol, asynchronous response/callback shape, transaction status mapping, signing/transport protection, transaction lookup and reversal contract using authenticated portal documentation and official test vectors.
4. Confirm customer charges, merchant fees, transaction limits, currency, reconciliation timing, withholding/taxes, settlement and refund/dispute responsibilities.
5. Use an isolated test database and simulate valid/invalid payments, duplicate callbacks, unavailable network, delayed approval, wrong phone/account/amount, status mismatch, reversals and consent failures. No real users or live collections.
6. Reconcile this adapter with billing foundation PR #74, AzamPay draft PR #226, Selcom offline draft PR #254, and the package specification in this PR **before** creating any additional checkout route or migration.
7. Real payments stay **off**. Production go-live requires M-Pesa's review/approval, an owner-approved price/plan, legal/operational sign-off, a fresh Neon restore point for any migration and explicit Daraja deployment authorisation.

## 7. Safety gates

- **Off by default.** All checkout controls, routes and provider callbacks must be unavailable to users unless sandbox flags, test merchant credentials and a test-only data store are configured. Production must fail closed even if flags are accidentally set.
- No payments on a real account, no user emails, no actual subscriptions, no live webhooks and no production Neon migration in this preparation batch.
- Server-side identity, employer ownership, capability checks, CSRF protections, scoped rate limits, idempotent transaction boundaries, private/no-store billing responses and audit records are mandatory.
- No raw card/CVV storage, no subscription activation from redirects, no direct writes to the legacy Float `Payment.amount`, and no false escrow or payment-guarantee claims.
- Never switch on `candidate.paidExtras` or change the existing featured job booking until its replacement has been approved and reconciled.

## 8. Existing workstream integration and order

**Avoid simultaneous schema or billing-owner edits.**

- **PR #74** (draft, older) proposes guarded sandbox billing/entitlements, invoice ledger and billing API. Rebase/review against current master before use; its migrations and model changes **must not be applied to production** without a fresh restore point and explicit approval.
- **PR #226** (draft) proposes AzamPay mobile-money Featured booking with a separate ledger and callback verification. It owns the provider-specific featured-payment vertical, not the general entitlement catalogue. Review the overlap with #74 before merging either.
- Treat current master `Subscription` / `Payment` as legacy placeholders. A new billing schema must be an additive, reviewed, coherent change; plan how to migrate/deidentify historical records and update existing account export/deletion in that same workstream.
- This document is the **shared contract** to reconcile #74 and #226 and stage a Selcom adapter, not a third competing billing implementation. Start coding only after selecting the canonical owner and reconciling those PRs. Keep prices/entitlements stable through the migration.

## 9. Explicit approval gates

1. **Merchant capability:** account-level PayPal Subscriptions REST permission and supported settlement/billing currencies confirmed (receiving generic payments or seeing Create Plan is not enough); separately, Selcom Checkout merchant access, true sandbox URL, settlement and signing contract, and direct Tanzania M-Pesa organisation/C2B API entitlement confirmed.
2. **Commercial:** Basic/Pro feature matrix, per-term prices, taxes, renewal dates, cancellation/refund policy, invoices/receipts, paid-period access and trial policy approved.
3. **Security:** test merchant/credentials, isolated sandbox DB, verify signatures, ownership/idempotency tests and account erasure reviewed.
4. **Schema:** migration plan/restore point and coordinated PR owner approved before touching production.
5. **Launch:** independent sandbox sign-off, accessibility/Swahili review, production configuration, payment legal/compliance review and explicit owner authorization before charging users.

## Provider source review — Selcom introduction and PayPal GitHub (30 November 2026)

The operator supplied these official reference roots:
- Selcom Developers: https://developers.selcommobile.com/#introduction
- PayPal GitHub organisation: https://github.com/paypal

**Selcom's canonical Checkout interface** is documented under that site's `Checkout API` navigation, not the generic C2B / Utility Payments / POS or International Money Transfer sections. The relevant Checkout contract is:
- `POST /v1/checkout/create-order` (hosted/full checkout) and `POST /v1/checkout/create-order-minimal` (minimal checkout, not card payments).
- `GET /v1/checkout/order-status?order_id={order_id}`, which returns top-level API `result` / `resultcode` and a `data` array whose `payment_status` determines whether the order is `PENDING`, `COMPLETED`, `CANCELLED`, `USERCANCELLED`, `REJECTED` or `INPROGRESS`. Completed records provide `transid` and gateway `reference`. The top-level `result=SUCCESS` alone only means order status was fetched.
- Checkout callback docs show `Authorization`, `Digest-Method`, `Digest`, `Timestamp` and `Signed-Fields`. **Documentation sample anomaly:** the displayed curl JSON repeats the `reference` property and misspells `resulcode` once; the table alternates `COMPLETE` and `COMPLETED`. Do not implement signature canonicalisation or payment-state normalization from these inconsistent examples. Require an official signed test vector / merchant-confirmed contract, and fail closed on unknown statuses.
- The official Node.js client is linked in Selcom's own Client Packages section and installed as `selcom-apigw-client` according to the docs. This is a *research reference only*; inspect release/update history, dependencies and crypto behaviour before selecting it. The documentation's illustrative `example.com` base URL and sample API keys are **not real sandbox credentials**.
- Selcom docs state Checkout success webhooks are for successful transactions; reconciliation via authenticated `order-status` is necessary to observe pending, rejected, cancellation and missed notification cases. Never infer that absence of callback means non-payment.

**PayPal's maintained GitHub sources** (examined through the GitHub connector) distinguish server API contracts from browser helpers:
- https://github.com/paypal/paypal-rest-api-specifications/tree/main/openapi contains `billing_subscriptions_v1.json`, `catalogs_products_v1.json`, `notifications_webhooks_v1.json`, `checkout_orders_v2.json` and related REST definitions. The subscription, catalog and notifications specs are the baseline for a server-side adapter; verify each endpoint against current PayPal Developer documentation and merchant permissions.
- https://github.com/paypal/paypal-js is the official JavaScript **browser loader / TypeScript types**, including `@paypal/paypal-js` and `@paypal/react-paypal-js`. It is **not** a substitute for server-only access token handling, signed webhook verification or verified subscription/payment reconciliation. Do not install a browser button just because the merchant dashboard shows Create Plan.
- A private PayPal merchant dashboard screenshot showed an accessible subscription plan creation screen, not a verified sandbox REST subscription lifecycle. Confirm capabilities with a *sandbox-only* merchant token and official support before enabling any plan.
- These references do not authorize live billing, a USD/TZS conversion, new employer prices, a DB migration, or payment-provider secrets.

## References (verified 30 November 2026)

- PayPal Subscriptions overview: https://developer.paypal.com/platforms/subscriptions/
- PayPal Subscriptions integration restrictions: https://developer.paypal.com/platforms/subscriptions/integrate/
- PayPal currency list: https://developer.paypal.com/api/codes/currency
- PayPal subscription webhook events: https://developer.paypal.com/docs/subscriptions/reference/webhooks/
- PayPal webhook verification: https://developer.paypal.com/api/rest/webhooks/rest/
- Selcom Tanzania Checkout API, signed requests, status and webhooks: https://developers.selcommobile.com/
- Vodacom M-Pesa developer portal supplied by owner (authenticated API screens not verified): https://openapiportal.m-pesa.com/getting-started/dev#SupportandDocumentation
- Official M-Pesa business developer and sandbox overview: https://business.m-pesa.com/developers/
- Official M-Pesa Tanzania business onboarding: https://business.m-pesa.com/vodacom-tanzania/business-onboarding-tanzania/
- PayPal maintained REST OpenAPI specifications: https://github.com/paypal/paypal-rest-api-specifications/tree/main/openapi
- PayPal official JavaScript SDK loader (browser-only): https://github.com/paypal/paypal-js
- Distinct Selcom Business API reference (not a Checkout sandbox): https://developer.selcom.business/
- Daraja repository: `PRODUCT.md`, `ROADMAP.md`, `ARCHITECTURE.md`, `SECURITY.md`, `DECISIONS.md` (D-036/D-043), `prisma/schema.prisma`, `lib/features.js`, `app/advertise/page.js`, `WORKSTREAMS.md`.
