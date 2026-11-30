# Daraja Payments — System Architecture and Security Design

**Document ID:** DP-ARCH-001 | **Revision:** 0.1 | **Status:** Proposed ADR/architecture for review | **Date:** 1 December 2026  
**Scope:** First-party internal payment orchestration. No payment custody, unrelated merchant onboarding or public gateway.

## 1. Architecture decision record (proposed)

**ADR-DP-001 — Start with a modular payment domain and stable internal API contract, not immediate standalone infrastructure.**

**Context:** Daraja currently runs Next.js on cPanel, Neon PostgreSQL, GitHub review and Vercel previews. Draft PR #74 proposes billing/entitlements and migration; PR #226 proposes AzamPay featured payments and a different payment ledger; PR #254 introduces a pure Selcom status evaluator. Parallel rollout would create competing state owners.

**Decision proposal:** The initial implementation must designate **one canonical invoice, payment-attempt, provider-event, financial-ledger and entitlement owner** with a versioned first-party API contract. Build and test this boundary inside a safe, isolated application environment first. Extract it to a separately deployed `payments.daraja.co.tz` service **only after** a second application requires operational isolation and the team has approved hosting, networking, secrets, backups, SLA and budget. Naming the future service does **not** register a domain or authorise deployment.

**Alternatives considered:** (a) put independent gateway code in every platform — rejected for duplicate security/reconciliation; (b) standalone service immediately — deferred because deployment/security/operations costs precede verified requirements; (c) use aggregator only — possible but still needs a shared billing owner.

## 2. Trust architecture

```mermaid
flowchart TD
  A[Daraja Ajira server] -->|Signed first-party call| API[Daraja Payments internal API]
  B[Other owned platform server] -->|Signed first-party call| API
  API --> AUTH[Application identity + resource ownership]
  AUTH --> BILL[Canonical invoice + payment attempt + price version]
  BILL --> STORE[(Isolated payment database)]
  BILL --> ADAPT[Provider adapter boundary]
  ADAPT --> MOCK[Fake provider - initial tests]
  ADAPT --> LOCAL[Approved Tanzania provider - later sandbox]
  ADAPT --> INTL[PayPal - later eligible sandbox]
  LOCAL -->|Authenticated callback / status| INBOX[Verified event inbox + reconciliation]
  INTL -->|Authenticated callback / status| INBOX
  INBOX --> STORE
  STORE --> OUTBOX[Signed first-party events / outbox]
  OUTBOX --> A
  OUTBOX --> B
```

**Trust domains:** Browser → first-party app server → internal payment service → licensed provider. A browser's redirect/receipt is **never** payment proof. An API-level provider success is **not** synonymous with an order paid. Provider callbacks are untrusted until signature, environment, merchant, amount, currency, reference and authoritative provider status match persisted intent.

## 3. API contract proposal (not deployed)

All routes versioned under `/v1`, use JSON and server-to-server identity. Initial APIs:
- `POST /v1/payment-intents`: create immutable invoice/attempt using approved price version or current authorised one-time offer; require `Idempotency-Key`.
- `GET /v1/payment-intents/{id}`: app-scoped status, attempts and confirmed settled amount.
- `GET /v1/invoices/{id}`: app-scoped invoice and public-safe reconciliation status.
- `POST /v1/payment-intents/{id}/attempts`: explicit approved retry after existing attempt state review; never concurrently charge through alternate providers.
- `POST /v1/provider-events/{provider}`: provider-specific signed callback, **not** a general publicly writable settlement API.
- `POST /v1/refunds`: future protected finance action, not MVP.
- `POST /v1/subscriptions`: future approved recurring product, not MVP.
- `GET /v1/health`: no secret or financial information.

**Example request — illustrative only**:
```json
{
  "applicationOrderId": "AJIRA-EXAMPLE-001",
  "productCode": "featured_vacancy",
  "priceVersion": "approved-current",
  "currency": "TZS",
  "returnUrlId": "ajira-featured-status"
}
```
The server looks up the **approved price/term**; amount is deliberately absent from user input. The actual price version ID and URL mapping are not yet implemented.

**Example response**:
```json
{
  "id": "pi_example",
  "status": "PENDING",
  "currency": "TZS",
  "amountMinor": "30000",
  "environment": "SANDBOX",
  "provider": "internal-test"
}
```
For TZS, this contract explicitly specifies `amountMinor` as an integer number of **whole shillings** (TZS ISO 4217 decimal exponent 0); other currencies use their ISO 4217 minor-unit exponent, validated per provider. Do not infer `amountMinor/100` universally. Numeric values transmitted as strings prevent JavaScript precision overflow.

**Error contract:** authenticated 401/403, 404 for non-owned resources, 409 idempotency conflict / invalid state, 422 invalid amounts/terms, 429 rate limited, 503 provider unavailable/unknown; fixed stable machine-readable codes, no raw internal logs or secrets.

## 4. Conceptual logical data model (NOT a Prisma migration)

