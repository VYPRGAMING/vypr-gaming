-- Rewards Center reads its own Match Points balance and ledger rows under RLS.
grant select on table public.match_points_accounts to authenticated;
grant select on table public.match_points_transactions to authenticated;
