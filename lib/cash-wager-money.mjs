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
/**
 * Split a finalized winner pool evenly across the winning team.
 * Any remainder cents go to player IDs in stable ascending order, matching
 * the database settlement function so every cent is accounted for.
 */
export function splitTeamWinnerPool(winnerPoolCents, playerIds) {
  if (!Number.isSafeInteger(winnerPoolCents) || winnerPoolCents < 0) {
    throw new TypeError('Winner pool must be a non-negative integer number of cents.');
  }
  if (!Array.isArray(playerIds) || playerIds.length < 1) {
    throw new TypeError('A winning team must contain at least one player.');
  }
  if (playerIds.some((id) => typeof id !== 'string' || id.trim().length === 0)) {
    throw new TypeError('Every winning team member must have a player ID.');
  }
  if (new Set(playerIds).size !== playerIds.length) {
    throw new TypeError('A player can only receive one share of the team winner pool.');
  }
  const sortedIds = [...playerIds].sort();
  const baseShare = Math.floor(winnerPoolCents / sortedIds.length);
  const remainder = winnerPoolCents % sortedIds.length;
  return Object.freeze(sortedIds.map((playerId, index) => Object.freeze({
    playerId,
    payoutCents: baseShare + (index < remainder ? 1 : 0),
  })));
}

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
