import test from 'node:test';
import assert from 'node:assert/strict';
import { CASH_WAGER_MAX_STAKE_CENTS, calculateCashWagerSettlement, validateCashWagerStake } from '../lib/cash-wager-money.mjs';

test('allows a stake up to the $50 per-player cap', () => {
  assert.equal(validateCashWagerStake(CASH_WAGER_MAX_STAKE_CENTS), 5000);
});
test('rejects a stake above the $50 per-player cap', () => {
  assert.throws(() => validateCashWagerStake(5001), /limited to \$50/);
});
test('rejects non-integer and non-positive stake values', () => {
  for (const value of [0, -1, 1.5, '500']) assert.throws(() => validateCashWagerStake(value));
});
test('calculates the 5% platform fee and winner pool for a 1v1 pot', () => {
  assert.deepEqual(calculateCashWagerSettlement([5000, 5000]), { currency: 'usd', grossPotCents: 10000, platformFeeBps: 500, platformFeeCents: 500, winnerPoolCents: 9500, usesStripeApplicationFee: false });
});
test('rounds a half-cent platform fee upward', () => {
  const result = calculateCashWagerSettlement([1, 9]);
  assert.equal(result.platformFeeCents, 1);
  assert.equal(result.winnerPoolCents, 9);
});
test('requires at least two stakes', () => {
  assert.throws(() => calculateCashWagerSettlement([5000]), /at least two/);
});
test('does not use an application fee or hardcode Stripe processing fees', () => {
  assert.equal('stripeProcessingFeeCents' in calculateCashWagerSettlement([2500, 2500]), false);
});
