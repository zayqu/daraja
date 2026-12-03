import test from "node:test";
import assert from "node:assert/strict";
import { assessSelcomOrderStatus } from "../lib/payments/selcom-order-status.mjs";

const expected = Object.freeze({ orderId: "DARAJA_TEST_001", amountTzs: 30000, currency: "TZS" });
const response = (payment_status = "COMPLETED", overrides = {}, top = {}) => ({
  result: "SUCCESS",
  resultcode: "000",
  data: [{
    order_id: expected.orderId,
    amount: "30000",
    payment_status,
    transid: "TXN_918272",
    reference: "PG_812333",
    ...overrides,
  }],
  ...top,
});

test("a fully matched completed order requires separate authenticated settlement", () => {
  const result = assessSelcomOrderStatus({ response: response(), expected });
  assert.deepEqual(result, {
    state: "READY_FOR_VERIFICATION",
    reason: "REQUIRES_AUTHENTICATED_SETTLEMENT",
    transaction: { orderId: expected.orderId, transid: "TXN_918272", reference: "PG_812333" },
  });
  assert.equal(Object.isFrozen(result), true);
  assert.equal(Object.isFrozen(result.transaction), true);
});

test("API-level success does not turn a pending order into a payment", () => {
  for (const status of ["PENDING", "INPROGRESS"]) {
    assert.equal(assessSelcomOrderStatus({ response: response(status), expected }).state, "PENDING");
  }
  for (const status of ["CANCELLED", "USERCANCELLED", "REJECTED"]) {
    assert.equal(assessSelcomOrderStatus({ response: response(status), expected }).state, "NOT_PAID");
  }
});

test("fail closed on mismatched order, amount or currency", () => {
  for (const changes of [
    { order_id: "DARAJA_TEST_002" },
    { amount: "30001" },
    { amount: "29999.99" },
    { amount: 30000.5 },
    { amount: "30000e0" },
    { currency: "USD" },
  ]) {
    assert.equal(assessSelcomOrderStatus({ response: response("COMPLETED", changes), expected }).state, "REJECT");
  }
});

test("success needs provider transaction and gateway references", () => {
  for (const changes of [
    { transid: null },
    { transid: "" },
    { transid: "bad ref" },
    { reference: null },
    { reference: "" },
  ]) {
    assert.equal(assessSelcomOrderStatus({ response: response("COMPLETED", changes), expected }).state, "REVIEW");
  }
});

test("ambiguous API responses and unsupported statuses cannot settle", () => {
  const input = [
    response("COMPLETED", {}, { result: "FAIL" }),
    response("COMPLETED", {}, { resultcode: "999" }),
    response("COMPLETE"),
    response("COMPLETED", {}, { data: [] }),
    response("COMPLETED", {}, { data: [response().data[0], response().data[0]] }),
    { result: "SUCCESS", resultcode: "000", data: null },
    null,
  ];
  for (const item of input) {
    const state = assessSelcomOrderStatus({ response: item, expected }).state;
    assert.ok(state === "REVIEW" || state === "REJECT");
  }
});

test("expected amount and order identity are server-validated and TZS-only", () => {
  for (const changes of [
    { amountTzs: 0 },
    { amountTzs: -1 },
    { amountTzs: 30000.1 },
    { amountTzs: "30000e0" },
    { amountTzs: Number.MAX_SAFE_INTEGER + 1 },
    { currency: "USD" },
    { orderId: "bad order!" },
  ]) {
    assert.equal(assessSelcomOrderStatus({ response: response(), expected: { ...expected, ...changes } }).state, "REJECT");
  }
  assert.equal(assessSelcomOrderStatus({ response: response("COMPLETED", { amount: "30000.00" }), expected }).state, "READY_FOR_VERIFICATION");
});

test("offline contract imports no HTTP, Prisma, environment secrets or checkout routes", async () => {
  const { readFile } = await import("node:fs/promises");
  const code = await readFile(new URL("../lib/payments/selcom-order-status.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(code, /fetch\s*\(|https?:\/\/api\.|prisma\.|process\.env|Authorization:/);
  assert.doesNotMatch(code, /\b(PAID|ACTIVE|FULFILLED)\b/);
});
