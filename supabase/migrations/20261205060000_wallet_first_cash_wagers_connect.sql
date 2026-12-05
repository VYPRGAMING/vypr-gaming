-- Wallet-first cash wagers and Stripe Connect (Accounts v2).
-- This migration is committed to the feature branch only. It has NOT been applied
-- to the production Supabase project.

create schema if not exists private;

alter table public.vypr_wallet_accounts
  add column if not exists debt_balance_cents bigint not null default 0,
  add column if not exists risk_status text not null default 'clear';

alter table public.vypr_wallet_accounts
  add constraint vypr_wallet_accounts_debt_nonnegative
    check (debt_balance_cents >= 0),
  add constraint vypr_wallet_accounts_risk_status_check
    check (risk_status in ('clear','review','restricted'));

alter table public.vypr_wallet_transactions
  add column if not exists stripe_payment_intent_id text,
  add column if not exists stripe_fee_cents bigint not null default 0,
  add column if not exists stripe_balance_transaction_id text,
  add column if not exists stripe_fee_details jsonb not null default '[]'::jsonb;

create unique index if not exists vypr_wallet_transactions_payment_intent_unique
  on public.vypr_wallet_transactions(stripe_payment_intent_id)
  where stripe_payment_intent_id is not null;
create unique index if not exists vypr_wallet_transactions_balance_transaction_unique
  on public.vypr_wallet_transactions(stripe_balance_transaction_id)
  where stripe_balance_transaction_id is not null;

create table if not exists public.vypr_stripe_connect_accounts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  stripe_account_id text not null unique,
  account_status text not null default 'created'
    check (account_status in ('created','onboarding','restricted','active','disabled')),
  transfer_capability_status text not null default 'pending'
    check (transfer_capability_status in ('pending','active','inactive','restricted')),
  requirements jsonb not null default '{}'::jsonb,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.vypr_stripe_connect_accounts enable row level security;
drop policy if exists "Players view own Stripe Connect status" on public.vypr_stripe_connect_accounts;
create policy "Players view own Stripe Connect status"
  on public.vypr_stripe_connect_accounts for select to authenticated
  using (user_id = (select auth.uid()) or public.is_vypr_admin());
revoke insert, update, delete on public.vypr_stripe_connect_accounts from anon, authenticated;
grant select on public.vypr_stripe_connect_accounts to authenticated;
grant all on public.vypr_stripe_connect_accounts to service_role;

create table if not exists public.vypr_cash_wagers (
  challenge_id uuid primary key references public.private_challenges(id) on delete restrict,
  challenger_id uuid not null references public.profiles(id) on delete restrict,
  challenged_player_id uuid not null references public.profiles(id) on delete restrict,
  stake_cents integer not null check (stake_cents between 1 and 5000),
  gross_pot_cents integer not null check (gross_pot_cents >= 0),
  platform_fee_cents integer not null default 0 check (platform_fee_cents >= 0),
  winner_pool_cents integer not null default 0 check (winner_pool_cents >= 0),
  status text not null default 'pending_acceptance'
    check (status in ('pending_acceptance','active','disputed','settled','refunded')),
  winner_id uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  settled_at timestamptz
);

