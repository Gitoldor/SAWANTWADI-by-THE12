import test from "node:test";
import assert from "node:assert/strict";
import { hasActiveBusinessPlan } from "./business-plan-access.js";

test("allows an enabled, unexpired Business plan", () => {
  assert.equal(hasActiveBusinessPlan({ plan: "BUSINESS_30D", enabled: 1, expires_at: 2000 }, 1000), true);
});

test("rejects disabled Business membership", () => {
  assert.equal(hasActiveBusinessPlan({ plan: "BUSINESS_30D", enabled: 0, expires_at: 2000 }, 1000), false);
});

test("rejects expired Business membership", () => {
  assert.equal(hasActiveBusinessPlan({ plan: "BUSINESS_30D", enabled: 1, expires_at: 1000 }, 1000), false);
});

test("rejects personal PRO membership", () => {
  assert.equal(hasActiveBusinessPlan({ plan: "PRO_7D", enabled: 1, expires_at: 2000 }, 1000), false);
});

test("rejects missing membership data", () => {
  assert.equal(hasActiveBusinessPlan(null, 1000), false);
});
