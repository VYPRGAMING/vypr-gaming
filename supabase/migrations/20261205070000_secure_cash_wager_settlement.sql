-- Restrict normal cash-wager settlement to the two challenge captains/participants.
-- Administrative adjudication remains in admin_resolve_cash_challenge().
create or replace function public.settle_cash_private_challenge(
  p_challenge_id uuid,
  p_winner_id uuid
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.private_challenges%rowtype;
begin
  if auth.uid() is null then
    raise exception 'You must be logged in.';
  end if;

  select * into c
  from public.private_challenges
  where id = p_challenge_id;

  if not found or c.wager_type <> 'cash' then
    raise exception 'Cash challenge not found.';
  end if;

  if auth.uid() is distinct from c.challenger_id
     and auth.uid() is distinct from c.challenged_player_id then
    raise exception 'Only the challenge participants can submit settlement.';
  end if;

  return private.settle_cash_wager_internal(p_challenge_id, p_winner_id, false, null);
end;
$$;

revoke all on function public.settle_cash_private_challenge(uuid,uuid) from public, anon;
grant execute on function public.settle_cash_private_challenge(uuid,uuid) to authenticated;
