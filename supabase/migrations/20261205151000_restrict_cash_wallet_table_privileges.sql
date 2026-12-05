-- Lock cash-wallet tables to read-only access for signed-in players.
-- All writes flow through guarded RPCs or the server-side service_role client.
revoke all privileges on table
  public.vypr_wallet_accounts,
  public.vypr_wallet_transactions,
  public.vypr_cash_wagers,
  public.vypr_cash_wager_roster,
  public.vypr_stripe_connect_accounts,
  public.vypr_wallet_disputes,
  public.vypr_cash_stripe_events
from public, anon, authenticated;

grant select on table
  public.vypr_wallet_accounts,
  public.vypr_wallet_transactions,
  public.vypr_cash_wagers,
  public.vypr_cash_wager_roster,
  public.vypr_stripe_connect_accounts,
  public.vypr_wallet_disputes
to authenticated;

grant all privileges on table
  public.vypr_wallet_accounts,
  public.vypr_wallet_transactions,
  public.vypr_cash_wagers,
  public.vypr_cash_wager_roster,
  public.vypr_stripe_connect_accounts,
  public.vypr_wallet_disputes,
  public.vypr_cash_stripe_events
to service_role;