-- Snapshot every participant in a team cash wager. The snapshot, not a later
-- editable team roster, determines who funded the pot and who can receive a split.
create table if not exists public.vypr_cash_wager_roster (
  challenge_id uuid not null references public.vypr_cash_wagers(challenge_id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete restrict,
  player_id uuid not null references public.profiles(id) on delete restrict,
  side text not null check (side in ('challenger','challenged')),
  stake_cents integer not null check (stake_cents between 1 and 5000),
  created_at timestamptz not null default now(),
  primary key (challenge_id, player_id)
);
alter table public.vypr_cash_wager_roster enable row level security;
drop policy if exists "Players view own cash wager roster" on public.vypr_cash_wager_roster;
create policy "Players view own cash wager roster"
  on public.vypr_cash_wager_roster for select to authenticated
  using (player_id = (select auth.uid()) or public.is_vypr_admin());
revoke insert, update, delete on public.vypr_cash_wager_roster from anon, authenticated;
grant select on public.vypr_cash_wager_roster to authenticated;
grant all on public.vypr_cash_wager_roster to service_role;

create table if not exists public.vypr_cash_wager_settings (
  singleton boolean primary key default true check (singleton = true),
  enabled boolean not null default false,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);
insert into public.vypr_cash_wager_settings(singleton,enabled)
values (true,false) on conflict (singleton) do nothing;
alter table public.vypr_cash_wager_settings enable row level security;
revoke all on public.vypr_cash_wager_settings from public, anon, authenticated;

create or replace function public.get_cash_wagers_enabled()
returns boolean
language sql
stable
security definer
set search_path = ''
as $
  select coalesce((select enabled from public.vypr_cash_wager_settings where singleton=true),false);
$;
revoke all on function public.get_cash_wagers_enabled() from public, anon;
grant execute on function public.get_cash_wagers_enabled() to authenticated;

create or replace function public.admin_set_cash_wagers_enabled(p_enabled boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $
begin
  if auth.uid() is null or not public.is_vypr_admin() then
    raise exception 'Administrator permission required.';
  end if;
  update public.vypr_cash_wager_settings
  set enabled=p_enabled,updated_by=auth.uid(),updated_at=now()
  where singleton=true;
  return true;
end;
$;
revoke all on function public.admin_set_cash_wagers_enabled(boolean) from public, anon;
grant execute on function public.admin_set_cash_wagers_enabled(boolean) to authenticated;

alter table public.vypr_cash_wagers enable row level security;
drop policy if exists "Players view own cash wagers" on public.vypr_cash_wagers;
create policy "Players view own cash wagers"
  on public.vypr_cash_wagers for select to authenticated
  using (challenger_id = (select auth.uid())
      or challenged_player_id = (select auth.uid())
      or public.is_vypr_admin());
revoke insert, update, delete on public.vypr_cash_wagers from anon, authenticated;
grant select on public.vypr_cash_wagers to authenticated;
grant all on public.vypr_cash_wagers to service_role;

create table if not exists public.vypr_wallet_disputes (
  stripe_dispute_id text primary key,
  wallet_transaction_id uuid references public.vypr_wallet_transactions(id) on delete set null,
  user_id uuid references public.profiles(id) on delete set null,
  amount_cents bigint not null check (amount_cents > 0),
  status text not null,
  reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.vypr_wallet_disputes enable row level security;
drop policy if exists "Players view own wallet disputes" on public.vypr_wallet_disputes;
create policy "Players view own wallet disputes"
  on public.vypr_wallet_disputes for select to authenticated
  using (user_id = (select auth.uid()) or public.is_vypr_admin());
revoke insert, update, delete on public.vypr_wallet_disputes from anon, authenticated;
grant select on public.vypr_wallet_disputes to authenticated;
grant all on public.vypr_wallet_disputes to service_role;

create table if not exists public.vypr_cash_stripe_events (
  event_id text primary key,
  event_type text not null,
  livemode boolean not null,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  last_error text
);
alter table public.vypr_cash_stripe_events enable row level security;
revoke all on public.vypr_cash_stripe_events from public, anon, authenticated;
grant all on public.vypr_cash_stripe_events to service_role;

-- Deposits are credited only by the signed Stripe webhook after Checkout reports paid.
create or replace function public.vypr_wallet_credit_deposit(
  p_wallet_transaction_id uuid,
  p_checkout_session_id text,
  p_payment_intent_id text
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare v_tx public.vypr_wallet_transactions%rowtype;
begin
  select * into v_tx
  from public.vypr_wallet_transactions
  where id = p_wallet_transaction_id
  for update;

  if not found then raise exception 'Wallet deposit transaction not found.'; end if;
  if v_tx.transaction_type <> 'deposit' or v_tx.provider <> 'stripe' then
    raise exception 'Transaction is not a Stripe wallet deposit.';
  end if;
  if v_tx.provider_reference is distinct from p_checkout_session_id then
    raise exception 'Checkout session does not match the pending deposit.';
  end if;
  if v_tx.status = 'posted' then return true; end if;
  if v_tx.status <> 'pending' then raise exception 'Deposit is not pending.'; end if;
  if p_payment_intent_id is null or length(p_payment_intent_id) < 8 then
    raise exception 'Stripe payment intent is missing.';
  end if;

  insert into public.vypr_wallet_accounts(user_id)
  values (v_tx.user_id) on conflict (user_id) do nothing;

  update public.vypr_wallet_accounts
  set available_balance_cents = available_balance_cents + v_tx.amount_cents,
      updated_at = now()
  where user_id = v_tx.user_id;

  update public.vypr_wallet_transactions
  set status = 'posted',
      stripe_payment_intent_id = p_payment_intent_id,
      metadata = metadata || jsonb_build_object(
        'stripe_checkout_session_id', p_checkout_session_id,
        'stripe_payment_intent_id', p_payment_intent_id,
        'credited_at', now()
      )
  where id = p_wallet_transaction_id;

  return true;
end;
$$;
revoke all on function public.vypr_wallet_credit_deposit(uuid,text,text) from public, anon, authenticated;
grant execute on function public.vypr_wallet_credit_deposit(uuid,text,text) to service_role;

create or replace function public.vypr_wallet_fail_deposit(
  p_wallet_transaction_id uuid,
  p_checkout_session_id text,
  p_reason text default null
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare v_tx public.vypr_wallet_transactions%rowtype;
begin
  select * into v_tx from public.vypr_wallet_transactions
  where id = p_wallet_transaction_id for update;
  if not found then return false; end if;
  if v_tx.transaction_type <> 'deposit' or v_tx.provider_reference is distinct from p_checkout_session_id then
    raise exception 'Deposit reference mismatch.';
  end if;
  if v_tx.status = 'failed' then return true; end if;
  if v_tx.status <> 'pending' then return false; end if;
  update public.vypr_wallet_transactions
  set status = 'failed',
      metadata = metadata || jsonb_build_object('failure_reason', coalesce(p_reason,'payment_not_completed'))
  where id = p_wallet_transaction_id;
  return true;
end;
$$;
revoke all on function public.vypr_wallet_fail_deposit(uuid,text,text) from public, anon, authenticated;
grant execute on function public.vypr_wallet_fail_deposit(uuid,text,text) to service_role;

-- Wallet balance changes are atomic and only these server-side functions can mutate cash balances.
create or replace function public.vypr_wallet_reserve_withdrawal(
  p_user_id uuid,
  p_amount_cents bigint,
  p_idempotency_key text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_account public.vypr_wallet_accounts%rowtype; v_tx_id uuid; v_pending_amount bigint;
begin
  if p_user_id is null or p_amount_cents <= 0 or p_idempotency_key is null then
    raise exception 'Invalid withdrawal request.';
  end if;

  select id into v_tx_id from public.vypr_wallet_transactions
  where idempotency_key = p_idempotency_key;
  if v_tx_id is not null then return v_tx_id; end if;

  select * into v_account from public.vypr_wallet_accounts
  where user_id = p_user_id for update;
  if not found then raise exception 'Wallet account not found.'; end if;
  if v_account.kyc_status <> 'verified' or not v_account.withdrawals_enabled then
    raise exception 'Complete payout verification before withdrawing.';
  end if;
  if v_account.risk_status <> 'clear' or v_account.debt_balance_cents > 0 then
    raise exception 'Withdrawals are paused while your wallet is under review.';
  end if;

  -- Reuse the same held ledger row after an uncertain Stripe response.
  -- This ensures a retry with a fresh browser request key cannot create a second transfer.
  select id,amount_cents into v_tx_id,v_pending_amount
  from public.vypr_wallet_transactions
  where user_id=p_user_id and transaction_type='withdrawal' and status='held'
  for update;
  if v_tx_id is not null then
    if abs(v_pending_amount) <> p_amount_cents then
      raise exception 'A previous withdrawal is still being reconciled.';
    end if;
    return v_tx_id;
  end if;

  if v_account.available_balance_cents < p_amount_cents then
    raise exception 'Insufficient available wallet balance.';
  end if;

  update public.vypr_wallet_accounts
  set available_balance_cents = available_balance_cents - p_amount_cents,
      held_balance_cents = held_balance_cents + p_amount_cents,
      updated_at = now()
  where user_id = p_user_id;

  insert into public.vypr_wallet_transactions(
    user_id, transaction_type, amount_cents, status, provider,
    idempotency_key, description, metadata
  ) values (
    p_user_id, 'withdrawal', -p_amount_cents, 'held', 'stripe',
    p_idempotency_key, 'VYPR Wallet withdrawal to connected Stripe account',
    jsonb_build_object('withdrawal_requested_at', now())
  ) returning id into v_tx_id;

  return v_tx_id;
end;
$$;
revoke all on function public.vypr_wallet_reserve_withdrawal(uuid,bigint,text) from public, anon, authenticated;
grant execute on function public.vypr_wallet_reserve_withdrawal(uuid,bigint,text) to service_role;

create or replace function public.vypr_wallet_complete_withdrawal(
  p_wallet_transaction_id uuid,
  p_stripe_transfer_id text
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare v_tx public.vypr_wallet_transactions%rowtype; v_amount bigint;
begin
  select * into v_tx from public.vypr_wallet_transactions
  where id = p_wallet_transaction_id for update;
  if not found then raise exception 'Withdrawal transaction not found.'; end if;
  if v_tx.transaction_type <> 'withdrawal' or v_tx.provider <> 'stripe' then
    raise exception 'Not a Stripe withdrawal.';
  end if;
  if v_tx.status = 'posted' then return true; end if;
  if v_tx.status <> 'held' then raise exception 'Withdrawal is not held.'; end if;
  if p_stripe_transfer_id is null then raise exception 'Stripe transfer ID is required.'; end if;
  v_amount := abs(v_tx.amount_cents);

  update public.vypr_wallet_accounts
  set held_balance_cents = held_balance_cents - v_amount,
      updated_at = now()
  where user_id = v_tx.user_id and held_balance_cents >= v_amount;
  if not found then raise exception 'Held wallet balance does not match withdrawal.'; end if;

  update public.vypr_wallet_transactions
  set status = 'posted',
      provider_reference = p_stripe_transfer_id,
      metadata = metadata || jsonb_build_object('stripe_transfer_id',p_stripe_transfer_id,'completed_at',now())
  where id = p_wallet_transaction_id;
  return true;
end;
$$;
revoke all on function public.vypr_wallet_complete_withdrawal(uuid,text) from public, anon, authenticated;
grant execute on function public.vypr_wallet_complete_withdrawal(uuid,text) to service_role;

create or replace function public.vypr_wallet_fail_withdrawal(
  p_wallet_transaction_id uuid,
  p_reason text default null
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare v_tx public.vypr_wallet_transactions%rowtype; v_amount bigint;
begin
  select * into v_tx from public.vypr_wallet_transactions
  where id = p_wallet_transaction_id for update;
  if not found then return false; end if;
  if v_tx.status = 'failed' then return true; end if;
  if v_tx.transaction_type <> 'withdrawal' or v_tx.status <> 'held' then return false; end if;
  v_amount := abs(v_tx.amount_cents);

  update public.vypr_wallet_accounts
  set held_balance_cents = held_balance_cents - v_amount,
      available_balance_cents = available_balance_cents + v_amount,
      updated_at = now()
  where user_id = v_tx.user_id and held_balance_cents >= v_amount;
  if not found then raise exception 'Held wallet balance does not match withdrawal.'; end if;

  update public.vypr_wallet_transactions
  set status = 'failed',
      metadata = metadata || jsonb_build_object('failure_reason',coalesce(p_reason,'transfer_failed'))
  where id = p_wallet_transaction_id;
  return true;
end;
$$;
revoke all on function public.vypr_wallet_fail_withdrawal(uuid,text) from public, anon, authenticated;
grant execute on function public.vypr_wallet_fail_withdrawal(uuid,text) to service_role;

-- 1v1 and team-vs-team cash challenges share wallet-first funding and settlement.
create or replace function public.create_cash_private_challenge(
  p_challenged_player_id uuid,
  p_game_title text,
  p_game_mode text default null,
  p_cash_wager_cents integer default 0,
  p_rules text default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_challenge_id uuid; v_account public.vypr_wallet_accounts%rowtype;
begin
  if auth.uid() is null then raise exception 'You must be logged in.'; end if;
  if not public.get_cash_wagers_enabled() then raise exception 'Cash wagers are not enabled right now.'; end if;
  if p_challenged_player_id is null or p_challenged_player_id = auth.uid() then
    raise exception 'Choose another VYPR player.';
  end if;
  if p_cash_wager_cents is null or p_cash_wager_cents < 1 or p_cash_wager_cents > 5000 then
    raise exception 'Cash wagers must be between $0.01 and $50.00 per player.';
  end if;
  if p_game_title is null or length(btrim(p_game_title)) = 0 then
    raise exception 'A game title is required.';
  end if;
  if not exists(select 1 from public.profiles where id = p_challenged_player_id) then
    raise exception 'Opponent not found.';
  end if;

  insert into public.vypr_wallet_accounts(user_id)
  values (auth.uid()) on conflict (user_id) do nothing;
  select * into v_account from public.vypr_wallet_accounts
  where user_id = auth.uid() for update;
  if v_account.available_balance_cents < p_cash_wager_cents then
    raise exception 'Not enough available VYPR Wallet funds. Add money to your wallet first.';
  end if;
  if v_account.risk_status <> 'clear' or v_account.debt_balance_cents > 0 then
    raise exception 'Cash wagering is paused for this wallet. Contact VYPR support.';
  end if;

  insert into public.private_challenges(
    challenger_id, challenged_player_id, game_title, game_mode, match_format,
    wager_points, wager_type, cash_wager_cents, status, rules
  ) values (
    auth.uid(), p_challenged_player_id, btrim(p_game_title), nullif(btrim(p_game_mode),''),
    '1v1', 0, 'cash', p_cash_wager_cents, 'pending', nullif(btrim(p_rules),'')
  ) returning id into v_challenge_id;

  update public.vypr_wallet_accounts
  set available_balance_cents = available_balance_cents - p_cash_wager_cents,
      held_balance_cents = held_balance_cents + p_cash_wager_cents,
      updated_at = now()
  where user_id = auth.uid();

  insert into public.vypr_wallet_transactions(
    user_id, transaction_type, amount_cents, status, provider, provider_reference,
    idempotency_key, description, metadata
  ) values (
    auth.uid(), 'wager_hold', -p_cash_wager_cents, 'held', 'vypr', v_challenge_id::text,
    'cash-wager:'||v_challenge_id::text||':'||auth.uid()::text,
    'Cash wager held for private challenge',
    jsonb_build_object('challenge_id',v_challenge_id,'side','challenger')
  );

  insert into public.vypr_cash_wagers(
    challenge_id, challenger_id, challenged_player_id, stake_cents,
    gross_pot_cents, status
  ) values (
    v_challenge_id, auth.uid(), p_challenged_player_id, p_cash_wager_cents,
    p_cash_wager_cents * 2, 'pending_acceptance'
  );

  return v_challenge_id;
end;
$$;
revoke all on function public.create_cash_private_challenge(uuid,text,text,integer,text) from public, anon;
grant execute on function public.create_cash_private_challenge(uuid,text,text,integer,text) to authenticated;

-- Team cash wagers use the same per-player $50 maximum as 1v1.
-- Each active member funds their own stake. The winning roster splits the net
-- winner pool evenly; leftover cents go to the first player IDs in stable order.
create or replace function public.create_cash_vypr_team_challenge(
  p_challenger_team_id uuid,
  p_challenged_team_id uuid,
  p_game_title text,
  p_game_mode text default null,
  p_cash_wager_cents integer default 0,
  p_rules text default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $
declare
  v_challenge_id uuid;
  v_opponent_captain uuid;
  v_team_size integer;
  v_ready integer;
  v_updated integer;
begin
  if auth.uid() is null then raise exception 'You must be logged in.'; end if;
  if not public.get_cash_wagers_enabled() then raise exception 'Cash wagers are not enabled right now.'; end if;
  if p_challenger_team_id is null or p_challenged_team_id is null
     or p_challenger_team_id = p_challenged_team_id then
    raise exception 'Choose two different teams.';
  end if;
  if p_cash_wager_cents is null or p_cash_wager_cents < 1 or p_cash_wager_cents > 5000 then
    raise exception 'Cash wagers must be between $0.01 and $50.00 per player.';
  end if;
  if p_game_title is null or length(btrim(p_game_title)) = 0 then
    raise exception 'A game title is required.';
  end if;
  if not exists(select 1 from public.teams where id=p_challenger_team_id and captain_id=auth.uid()) then
    raise exception 'Only your team captain can send a team cash challenge.';
  end if;
  select captain_id into v_opponent_captain from public.teams where id=p_challenged_team_id;
  if not found then raise exception 'The opposing team was not found.'; end if;
  if v_opponent_captain=auth.uid() then raise exception 'You cannot challenge your own team.'; end if;

  select count(*) into v_team_size from public.team_members
  where team_id=p_challenger_team_id and status='active';
  if v_team_size < 1 then raise exception 'Your team needs an active roster.'; end if;
  if v_team_size <> (select count(*) from public.team_members where team_id=p_challenged_team_id and status='active') then
    raise exception 'Cash team challenges require equal active roster sizes.';
  end if;

  insert into public.vypr_wallet_accounts(user_id)
  select tm.player_id from public.team_members tm
  where tm.status='active' and tm.team_id in (p_challenger_team_id,p_challenged_team_id)
  on conflict (user_id) do nothing;

  perform 1 from public.vypr_wallet_accounts a
  join public.team_members tm on tm.player_id=a.user_id
  where tm.team_id=p_challenger_team_id and tm.status='active'
  order by a.user_id for update of a;

  select count(*) into v_ready
  from public.team_members tm
  join public.vypr_wallet_accounts a on a.user_id=tm.player_id
  where tm.team_id=p_challenger_team_id and tm.status='active'
    and a.available_balance_cents >= p_cash_wager_cents
    and a.risk_status='clear' and a.debt_balance_cents=0;
  if v_ready <> v_team_size then
    raise exception 'Every member of your team needs at least the stake available in VYPR Wallet and a clear wallet status.';
  end if;

  insert into public.private_challenges(
    challenger_id, challenged_player_id, challenger_team_id, challenged_team_id,
    game_title, game_mode, match_format, wager_points, wager_type,
    cash_wager_cents, status, rules
  ) values (
    auth.uid(), v_opponent_captain, p_challenger_team_id, p_challenged_team_id,
    btrim(p_game_title), nullif(btrim(p_game_mode),''), 'team_vs_team', 0, 'cash',
    p_cash_wager_cents, 'pending', nullif(btrim(p_rules),'')
  ) returning id into v_challenge_id;

  insert into public.vypr_cash_wagers(
    challenge_id, challenger_id, challenged_player_id, stake_cents,
    gross_pot_cents, status
  ) values (
    v_challenge_id, auth.uid(), v_opponent_captain, p_cash_wager_cents,
    p_cash_wager_cents * v_team_size * 2, 'pending_acceptance'
  );

  insert into public.vypr_cash_wager_roster(challenge_id,team_id,player_id,side,stake_cents)
  select v_challenge_id,tm.team_id,tm.player_id,
    case when tm.team_id=p_challenger_team_id then 'challenger' else 'challenged' end,
    p_cash_wager_cents
  from public.team_members tm
  where tm.status='active' and tm.team_id in (p_challenger_team_id,p_challenged_team_id);

  update public.vypr_wallet_accounts a
  set available_balance_cents=a.available_balance_cents-p_cash_wager_cents,
      held_balance_cents=a.held_balance_cents+p_cash_wager_cents,
      updated_at=now()
  from public.team_members tm
  where tm.team_id=p_challenger_team_id and tm.status='active'
    and tm.player_id=a.user_id and a.available_balance_cents>=p_cash_wager_cents;
  get diagnostics v_updated=row_count;
  if v_updated <> v_team_size then raise exception 'Could not reserve every challenger team member stake.'; end if;

  insert into public.vypr_wallet_transactions(
    user_id,transaction_type,amount_cents,status,provider,provider_reference,
    idempotency_key,description,metadata
  )
  select tm.player_id,'wager_hold',-p_cash_wager_cents,'held','vypr',v_challenge_id::text,
    'cash-wager:'||v_challenge_id::text||':'||tm.player_id::text,
    'Cash wager held for team challenge',
    jsonb_build_object('challenge_id',v_challenge_id,'side','challenger','team_id',p_challenger_team_id)
  from public.team_members tm
  where tm.team_id=p_challenger_team_id and tm.status='active';

  return v_challenge_id;
end;
$;
revoke all on function public.create_cash_vypr_team_challenge(uuid,uuid,text,text,integer,text) from public, anon;
grant execute on function public.create_cash_vypr_team_challenge(uuid,uuid,text,text,integer,text) to authenticated;

create or replace function public.accept_cash_team_private_challenge(p_challenge_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $
declare
  c public.private_challenges%rowtype;
  w public.vypr_cash_wagers%rowtype;
  v_team_size integer;
  v_current_size integer;
  v_ready integer;
  v_updated integer;
begin
  if auth.uid() is null then raise exception 'You must be logged in.'; end if;
  if not public.get_cash_wagers_enabled() then raise exception 'Cash wagers are not enabled right now.'; end if;
  select * into c from public.private_challenges where id=p_challenge_id for update;
  if not found then raise exception 'Challenge not found.'; end if;
  if c.wager_type<>'cash' or c.match_format<>'team_vs_team' then raise exception 'Not a team cash challenge.'; end if;
  if c.challenged_player_id is distinct from auth.uid() then raise exception 'Only the opposing team captain can accept.'; end if;
  if c.status<>'pending' then raise exception 'This challenge is no longer available.'; end if;
  select * into w from public.vypr_cash_wagers where challenge_id=p_challenge_id for update;
  if not found or w.status<>'pending_acceptance' then raise exception 'Cash wager is not available.'; end if;

  select count(*) into v_team_size from public.vypr_cash_wager_roster
  where challenge_id=p_challenge_id and side='challenged';
  select count(*) into v_current_size from public.team_members
  where team_id=c.challenged_team_id and status='active';
  if v_team_size<1 or v_current_size<>v_team_size
     or exists (
       select 1 from public.team_members tm
       where tm.team_id=c.challenged_team_id and tm.status='active'
         and not exists(select 1 from public.vypr_cash_wager_roster r
           where r.challenge_id=p_challenge_id and r.player_id=tm.player_id and r.side='challenged')
     )
     or exists (
       select 1 from public.vypr_cash_wager_roster r
       where r.challenge_id=p_challenge_id and r.side='challenged'
         and not exists(select 1 from public.team_members tm
           where tm.team_id=c.challenged_team_id and tm.player_id=r.player_id and tm.status='active')
     ) then
    raise exception 'Your active team roster changed after the challenge was sent. Ask the challenger to resend it.';
  end if;

  perform 1 from public.vypr_wallet_accounts a
  join public.vypr_cash_wager_roster r on r.player_id=a.user_id
  where r.challenge_id=p_challenge_id and r.side='challenged'
  order by a.user_id for update of a;

  select count(*) into v_ready
  from public.vypr_cash_wager_roster r
  join public.vypr_wallet_accounts a on a.user_id=r.player_id
  where r.challenge_id=p_challenge_id and r.side='challenged'
    and a.available_balance_cents>=r.stake_cents
    and a.risk_status='clear' and a.debt_balance_cents=0;
  if v_ready<>v_team_size then
    raise exception 'Every active player on your team needs enough available VYPR Wallet funds and a clear wallet status.';
  end if;

  update public.vypr_wallet_accounts a
  set available_balance_cents=a.available_balance_cents-r.stake_cents,
      held_balance_cents=a.held_balance_cents+r.stake_cents,
      updated_at=now()
  from public.vypr_cash_wager_roster r
  where r.challenge_id=p_challenge_id and r.side='challenged'
    and r.player_id=a.user_id and a.available_balance_cents>=r.stake_cents;
  get diagnostics v_updated=row_count;
  if v_updated<>v_team_size then raise exception 'Could not reserve every opposing team member stake.'; end if;

  insert into public.vypr_wallet_transactions(
    user_id,transaction_type,amount_cents,status,provider,provider_reference,
    idempotency_key,description,metadata
  )
  select r.player_id,'wager_hold',-r.stake_cents,'held','vypr',p_challenge_id::text,
    'cash-wager:'||p_challenge_id::text||':'||r.player_id::text,
    'Cash wager held for accepted team challenge',
    jsonb_build_object('challenge_id',p_challenge_id,'side','challenged','team_id',r.team_id)
  from public.vypr_cash_wager_roster r
  where r.challenge_id=p_challenge_id and r.side='challenged';

  update public.vypr_cash_wagers set status='active' where challenge_id=p_challenge_id;
  update public.private_challenges set status='accepted',accepted_at=now() where id=p_challenge_id;
  return true;
end;
$;
revoke all on function public.accept_cash_team_private_challenge(uuid) from public, anon;
grant execute on function public.accept_cash_team_private_challenge(uuid) to authenticated;

create or replace function public.decline_cash_team_private_challenge(p_challenge_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $
declare
  c public.private_challenges%rowtype;
  t record;
begin
  if auth.uid() is null then raise exception 'You must be logged in.'; end if;
  select * into c from public.private_challenges where id=p_challenge_id for update;
  if not found or c.wager_type<>'cash' or c.match_format<>'team_vs_team'
     or c.challenged_player_id is distinct from auth.uid() or c.status<>'pending' then
    raise exception 'This team cash challenge cannot be declined.';
  end if;
  for t in
    select * from public.vypr_wallet_transactions
    where provider_reference=p_challenge_id::text and transaction_type='wager_hold'
      and status='held'
    order by user_id for update
  loop
    update public.vypr_wallet_accounts
    set held_balance_cents=held_balance_cents-abs(t.amount_cents),
        available_balance_cents=available_balance_cents+abs(t.amount_cents),
        updated_at=now()
    where user_id=t.user_id and held_balance_cents>=abs(t.amount_cents);
    if not found then raise exception 'A team wallet hold could not be verified; support review required.'; end if;
    update public.vypr_wallet_transactions set status='reversed' where id=t.id;
    insert into public.vypr_wallet_transactions(
      user_id,transaction_type,amount_cents,status,provider,provider_reference,
      idempotency_key,description,metadata
    ) values (
      t.user_id,'refund',abs(t.amount_cents),'posted','vypr',p_challenge_id::text,
      'cash-wager-decline-refund:'||p_challenge_id::text||':'||t.user_id::text,
      'Team cash wager refunded after challenge decline',
      jsonb_build_object('challenge_id',p_challenge_id)
    );
  end loop;
  update public.vypr_cash_wagers set status='refunded' where challenge_id=p_challenge_id;
  update public.private_challenges set status='declined' where id=p_challenge_id;
  return true;
end;
$;
revoke all on function public.decline_cash_team_private_challenge(uuid) from public, anon;
grant execute on function public.decline_cash_team_private_challenge(uuid) to authenticated;

create or replace function public.accept_cash_private_challenge(p_challenge_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare c public.private_challenges%rowtype; w public.vypr_cash_wagers%rowtype; a public.vypr_wallet_accounts%rowtype;
begin
  if auth.uid() is null then raise exception 'You must be logged in.'; end if;
  if not public.get_cash_wagers_enabled() then raise exception 'Cash wagers are not enabled right now.'; end if;
  select * into c from public.private_challenges where id=p_challenge_id for update;
  if not found then raise exception 'Challenge not found.'; end if;
  if c.match_format='team_vs_team' then
    return public.accept_cash_team_private_challenge(p_challenge_id);
  end if;
  if c.wager_type <> 'cash' or c.match_format not in ('1v1','team_vs_team') then raise exception 'Not a supported cash challenge.'; end if;
  if c.challenged_player_id is distinct from auth.uid() then raise exception 'You are not the invited opponent.'; end if;
  if c.status <> 'pending' then raise exception 'This challenge is no longer available.'; end if;
  select * into w from public.vypr_cash_wagers where challenge_id=p_challenge_id for update;
  if not found or w.status <> 'pending_acceptance' then raise exception 'Cash wager is not available.'; end if;

  insert into public.vypr_wallet_accounts(user_id)
  values (auth.uid()) on conflict (user_id) do nothing;
  select * into a from public.vypr_wallet_accounts where user_id=auth.uid() for update;
  if a.available_balance_cents < w.stake_cents then
    raise exception 'Not enough available VYPR Wallet funds. Add money to your wallet first.';
  end if;
  if a.risk_status <> 'clear' or a.debt_balance_cents > 0 then
    raise exception 'Cash wagering is paused for this wallet. Contact VYPR support.';
  end if;

  update public.vypr_wallet_accounts
  set available_balance_cents=available_balance_cents-w.stake_cents,
      held_balance_cents=held_balance_cents+w.stake_cents, updated_at=now()
  where user_id=auth.uid();

  insert into public.vypr_wallet_transactions(
    user_id,transaction_type,amount_cents,status,provider,provider_reference,
    idempotency_key,description,metadata
  ) values (
    auth.uid(),'wager_hold',-w.stake_cents,'held','vypr',p_challenge_id::text,
    'cash-wager:'||p_challenge_id::text||':'||auth.uid()::text,
    'Cash wager held for accepted private challenge',
    jsonb_build_object('challenge_id',p_challenge_id,'side','challenged')
  );

  update public.vypr_cash_wagers set status='active' where challenge_id=p_challenge_id;
  update public.private_challenges set status='accepted',accepted_at=now() where id=p_challenge_id;
  return true;
end;
$$;
revoke all on function public.accept_cash_private_challenge(uuid) from public, anon;
grant execute on function public.accept_cash_private_challenge(uuid) to authenticated;

create or replace function public.decline_cash_private_challenge(p_challenge_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare c public.private_challenges%rowtype; w public.vypr_cash_wagers%rowtype; t public.vypr_wallet_transactions%rowtype;
begin
  if auth.uid() is null then raise exception 'You must be logged in.'; end if;
  select * into c from public.private_challenges where id=p_challenge_id for update;
  if not found then raise exception 'Challenge not found.'; end if;
  if c.match_format='team_vs_team' then
    return public.decline_cash_team_private_challenge(p_challenge_id);
  end if;
  if c.wager_type <> 'cash' or c.challenged_player_id is distinct from auth.uid() or c.status <> 'pending' then
    raise exception 'This cash challenge cannot be declined.';
  end if;
  select * into w from public.vypr_cash_wagers where challenge_id=p_challenge_id for update;
  select * into t from public.vypr_wallet_transactions
  where provider_reference=p_challenge_id::text and transaction_type='wager_hold'
    and user_id=w.challenger_id and status='held' for update;
  if not found then raise exception 'The challenger hold could not be verified.'; end if;

  update public.vypr_wallet_accounts
  set held_balance_cents=held_balance_cents-w.stake_cents,
      available_balance_cents=available_balance_cents+w.stake_cents,updated_at=now()
  where user_id=w.challenger_id and held_balance_cents>=w.stake_cents;
  if not found then raise exception 'Wallet hold mismatch; support review required.'; end if;

  update public.vypr_wallet_transactions set status='reversed' where id=t.id;
  insert into public.vypr_wallet_transactions(
    user_id,transaction_type,amount_cents,status,provider,provider_reference,
    idempotency_key,description,metadata
  ) values (
    w.challenger_id,'refund',w.stake_cents,'posted','vypr',p_challenge_id::text,
    'cash-wager-decline-refund:'||p_challenge_id::text,
    'Cash wager refunded after challenge decline',
    jsonb_build_object('challenge_id',p_challenge_id)
  );
  update public.vypr_cash_wagers set status='refunded' where challenge_id=p_challenge_id;
  update public.private_challenges set status='declined' where id=p_challenge_id;
  return true;
end;
$$;
revoke all on function public.decline_cash_private_challenge(uuid) from public, anon;
grant execute on function public.decline_cash_private_challenge(uuid) to authenticated;

-- Internal settlement helper: never exposed through the Data API.
create or replace function private.settle_cash_wager_internal(
  p_challenge_id uuid,
  p_winner_id uuid,
  p_admin_override boolean default false,
  p_admin_reason text default null
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.private_challenges%rowtype;
  w public.vypr_cash_wagers%rowtype;
  v_report_count integer;
  v_side_count integer;
  v_agreed_count integer;
  v_reported text;
  v_hold_count integer;
  v_hold_users integer;
  v_gross integer;
  v_fee integer;
  v_pool integer;
  v_updated integer;
  v_team_id uuid;
  v_team_size integer;
  v_pool_per_player integer;
  v_remainder integer;
  v_index integer;
  v_member record;
begin
  if auth.uid() is null then raise exception 'You must be logged in.'; end if;
  select * into c from public.private_challenges where id=p_challenge_id for update;
  if not found then raise exception 'Challenge not found.'; end if;
  if c.wager_type <> 'cash' or c.match_format <> '1v1' then raise exception 'Not a supported cash challenge.'; end if;
  if p_admin_override then
    if not public.is_vypr_admin() then raise exception 'Administrator permission required.'; end if;
    if p_admin_reason is null or length(btrim(p_admin_reason)) < 5 then
      raise exception 'A meaningful administrator resolution reason is required.';
    end if;
  else
    if auth.uid() not in (c.challenger_id,c.challenged_player_id) then
      raise exception 'Only a challenge participant can confirm this result.';
    end if;
    if c.status <> 'awaiting_confirmation' then raise exception 'Challenge is not ready for settlement.'; end if;
  end if;
  if p_winner_id is null or p_winner_id not in (c.challenger_id,c.challenged_player_id) then
    raise exception 'Winner must be one of the two challenge players.';
  end if;

  select * into w from public.vypr_cash_wagers where challenge_id=p_challenge_id for update;
  if not found or w.status not in ('active','disputed') then
    raise exception 'Cash wager is not active or has already been resolved.';
  end if;

  if not p_admin_override then
    select count(*),count(distinct submitted_side),count(distinct reported_winner),min(reported_winner)
      into v_report_count,v_side_count,v_agreed_count,v_reported
    from public.challenge_reports where challenge_id=p_challenge_id;
    if v_report_count<>2 or v_side_count<>2 or v_agreed_count<>1 then
      raise exception 'Two matching result reports are required before payout.';
    end if;
    if (v_reported='challenger' and p_winner_id is distinct from c.challenger_id)
      or (v_reported='challenged' and p_winner_id is distinct from c.challenged_player_id) then
      raise exception 'Winner does not match both submitted reports.';
    end if;
  end if;

  if c.match_format='team_vs_team' then
    select count(*) into v_team_size from public.vypr_cash_wager_roster
    where challenge_id=p_challenge_id and side='challenger';
    if v_team_size<1 or v_team_size<>(select count(*) from public.vypr_cash_wager_roster
      where challenge_id=p_challenge_id and side='challenged') then
      raise exception 'The two team wager rosters do not match.';
    end if;
    select count(*),count(distinct user_id) into v_hold_count,v_hold_users
    from public.vypr_wallet_transactions
    where provider_reference=p_challenge_id::text
      and transaction_type='wager_hold' and status='held'
      and amount_cents=-w.stake_cents
      and user_id in (select player_id from public.vypr_cash_wager_roster where challenge_id=p_challenge_id);
    if v_hold_count<>v_team_size*2 or v_hold_users<>v_team_size*2 then
      raise exception 'Every player on both teams must have a verified wallet hold before payout.';
    end if;

    perform 1 from public.vypr_wallet_accounts
    where user_id in (select player_id from public.vypr_cash_wager_roster where challenge_id=p_challenge_id)
    order by user_id for update;
    update public.vypr_wallet_accounts
    set held_balance_cents=held_balance_cents-w.stake_cents,updated_at=now()
    where user_id in (select player_id from public.vypr_cash_wager_roster where challenge_id=p_challenge_id)
      and held_balance_cents>=w.stake_cents;
    get diagnostics v_updated=row_count;
    if v_updated<>v_team_size*2 then
      raise exception 'One or more team wallet holds do not match; administrator review required.';
    end if;

    update public.vypr_wallet_transactions
    set status='posted',metadata=metadata||jsonb_build_object('settled_at',now())
    where provider_reference=p_challenge_id::text and transaction_type='wager_hold' and status='held';

    v_gross:=w.stake_cents*v_team_size*2;
    v_fee:=floor((v_gross::numeric*500+5000)/10000)::integer;
    v_pool:=v_gross-v_fee;
    v_team_id:=case when p_winner_id=c.challenger_id then c.challenger_team_id else c.challenged_team_id end;
    v_pool_per_player:=floor(v_pool::numeric/v_team_size)::integer;
    v_remainder:=mod(v_pool,v_team_size);
    v_index:=0;

    for v_member in
      select player_id from public.vypr_cash_wager_roster
      where challenge_id=p_challenge_id and team_id=v_team_id
      order by player_id
    loop
      v_index:=v_index+1;
      update public.vypr_wallet_accounts
      set available_balance_cents=available_balance_cents+v_pool_per_player+
        case when v_index<=v_remainder then 1 else 0 end,
        updated_at=now()
      where user_id=v_member.player_id;
      insert into public.vypr_wallet_transactions(
        user_id,transaction_type,amount_cents,status,provider,provider_reference,
        idempotency_key,description,metadata
      ) values (
        v_member.player_id,'prize',v_pool_per_player+case when v_index<=v_remainder then 1 else 0 end,
        'posted','vypr',p_challenge_id::text,
        'cash-wager-prize:'||p_challenge_id::text||':'||v_member.player_id::text,
        'VYPR team cash wager winnings (after 5% platform fee)',
        jsonb_build_object('challenge_id',p_challenge_id,'team_id',v_team_id,
          'gross_pot_cents',v_gross,'platform_fee_cents',v_fee,'winner_pool_cents',v_pool,
          'split_team_size',v_team_size)
      );
    end loop;

    update public.vypr_cash_wagers
    set gross_pot_cents=v_gross,platform_fee_cents=v_fee,winner_pool_cents=v_pool,
      status='settled',winner_id=p_winner_id,settled_at=now()
    where challenge_id=p_challenge_id;
    update public.private_challenges set status='completed',completed_at=now() where id=p_challenge_id;
    if p_admin_override then
      insert into public.vypr_admin_actions(admin_id,challenge_id,action,reason,details)
      values(auth.uid(),p_challenge_id,'cash_challenge_'||case when c.status='disputed' then 'dispute_resolved' else 'resolved' end,
        btrim(p_admin_reason),jsonb_build_object('winner_id',p_winner_id,'winner_team_id',v_team_id,
        'gross_pot_cents',v_gross,'platform_fee_cents',v_fee,'winner_pool_cents',v_pool,
        'split_team_size',v_team_size));
    end if;
    return true;
  end if;

  select count(*),count(distinct user_id) into v_hold_count,v_hold_users
  from public.vypr_wallet_transactions
  where provider_reference=p_challenge_id::text
    and transaction_type='wager_hold' and status='held'
    and amount_cents = -w.stake_cents
    and user_id in (c.challenger_id,c.challenged_player_id);
  if v_hold_count <> 2 or v_hold_users <> 2 then raise exception 'Both funded wallet holds must be verified before payout.'; end if;

  -- Lock both player wallets in deterministic order before changing balances.
  perform 1 from public.vypr_wallet_accounts
  where user_id in (c.challenger_id,c.challenged_player_id)
  order by user_id for update;

  update public.vypr_wallet_accounts
  set held_balance_cents=held_balance_cents-w.stake_cents,updated_at=now()
  where user_id in (c.challenger_id,c.challenged_player_id)
    and held_balance_cents>=w.stake_cents;
  get diagnostics v_updated = row_count;
  if v_updated <> 2 then
    raise exception 'Wallet hold mismatch; administrator review required.';
  end if;

  update public.vypr_wallet_transactions
  set status='posted',metadata=metadata||jsonb_build_object('settled_at',now())
  where provider_reference=p_challenge_id::text and transaction_type='wager_hold' and status='held';

  v_gross := w.stake_cents * 2;
  v_fee := floor((v_gross::numeric * 500 + 5000) / 10000)::integer;
  v_pool := v_gross - v_fee;

  update public.vypr_wallet_accounts
  set available_balance_cents=available_balance_cents+v_pool,updated_at=now()
  where user_id=p_winner_id;

  insert into public.vypr_wallet_transactions(
    user_id,transaction_type,amount_cents,status,provider,provider_reference,
    idempotency_key,description,metadata
  ) values (
    p_winner_id,'prize',v_pool,'posted','vypr',p_challenge_id::text,
    'cash-wager-prize:'||p_challenge_id::text,
    'VYPR cash wager winnings (after 5% platform fee)',
    jsonb_build_object('challenge_id',p_challenge_id,'gross_pot_cents',v_gross,
      'platform_fee_cents',v_fee,'winner_pool_cents',v_pool)
  );

  update public.vypr_cash_wagers
  set gross_pot_cents=v_gross,platform_fee_cents=v_fee,winner_pool_cents=v_pool,
      status='settled',winner_id=p_winner_id,settled_at=now()
  where challenge_id=p_challenge_id;
  update public.private_challenges set status='completed',completed_at=now() where id=p_challenge_id;

  if p_admin_override then
    insert into public.vypr_admin_actions(admin_id,challenge_id,action,reason,details)
    values(auth.uid(),p_challenge_id,'cash_challenge_'||case when c.status='disputed' then 'dispute_resolved' else 'resolved' end,
      btrim(p_admin_reason),jsonb_build_object('winner_id',p_winner_id,'gross_pot_cents',v_gross,
      'platform_fee_cents',v_fee,'winner_pool_cents',v_pool));
  end if;
  return true;
end;
$$;
revoke all on function private.settle_cash_wager_internal(uuid,uuid,boolean,text) from public, anon, authenticated;

create or replace function public.settle_cash_private_challenge(p_challenge_id uuid,p_winner_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  return private.settle_cash_wager_internal(p_challenge_id,p_winner_id,false,null);
end;
$$;
revoke all on function public.settle_cash_private_challenge(uuid,uuid) from public, anon;
grant execute on function public.settle_cash_private_challenge(uuid,uuid) to authenticated;

create or replace function public.admin_resolve_cash_challenge(
  p_challenge_id uuid,p_resolution text,p_reason text
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare c public.private_challenges%rowtype; w public.vypr_cash_wagers%rowtype; t record;
begin
  if auth.uid() is null or not public.is_vypr_admin() then raise exception 'Administrator permission required.'; end if;
  if p_reason is null or length(btrim(p_reason)) < 5 then raise exception 'A meaningful resolution reason is required.'; end if;
  if p_resolution not in ('challenger','challenged','void') then raise exception 'Invalid resolution.'; end if;
  select * into c from public.private_challenges where id=p_challenge_id for update;
  if not found or c.wager_type <> 'cash' then raise exception 'Cash challenge not found.'; end if;
  select * into w from public.vypr_cash_wagers where challenge_id=p_challenge_id for update;
  if not found or w.status in ('settled','refunded') then raise exception 'Cash wager already resolved.'; end if;

  if p_resolution = 'void' then
    for t in select * from public.vypr_wallet_transactions
      where provider_reference=p_challenge_id::text and transaction_type='wager_hold' and status='held'
      order by user_id for update
    loop
      update public.vypr_wallet_accounts
      set held_balance_cents=held_balance_cents-abs(t.amount_cents),
          available_balance_cents=available_balance_cents+abs(t.amount_cents),updated_at=now()
      where user_id=t.user_id and held_balance_cents>=abs(t.amount_cents);
      if not found then raise exception 'Wallet hold mismatch; manual review required.'; end if;
      update public.vypr_wallet_transactions set status='reversed' where id=t.id;
      insert into public.vypr_wallet_transactions(
        user_id,transaction_type,amount_cents,status,provider,provider_reference,
        idempotency_key,description,metadata
      ) values (
        t.user_id,'refund',abs(t.amount_cents),'posted','vypr',p_challenge_id::text,
        'cash-wager-admin-refund:'||p_challenge_id::text||':'||t.user_id::text,
        'Cash wager refunded by VYPR administrator',
        jsonb_build_object('challenge_id',p_challenge_id,'admin_reason',btrim(p_reason))
      );
    end loop;
    update public.vypr_cash_wagers set status='refunded',settled_at=now() where challenge_id=p_challenge_id;
    update public.private_challenges set status='cancelled',completed_at=now() where id=p_challenge_id;
    insert into public.vypr_admin_actions(admin_id,challenge_id,action,reason,details)
    values(auth.uid(),p_challenge_id,'cash_challenge_void',btrim(p_reason),jsonb_build_object('previous_status',c.status));
    return true;
  end if;

  return private.settle_cash_wager_internal(
    p_challenge_id,
    case when p_resolution='challenger' then c.challenger_id else c.challenged_player_id end,
    true,
    p_reason
  );
end;
$$;
revoke all on function public.admin_resolve_cash_challenge(uuid,text,text) from public, anon;
grant execute on function public.admin_resolve_cash_challenge(uuid,text,text) to authenticated;

create or replace function public.vypr_wallet_record_dispute(
  p_stripe_dispute_id text,
  p_payment_intent_id text,
  p_amount_cents bigint,
  p_status text,
  p_reason text default null
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tx public.vypr_wallet_transactions%rowtype;
  v_inserted integer;
begin
  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'Dispute/refund amount must be positive.';
  end if;
  select * into v_tx from public.vypr_wallet_transactions
  where stripe_payment_intent_id=p_payment_intent_id and transaction_type='deposit'
  for update;
  if not found then return false; end if;

  insert into public.vypr_wallet_disputes(
    stripe_dispute_id,wallet_transaction_id,user_id,amount_cents,status,reason
  ) values (
    p_stripe_dispute_id,v_tx.id,v_tx.user_id,p_amount_cents,p_status,p_reason
  )
  on conflict (stripe_dispute_id) do nothing;
  get diagnostics v_inserted = row_count;

  if v_inserted > 0 then
    -- Offset available funds first, then record the remaining platform exposure as player debt.
    update public.vypr_wallet_accounts
    set debt_balance_cents = debt_balance_cents + greatest(p_amount_cents - available_balance_cents, 0),
        available_balance_cents = greatest(available_balance_cents - p_amount_cents, 0),
        risk_status = 'restricted',
        withdrawals_enabled = false,
        updated_at = now()
    where user_id=v_tx.user_id;
  else
    update public.vypr_wallet_disputes
    set status=p_status,reason=p_reason,updated_at=now()
    where stripe_dispute_id=p_stripe_dispute_id;
    update public.vypr_wallet_accounts
    set risk_status='restricted',withdrawals_enabled=false,updated_at=now()
    where user_id=v_tx.user_id;
  end if;
  return true;
end;
$$;
revoke all on function public.vypr_wallet_record_dispute(text,text,bigint,text,text) from public, anon, authenticated;
grant execute on function public.vypr_wallet_record_dispute(text,text,bigint,text,text) to service_role;

comment on table public.vypr_cash_wagers is
  'Wallet-funded 1v1 cash wager ledger. Team cash wagering is intentionally excluded until per-member payout splits are implemented.';
comment on column public.vypr_wallet_transactions.stripe_fee_cents is
  'Actual Stripe processing fee from the Stripe balance transaction; never estimated or charged to the player wallet.';
comment on column public.vypr_wallet_transactions.stripe_balance_transaction_id is
  'Stripe balance transaction ID used to reconcile actual processing fees.';

comment on column public.vypr_wallet_accounts.debt_balance_cents is
  'Platform-tracked player debt from disputes/chargebacks; withdrawals remain disabled while nonzero.';
