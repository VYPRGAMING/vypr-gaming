# VYPR cash wagers — implementation notes

## Safety and rollout boundary

- All work in this branch is isolated from `main` and the production deployment.
- Do not enable cash wagers in production until the Connect, payment, ledger, settlement, refund, dispute, and payout flows pass isolated integration tests.
- Do not change production Supabase schema, production Stripe settings, production Vercel variables, or live account balances as part of sandbox work.
- Use Stripe test mode only during development. Never store Stripe secrets in source control or expose them to the browser.

## Existing VYPR foundation discovered

- `private_challenges` already supports `wager_type = 'cash'` and has `cash_wager_cents` constrained to 0–5000 cents.
- `private_challenges` also has a `wager_points` field; Match Points and cash amounts must remain separate.
- Existing `settle_private_challenge` and `admin_resolve_challenge` functions explicitly reject cash settlement. Preserve those guards until the replacement cash settlement path is complete and tested.
- `vypr_wallet_accounts` has available and held balances, KYC state, and withdrawal enablement. Players have SELECT-only RLS access to their own account.
- `vypr_wallet_transactions` already has unique idempotency keys and transaction types for deposits, wager holds/releases, prizes, refunds, and withdrawals. Players have SELECT-only RLS access to their own transactions.
- `stripe_webhook_events` has a primary key on `event_id` and stores the event payload, type, livemode, and processed timestamp.
- The existing Stripe routes implement Premium subscriptions only. Cash wager logic must be added without changing Premium checkout, billing portal, or entitlement handling.
- The current wallet page is informational; it does not yet expose deposits, cash wager funding, or withdrawals.

## Agreed money rules

- Maximum individual stake: $50.00 (5,000 cents).
- VYPR platform fee: 5% of the gross pot, rounded to the nearest cent with half-cent values rounded upward.
- The winner pool is the gross pot less the VYPR platform fee.
- Stripe processing costs must be read from actual Stripe balance transaction/fee data; do not hardcode a percentage or silently subtract them from the advertised 5% platform fee.
- Retain the VYPR fee by transferring only the winner pool to the winner. Do not set `application_fee_amount` for this separate-charges-and-transfers model.
- Do not transfer funds until the match is completed and the result is confirmed or resolved by an authorized VYPR administrator.
- VYPR assumes the agreed platform-side dispute and negative-balance responsibilities.
- Match Points remain non-cash and non-withdrawable.

## Required implementation before production

1. Add a server-only Connect account mapping for each eligible player and implement Accounts v2 recipient onboarding and Express dashboard links.
2. Verify the recipient transfer capability is active before allowing a player to receive a cash prize.
3. Add a server-side cash payment/funding flow with amount validation, authenticated player ownership, idempotency keys, and a server-created transfer group tied to the challenge.
4. Add cash wager records that link each challenge/player stake to its PaymentIntent, Charge, balance transaction, and status. A client-submitted success response must never mark a stake as funded.
5. Add atomic database functions for placing and releasing wager holds, declining/voiding a challenge, and preventing duplicate settlement. Do not permit direct client writes to cash balances or ledger rows.
6. Use signed Stripe webhooks as the source of truth. Persist event IDs before acknowledging successful processing, and make each handler safe under retries and duplicate delivery.
7. Preserve the existing two-sided result reporting and admin dispute workflow. A player must not be able to choose a winner or trigger a transfer from the browser.
8. After authorized match finalization, calculate the fee from the verified funded stakes and create an idempotent transfer for the winner pool. Record transfer IDs and failures for reconciliation.
9. Implement refund and dispute handling, including transfer reversals where appropriate, and retain a complete audit trail.
10. Add tests for payment success/failure, underfunded or mismatched 1v1/team stakes, roster changes before acceptance, equal team roster enforcement, duplicate webhooks, webhook signature failures, challenge cancellation, disputed matches, repeat settlement, team split/cent remainder reconciliation, transfer failures, refund/reversal paths, and unavailable recipient capabilities.

## Current branch work

- `lib/cash-wager-money.mjs` contains pure stake validation and settlement arithmetic. It does not call Stripe or mutate balances.
- `tests/cash-wager-money.test.mjs` covers the $50 stake cap, invalid values, minimum participant count, 5% fee calculation, and fee separation. Run it with `npm run test:cash-wagers`.
- `supabase/migrations/20261205060000_wallet_first_cash_wagers_connect.sql` adds the wallet-first cash wager ledger, atomic wallet functions, Connect account mapping, disabled-by-default feature gate, dispute/debt tracking, and Stripe fee reconciliation columns. It is committed to this feature branch only and has NOT been applied to production.
- Wallet deposits use Stripe Checkout. Signed webhook confirmation credits the wallet; the browser redirect never credits funds.
- Wager holds are deducted atomically from available balance. Matching player reports credit the winner's wallet with 95% of the pot; admin resolution can award the winner or void/refund held stakes.
- Stripe Connect uses Accounts v2 recipient accounts, Express dashboard access, platform fee/loss responsibility, and a transfer-capability check before withdrawals.
- Wallet withdrawals transfer to the connected Stripe balance. The connected account's Stripe payout schedule controls when funds reach the player's bank; do not promise instant bank settlement.
- Actual Stripe processing fees are captured from Stripe balance transactions when available. They are not hardcoded or deducted from the advertised 5% VYPR fee.
- The first cash release supports both 1v1 private challenges and team-versus-team challenges. For team cash wagers, every active roster member funds the same per-player stake (up to $50), both teams must have equal roster sizes, and a roster snapshot is stored with the challenge. The winning team's net pool is split evenly across the snapshot roster; leftover cents are allocated by stable player-ID order so the total always reconciles.
- The app has separate environment gates: `CASH_WAGERS_ENABLED=true`, `STRIPE_CASH_SECRET_KEY` (test key during sandbox), and `STRIPE_CASH_WEBHOOK_SECRET`. `CASH_WAGERS_LIVE_ENABLED` must remain unset/false during sandbox work. Never reuse the Premium subscription secret or webhook secret for cash wagers.
- The database cash-wager setting gates new cash challenge creation and acceptance. The server environment gate also protects deposits, Connect, withdrawals, and the dedicated webhook. Keep the server gate enabled while any deposits, disputes, or held withdrawals still need webhook processing; pause new wagers with the database setting instead.
- No Supabase development branch was created because the isolated database branch would incur an hourly charge. No production database migration, Stripe account creation, charge, transfer, or Vercel environment change has been performed.

## Remaining verification before any real-money launch

1. Apply the migration to an isolated Supabase database when a no-cost test environment is available; do not apply it to production for testing.
2. Configure Preview-only Stripe test credentials and the dedicated cash webhook endpoint; keep Production untouched.
3. Run the app build and test the complete wallet deposit, webhook replay, wallet hold, acceptance/decline, matching reports, admin dispute/void, Connect onboarding, withdrawal transfer, refund, dispute, and retry paths.
4. Add a server-side reconciliation workflow for uncertain withdrawal transfer outcomes and a controlled refund/reversal process before production launch.
5. Reconcile Stripe balance transaction fees and platform wallet liabilities against the ledger.
6. Only after the sandbox suite passes, request explicit approval before changing any production Stripe credentials or enabling live cash wagers.

