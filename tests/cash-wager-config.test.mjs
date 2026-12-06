import test from "node:test";
import assert from "node:assert/strict";
import { resolveCashStripeSecret } from "../lib/cash-wager-config.mjs";

test("falls back to the existing Premium Stripe key when no cash-specific key is configured", () => {
  assert.equal(resolveCashStripeSecret({
    cashWagersEnabled: true,
    liveEnabled: true,
    cashSecret: undefined,
    premiumSecret: "sk_live_existing_account_key",
  }), "sk_live_existing_account_key");
});

test("prefers the dedicated cash key when it matches the configured mode", () => {
  assert.equal(resolveCashStripeSecret({
    cashWagersEnabled: true,
    liveEnabled: true,
    cashSecret: "sk_live_cash_key",
    premiumSecret: "sk_live_existing_account_key",
  }), "sk_live_cash_key");
});

test("falls back to the existing live key when the dedicated key is test mode", () => {
  assert.equal(resolveCashStripeSecret({
    cashWagersEnabled: true,
    liveEnabled: true,
    cashSecret: "sk_test_cash_key",
    premiumSecret: "sk_live_existing_account_key",
  }), "sk_live_existing_account_key");
});

test("falls back to the existing test key when the dedicated key is live mode", () => {
  assert.equal(resolveCashStripeSecret({
    cashWagersEnabled: true,
    liveEnabled: false,
    cashSecret: "sk_live_cash_key",
    premiumSecret: "sk_test_existing_account_key",
  }), "sk_test_existing_account_key");
});

test("accepts a test key only when live mode is off", () => {
  assert.equal(resolveCashStripeSecret({
    cashWagersEnabled: true,
    liveEnabled: false,
    cashSecret: "sk_test_cash_key",
  }), "sk_test_cash_key");
});

test("accepts a live key only when live mode is on", () => {
  assert.equal(resolveCashStripeSecret({
    cashWagersEnabled: true,
    liveEnabled: true,
    cashSecret: "sk_live_cash_key",
  }), "sk_live_cash_key");
});

test("rejects keys when neither configured key matches the live-mode gate", () => {
  assert.equal(resolveCashStripeSecret({
    cashWagersEnabled: true,
    liveEnabled: true,
    cashSecret: "sk_test_cash_key",
    premiumSecret: "sk_test_existing_account_key",
  }), null);
  assert.equal(resolveCashStripeSecret({
    cashWagersEnabled: true,
    liveEnabled: false,
    cashSecret: "sk_live_cash_key",
    premiumSecret: "sk_live_existing_account_key",
  }), null);
});

test("webhook processing can use the existing key while new cash flows are paused", () => {
  assert.equal(resolveCashStripeSecret({
    cashWagersEnabled: false,
    liveEnabled: false,
    cashSecret: undefined,
    premiumSecret: "sk_test_existing_account_key",
    requireEnabled: false,
  }), "sk_test_existing_account_key");
  assert.equal(resolveCashStripeSecret({
    cashWagersEnabled: false,
    liveEnabled: false,
    cashSecret: undefined,
    premiumSecret: "sk_test_existing_account_key",
  }), null);
});