| Entity | Key immutable fields / invariants |
| --- | --- |
| Application | id, owning legal entity, active state, environment; no cross-app references permitted |
| ApplicationCredential | appId, key ID, hash/public key, scopes, created/revoked/rotatedAt; never plaintext |
| CustomerReference | appId, pseudonymous external customer ID; no unnecessary CV or employment PII |
| ProductPriceVersion | product, currency, amount, tax policy, effectiveFrom/To, approvedBy; immutable after purchase |
| Invoice | appId, applicationOrderId, price snapshot, amount/currency, status, due date; unique per owned order revision |
| PaymentIntent | appId, invoiceId, immutable requested amount/currency, state and creation timestamp |
| PaymentAttempt | intentId, one provider, environment, idempotency fingerprint, merchant ID, reference, status and timestamps |
| ProviderEvent | provider, event ID, attempt, signature verification metadata, payload hash, receivedAt; unique event identity |
| PaymentTransaction | verified transaction ID, provider, amount/currency, settlement status; one external receipt cannot pay two intents |
| LedgerJournal / Entry | double-entry append-only postings, amount and account by currency, reversal via counter-entry, never UPDATE past entries |
| ReconciliationRun / Item | provider settlement batch, amount/fees/net, matched reference, variance, operator resolution |
| WebhookOutbox | appId, event ID, signed delivery, retry count, acknowledgment; unique operation key |
| Subscription | future: plan, current period, provider mandate, cancellation and paid-through timestamps; only after terms approved |
| AuditRecord | actor/app, privileged action, reference and redacted context, retention category |

Currency amounts must be integer-safe or an explicitly configured decimal-safe type. Provider conversions happen at the adapter edge, never by Float in core accounting. Production schema needs a reviewed **additive** migration and a fresh restore point under D-009.

## 5. Financial state boundaries

**Payment attempt:** `CREATED -> AWAITING_CUSTOMER -> PENDING | UNKNOWN -> CONFIRMED | FAILED | CANCELLED`. A provider-certified reversal can produce `REVERSED` and must post compensating journal entries, not erase paid evidence.

**Invoice:** `DRAFT -> OPEN -> PAID | VOID | UNCOLLECTIBLE`; `PAID` only after verified single/allowed-partial collection and atomic ledger posting. **Provider status and invoice status are separate**.

**Fulfilment:** `READY_FOR_REVIEW -> APPROVED -> FULFILLED` belongs to the originating platform. A paid invoice does not bypass Ajira employer verification, moderation, or manual WhatsApp posting/feature dates.

**Subscription:** deferred until price, frequency, trial, cancellation, grace, renewals and provider recurring mandate have written sign-off. Do not grant paid access on a plan-create API response.

## 6. Security and threat model

| Threat | Control | Required negative test |
| --- | --- | --- |
| App A reads App B | Authenticated app identity, appId enforced in queries and database uniqueness, separate key scopes | Cross-app GET/POST returns 404/403 |
| Duplicate checkout / callback | Unique scoped idempotency key + payload fingerprint; atomic DB transaction; provider event unique constraints | Parallel 20 concurrent repeats create one attempt/settlement |
| Forged provider webhook | Verify *raw payload bytes* with provider official auth/signature, timestamp/replay window, merchant/env match; verified status lookup where available | Wrong secret, replay, bad timestamp, mismatched reference denied |
| Payment reference substitution | Immutable invoice snapshot; provider ref/merchant/amount/currency/transaction ID binding | Wrong amount or currency never paid |
| Redirect/Open-URL abuse | Client return URLs pre-registered, no client-supplied arbitrary callback destinations, network egress allowlist | Malicious URL and localhost targets rejected |
| Credential compromise | Separate sandbox/production keys; secret manager, key rotation, audit and revoke; no browser embedding | Revoked token fails; logs contain no keys |
| Insider refunds | Role scopes, approval workflow, durable audit and segregation of duties | Unauthorized finance actor denied |
| Service/provider outage | Durable inbox/outbox, retries with bounds, reconciliation, explicit `UNKNOWN` state | Timeout never becomes success |
| Privacy breach / erasure | Minimized payer PII and signed export/deletion; opaque retained accounting references | Deleted account has no active joins to private data |

Do not assume PayPal browser SDK or mobile-money UI verifies payment. Keep card data with payment providers; assess relevant PCI scope and Tanzania data obligations with qualified reviewers.

## 7. Deployment, observability and recovery

- Sandbox-first in isolated test PostgreSQL, **not** shared production Neon; no provider transactions to real customers.
- Respect Daraja's cPanel + Neon + GitHub + Vercel approved topology until explicit separate decision. No automatic production deploy and no cron changes.
- Use private no-store financial APIs; structured events and metrics without secrets/PII; correlation IDs from app to adapter to reconciliation.
- Publish playbooks for provider outage, unmatched settlement, suspected fraud, reversal, leaked key, restore/replay, customer dispute and rollback.
- Before standalone extraction: confirm hosting topology, network/security, DNS, environment ownership, recovery-time objective, budget and first-party access control. Standalone operation is **not** automatically lower risk.

## 8. Architectural decisions awaiting approval

1. Deployable module first vs standalone from outset (recommend module boundary first).
2. Single payments database vs isolated schema and physical database per environment; financial audit retention and legal entity mapping.
3. Provider shortlist and merchant agreement; one-time checkout flow and supported mobile networks.
4. First-party API authentication scheme and key rotation ownership.
5. Ledger account taxonomy, payout/reconciliation frequency, dispute and refunds policy.
6. Real SLO/throughput requirements; explicitly uncommitted at this stage.

**Architecture exit gate:** reviewed threat model, API/data/ledger spec, legal-funds-flow, provider contract and recovery plan; no unreviewed migration and no active payment endpoints.
