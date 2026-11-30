# Daraja Payments — Provider Evaluation Matrix and Due Diligence

**Document ID:** DP-VND-001 | **Revision:** 0.1 | **Status:** Evidence-based shortlist, not procurement approval | **Date:** 1 December 2026

## 1. Decision question

For an **internal first-party Tanzania-first API**, which provider best supports authenticated sandbox collection, reliable reconciliation, TZS, mobile-money reach, customer experience and manageable total cost? **Do not discard an aggregator until direct-network access and commercial terms are proved.**

This matrix distinguishes **official public documentation** from **merchant-specific evidence**. “Documented” does not mean credentials are issued or production collection is permitted.

## 2. Candidate and evidence matrix

| Provider | Publicly documented capability | Coverage / currency confidence | Merchant-specific gaps | Present disposition |
| --- | --- | --- | --- | --- |
| Vodacom M-Pesa Tanzania OpenAPI | C2B, status/reversal and sandbox onboarding advertised by official M-Pesa Business | Direct M-Pesa; TZS-targeted merchant context. Other network API support **unproven** | Merchant shortcode, C2B product approval, test keys, callback security, exact endpoint and fees | **Direct API finalist**, seek RFI |
| Airtel Money Tanzania | Airtel Tanzania developer portal / Airtel Africa collections and disbursement programme | Direct Airtel Money; cross-wallet programmatic collection **unproven** | Tanzania test credentials, exact products/webhooks, C2B terms, settlement/fees | **Direct API finalist**, seek RFI |
| Mixx by Yas | Official business FAQ advertises secure API online-payment button; Lipa Kwa Simu merchant acceptance | Cross-network merchant acceptance advertised, but **not** proof of cross-network API checkout | API schema, signed callbacks, real sandbox, network coverage, fees, recurring mandates | **Direct API finalist**, seek RFI |
| HaloPesa | Merchant payment acceptance | Direct developer API / sandbox **not independently verified** | Official contract, endpoints, onboarding, fees | Ask operator; do not implement guessed API |
| T-Pesa (TTCL) | Lipa merchant product | Direct developer API / sandbox **not independently verified** | Official contract, endpoints, onboarding, fees | Ask operator |
| AzamPesa wallet | Wallet and merchant payment products | Direct wallet developer API **not independently verified** | Verify distinct from AzamPay gateway, docs/onboarding/fees | Ask operator |
| Selcom Checkout | TZS hosted checkout, order status, mobile money/card per official Selcom Developers | Multi-method aggregator; Checkout sandbox merchant URL **not verified** | Merchant contract, precise methods, fees, callback signing test vectors | **Aggregator finalist**; retain |
| AzamPay gateway | Aggregated wallets/cards/bank channels described publicly; #226 sandbox draft | Potential Tanzania fallback; exact merchant coverage and callback confirmed only through sandbox contract | Merchant acceptance, fees, provider event and refund operations | **Aggregator finalist**; retain |
| PayPal | Official subscriptions/product/webhook APIs and merchant plan UI visible | International candidate; TZS not published REST supported currency; account API permission unconfirmed | Recurring merchant eligibility, settlement, tax/FX, pricing | **Phase 2/international**; do not block local pilot |

Official research owners and source links: `docs/PAYMENTS-TANZANIA-NETWORK-AUDIT-SDLC.md`, `docs/BILLING-PAYPAL-SANDBOX-PACKAGES.md`. Provider/API claims must be revalidated at merchant onboarding.

## 3. Weighted evaluation rubric (PROPOSED weights, not scored claims)

| Criterion | Weight | Evidence needed to award 0–5 |
| --- | ---: | --- |
| Licensed/contracted merchant eligibility and compliant funds flow | 20 | Written eligibility, legal entity, settlement agreement and operational permissions |
| Covered customer networks and payment methods | 18 | Named supported wallets/banks/cards with sandbox or live merchant test |
| Status, webhook integrity, refunds and reconciliation | 18 | Verified signatures/test vectors, authoritative lookup, idempotency and settlement export |
| Total cost of ownership | 16 | Written per-transaction pricing, minimums, taxes, FX, setup, operational/dev and refund costs |
| Sandbox and integration quality | 12 | Issued test credentials, docs, reliable fixtures, error states and release/version policy |
| Reliability, availability and support | 10 | SLA, incident response, downtime transparency, escalation and retry semantics |
| Subscription/renewal capability | 6 | Approved merchant features, customer mandate, cancellation, failure handling |
| **Total** | **100** | No ranking until required evidence received |

