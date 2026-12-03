// Offline interpretation of Selcom Tanzania Checkout order-status responses.
//
// This module makes NO HTTP requests, performs NO signature verification, and
// writes NO billing or entitlement state. Its output is only an assessment
// input for a future authenticated, reconciled billing settlement owner.
// Do not pass a raw callback to this function as evidence of payment.
// Ref: https://developers.selcommobile.com/ (Checkout / order-status)
//
// TZS amounts are whole shillings. Never convert through Number(float).
const ORDER_ID = /^[A-Za-z0-9_-]{1,100}$/;
const ORDER_PENDING = new Set(["PENDING", "INPROGRESS"]);
const ORDER_FAILED = new Set(["CANCELLED", "USERCANCELLED", "REJECTED"]);

function finding(state, reason, transaction = null) {
  return Object.freeze({
    state,
    reason,
    ...(transaction ? { transaction: Object.freeze(transaction) } : {}),
  });
}

function wholeTzs(value) {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value > 0 ? BigInt(value) : null;
  }
  if (typeof value !== "string" || !/^[1-9][0-9]{0,14}(?:\.0{1,2})?$/.test(value)) {
    return null;
  }
  const base = value.split(".")[0];
  return BigInt(base);
}

/**
 * Inspect the documented GET /v1/checkout/order-status response.
 *
 * `READY_FOR_VERIFICATION` means status/amount/references *appear* consistent.
 * It must NOT activate a plan, mark an invoice paid, publish a featured job,
 * or satisfy a billing webhook by itself. Upstream must authenticate Selcom,
 * verify merchant/environment, reconcile the saved immutable order, dedupe
 * transaction IDs, and atomically settle it before granting access.
 */
export function assessSelcomOrderStatus({ response, expected }) {
  if (!expected || typeof expected !== "object" ||
      typeof expected.orderId !== "string" || !ORDER_ID.test(expected.orderId) ||
      expected.currency !== "TZS" || wholeTzs(expected.amountTzs) === null ||
      typeof response !== "object" || response === null || Array.isArray(response)) {
    return finding("REJECT", "INVALID_INPUT");
  }

  // API success is NOT payment success. The payment_status field is distinct.
  if (response.result !== "SUCCESS" || response.resultcode !== "000") {
    return finding("REVIEW", "STATUS_LOOKUP_UNCONFIRMED");
  }
  if (!Array.isArray(response.data) || response.data.length !== 1 ||
      !response.data[0] || typeof response.data[0] !== "object" ||
      Array.isArray(response.data[0])) {
    return finding("REVIEW", "UNEXPECTED_STATUS_RECORDS");
  }

  const order = response.data[0];
  if (order.order_id !== expected.orderId) {
    return finding("REJECT", "ORDER_ID_MISMATCH");
  }

  const receivedAmount = wholeTzs(order.amount);
  if (receivedAmount === null || receivedAmount !== wholeTzs(expected.amountTzs)) {
    return finding("REJECT", "AMOUNT_MISMATCH");
  }
  // This endpoint's published data example does not include currency.
  // If present it must agree; otherwise the trusted account/intent remains TZS.
  if (order.currency !== undefined && order.currency !== "TZS") {
    return finding("REJECT", "CURRENCY_MISMATCH");
  }

  if (ORDER_PENDING.has(order.payment_status)) {
    return finding("PENDING", "AWAITING_PAYMENT");
  }
  if (ORDER_FAILED.has(order.payment_status)) {
    return finding("NOT_PAID", "PROVIDER_REPORTED_FAILURE");
  }
  if (order.payment_status !== "COMPLETED") {
    return finding("REVIEW", "UNRECOGNISED_PAYMENT_STATUS");
  }

  // On COMPLETED, the documented order-status response should include both
  // payment channel transaction ID and PG reference.
  if (typeof order.transid !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(order.transid) ||
      typeof order.reference !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(order.reference)) {
    return finding("REVIEW", "MISSING_PROVIDER_REFERENCES");
  }

  return finding("READY_FOR_VERIFICATION", "REQUIRES_AUTHENTICATED_SETTLEMENT", {
    orderId: order.order_id,
    transid: order.transid,
    reference: order.reference,
  });
}
