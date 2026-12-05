-- Allow the trusted server-side service role to read the cash wager switch.
-- Player roles remain unable to access this internal settings table.
grant select on table public.vypr_cash_wager_settings to service_role;