**Score formula:** `weightedTotal = Σ(weight × verifiedScore / 5)`. Use scores **0–5** only when evidence is documented; otherwise mark **UNVERIFIED**, never silently replace missing facts with zero or a positive assumption. Hard gates (legal eligibility, verified sandbox and correct settlement) override numerical ranking.

### Pending scorecard template

| Provider | Eligibility | Network coverage | Security/reconcile | TCO | Sandbox | Support | Recurring | Score |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| M-Pesa direct | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified | **Not scored** |
| Airtel direct | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified | **Not scored** |
| Mixx direct | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified | **Not scored** |
| Selcom | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified | **Not scored** |
| AzamPay | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified | **Not scored** |
| PayPal | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified | Unverified | **Not scored** |

## 4. Request for Information (RFI) to all candidate providers

Request **in writing**, without publishing credentials or sensitive merchant details:

1. Tanzania first-party business merchant eligibility, KYC, bank/shortcode/paybill account and registration requirements; permitted use across more than one **first-party** platform.
2. Collections API: initiation, merchant-initiated vs customer-initiated, network-specific vs cross-network, registered wallets, cards, bank rails and currencies.
3. Sandbox: exact **official** hostname, product/API version, test keys, synthetic payers, callback fixtures, how to test payment decline, retry, timeout, reversal and duplicates.
4. Verified payment: cryptographic auth/signature, webhook event guarantees/retry, authoritative status endpoint, eventual consistency, reconciliation files and settlement references.
5. Fees: setup/monthly minimums, charge percentage/flat fees, who pays consumer fee, tax/VAT, reversals/refunds/disputes, currency conversion, settlement delay and reserve.
6. Risk/support: SLA, integration restrictions (IP allowlist, TLS, supported callback domain), outage/retry procedures, complaint handling, incident escalation, data protection.
7. Subscriptions: repeat billing and customer mandate, supported wallets, cancellation/revocation, failure and notice handling; do **not** assume C2B supports automatic recurring debit.

## 5. 12-month total cost comparison

Define merchant-side volume scenarios (assumptions to be filled only after owner approval):

- `N` successful payments/month, `A` mean TZS ticket size, success rate `p`, refunds `r`, monthly fixed charge `M`, integration cost `I`, continuing operational cost `O`.
- Approximate first-year cost: `I + 12 × [M + N × (percentageFee × A + fixedFee) + refundsCost + O]`, adjust for fee payer, tax, payout delays and failed-attempt billing.
- Provider-level operator fee may differ from aggregator fee **but direct multi-network implementation requires 3–6 separate integrations, agreements and on-call playbooks**. Include total operational effort and failure recovery.
- Compare identical currency, charge bearer and settlement destination. Never mix quoted customer-paid fees with merchant-paid fees as if directly comparable.
- Collect actual transaction mix and choose provider after objective score and hard-gate pass.

## 6. Conditional recommendation and selection record

**Provisional technical approach:** implement a fake provider in the shared API; invite M-Pesa, Airtel and Mixx to the first RFI round; request Selcom and AzamPay merchant quotes in parallel; reserve PayPal for international subscription research. Do **not** assert a winner until sandbox access, approved merchant coverage, fees and reliability are demonstrated.

**Selection decision form (not yet approved):**
- Selected pilot provider: **TBD**.
- Written merchant agreement / entity: **TBD**.
- Official sandbox access validated by: **TBD**.
- Payment methods, currencies and limits: **TBD**.
- Total-cost model evidence and owner approval: **TBD**.
- Fallback route for unsupported networks: **TBD** (requires explicit separate payment attempt).
- Security/regulatory sign-off: **TBD**.

## 7. References

- Source-level research: `docs/PAYMENTS-TANZANIA-NETWORK-AUDIT-SDLC.md`.
- Provider contract: `docs/BILLING-PAYPAL-SANDBOX-PACKAGES.md`.
- Official sources: https://business.m-pesa.com/developers/ ; https://developers.airtel.co.tz/home ; https://yas.co.tz/business-faqs/ ; https://developers.selcommobile.com/ ; https://openapiportal.m-pesa.com/getting-started/dev#SupportandDocumentation ; https://azampay.com/products/payment-gateway ; https://developer.paypal.com/platforms/subscriptions/
- Network evidence: TCRA September 2026 Communications Sector Performance Report linked in network audit.
