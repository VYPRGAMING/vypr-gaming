/**
 * Pure money rules for VYPR cash wagers.
 *
 * This module deliberately does not call Stripe or mutate wallet balances.
 * Stripe processing costs are reconciled from Stripe balance transactions;
 * they are not estimated or folded into VYPR's 5% platform fee.
 */
export const CASH_WAGER_MAX_STAKE_CENTS = 5_000;
export const VYPR_PLATFORM_FEE_BPS = 500;

function requireCents(value, label) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(`${label} must be a positive integer number of cents.`);
  }
}

export function validateCashWagerStake(stakeCents) {
  requireCents(stakeCents, 'Stake');
  if (stakeCents > CASH_WAGER_MAX_STAKE_CENTS) {
    throw new RangeError('Cash wagers are limited to $50.00 per player.');
  }
  return stakeCents;
}

/**
 * Calculate the prize pool for a finalized match.
 * `stakesCents` must contain each individual player's funded stake.
 * The caller must separately verify payment success and match authorization.
 */
export function calculateCashWagerSettlement(stakesCents) {
  if (!Array.isArray(stakesCents) || stakesCents.length < 2) {
    throw new TypeError('A cash wager requires at least two funded player stakes.');
  }
  for (const stake of stakesCents) validateCashWagerStake(stake);
  const grossPotCents = stakesCents.reduce((total, stake) => total + stake, 0);
  if (!Number.isSafeInteger(grossPotCents)) {
    throw new RangeError('Cash wager pot exceeds the supported integer range.');
  }
  // Round the 5% platform fee to the nearest cent, half-cent upward.
  const platformFeeCents = Math.floor((grossPotCents * VYPR_PLATFORM_FEE_BPS + 5_000) / 10_000);
  const winnerPoolCents = grossPotCents - platformFeeCents;
  return Object.freeze({
    currency: 'usd',
    grossPotCents,
    platformFeeBps: VYPR_PLATFORM_FEE_BPS,
    platformFeeCents,
    winnerPoolCents,
    // Retain VYPR's fee by transferring less; do not use application_fee_amount.
    usesStripeApplicationFee: false,
  });
}
