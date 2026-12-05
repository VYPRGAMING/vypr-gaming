import test from "node:test";
import assert from "node:assert/strict";
import { resolveCashStripeSecret } from "../lib/cash-wager-config.mjs";

test("requires a dedicated cash key and never falls back to the Premium key", () => {
  assert.equal(resolveCashStripeSecret({
    cashWagersEnabled: true,
    liveEnabled: true,
    cashSecret: undefined,
    premiumSecret: "sk_live_premium_key_placeholder",
  }), null);
});

test("accepts a dedicated test key only when live mode is off", () => {
  assert.equal(resolveCashStripeSecret({
    cashWagersEnabled: true,
    liveEnabled: false,
    cashSecret: "sk_test_cash_key_placeholder",
  }), "sk_test_cash_key_placeholder");
});

test("accepts a dedicated live key only when live mode is on", () => {
  assert.equal(resolveCashStripeSecret({
    cashWagersEnabled: true,
    liveEnabled: true,
    cashSecret: "sk_live_cash_key_placeholder",
  }), "sk_live_cash_key_placeholder");
});

test("rejects a key whose mode does not match the live-mode gate", () => {
  assert.equal(resolveCashStripeSecret({
    cashWagersEnabled: true,
    liveEnabled: true,
    cashSecret: "sk_test_cash_key_placeholder",
  }), null);
  assert.equal(resolveCashStripeSecret({
    cashWagersEnabled: true,
    liveEnabled: false,
    cashSecret: "sk_live_cash_key_placeholder",
  }), null);
});

test("webhook processing can keep its dedicated key while new cash flows are paused", () => {
  assert.equal(resolveCashStripeSecret({
    cashWagersEnabled: false,
    liveEnabled: false,
    cashSecret: "sk_test_cash_key_placeholder",
    requireEnabled: false,
  }), "sk_test_cash_key_placeholder");
  assert.equal(resolveCashStripeSecret({
    cashWagersEnabled: false,
    liveEnabled: false,
    cashSecret: "sk_test_cash_key_placeholder",
  }), null);
});
