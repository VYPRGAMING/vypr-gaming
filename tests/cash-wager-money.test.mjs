import test from 'node:test';
import assert from 'node:assert/strict';
import { CASH_WAGER_MAX_STAKE_CENTS, calculateCashWagerSettlement, splitTeamWinnerPool, validateCashWagerStake } from '../lib/cash-wager-money.mjs';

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

test('splits a team winner pool evenly when no remainder exists', () => {
  assert.deepEqual(splitTeamWinnerPool(1900, ['p3', 'p1', 'p2']), [
    { playerId: 'p1', payoutCents: 634 },
    { playerId: 'p2', payoutCents: 633 },
    { playerId: 'p3', payoutCents: 633 },
  ]);
});
test('allocates remainder cents in stable player-ID order and reconciles exactly', () => {
  const split = splitTeamWinnerPool(9501, ['p4', 'p2', 'p3', 'p1']);
  assert.deepEqual(split, [
    { playerId: 'p1', payoutCents: 2376 },
    { playerId: 'p2', payoutCents: 2375 },
    { playerId: 'p3', payoutCents: 2375 },
    { playerId: 'p4', payoutCents: 2375 },
  ]);
  assert.equal(split.reduce((sum, row) => sum + row.payoutCents, 0), 9501);
});
test('rejects duplicate or missing winning-team player IDs', () => {
  assert.throws(() => splitTeamWinnerPool(100, ['p1', 'p1']), /only receive one share/);
  assert.throws(() => splitTeamWinnerPool(100, []), /at least one player/);
  assert.throws(() => splitTeamWinnerPool(100, ['']), /player ID/);
});
test('rejects invalid winner pool cents', () => {
  for (const value of [-1, 1.5, '100']) assert.throws(() => splitTeamWinnerPool(value, ['p1']));
});
