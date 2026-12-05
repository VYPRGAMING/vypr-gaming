
-- Team-versus-team Match Points wagers.
create table if not exists public.team_challenge_wager_roster (
 challenge_id uuid not null references public.private_challenges(id) on delete cascade,
 team_id uuid not null references public.teams(id) on delete restrict,
 player_id uuid not null references auth.users(id) on delete restrict,
 side text not null check (side in ('challenger','challenged')),
 stake_points integer not null check (stake_points>0),
 created_at timestamptz not null default now(),
 primary key(challenge_id,player_id)
);
alter table public.team_challenge_wager_roster enable row level security;
revoke all on public.team_challenge_wager_roster from anon,authenticated;
drop index if exists public.mp_txn_unique_challenge_win_ref;
create unique index if not exists mp_txn_unique_challenge_win_ref_player
 on public.match_points_transactions(reference_id,player_id)
 where transaction_type='challenge_win' and reference_id is not null;
drop function if exists public.create_vypr_team_challenge(uuid,uuid,text,text,text);
CREATE OR REPLACE FUNCTION public.accept_private_challenge(p_challenge_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_challenge public.private_challenges%rowtype; v_count integer; v_updated integer;
begin
 if auth.uid() is null then raise exception 'You must be logged in.'; end if;
 select * into v_challenge from public.private_challenges where id=p_challenge_id for update;
 if not found then raise exception 'Challenge not found.'; end if;
 if v_challenge.challenged_player_id is distinct from auth.uid() then raise exception 'You are not the invited opponent.'; end if;
 if v_challenge.status<>'pending' then raise exception 'This challenge is no longer available.'; end if;
 if v_challenge.match_format='team_vs_team' then
   if not exists(select 1 from public.teams where id=v_challenge.challenged_team_id and captain_id=auth.uid()) then raise exception 'Only the opposing team captain can accept.'; end if;
   if v_challenge.wager_type='match_points' then
     select count(*) into v_count from public.match_points_transactions where reference_id=p_challenge_id and transaction_type='challenge_wager';
     if v_count=0 or v_count<>(select count(*) from public.team_members where team_id=v_challenge.challenger_team_id and status='active') then raise exception 'The challenger team stake could not be verified. Contact VYPR support.'; end if;
     if exists(select 1 from public.match_points_transactions where reference_id=p_challenge_id and transaction_type='challenge_wager' and amount<>-v_challenge.wager_points) then raise exception 'The challenger team stake amounts do not match.'; end if;
     select count(*) into v_count from public.team_members tm join public.match_points_accounts a on a.player_id=tm.player_id
       where tm.team_id=v_challenge.challenged_team_id and tm.status='active' and a.balance>=v_challenge.wager_points;
     if v_count<>(select count(*) from public.team_members where team_id=v_challenge.challenged_team_id and status='active') then raise exception 'Every active player on your team needs enough Match Points to accept.'; end if;
     if (select count(*) from public.team_members where team_id=v_challenge.challenged_team_id and status='active')<>(select count(*) from public.match_points_transactions where reference_id=p_challenge_id and transaction_type='challenge_wager') then raise exception 'Your active roster must match the opposing wagered roster size.'; end if;
     update public.match_points_accounts a set balance=a.balance-v_challenge.wager_points,updated_at=now()
       from public.team_members tm where tm.team_id=v_challenge.challenged_team_id and tm.status='active' and tm.player_id=a.player_id and a.balance>=v_challenge.wager_points;
     get diagnostics v_updated=row_count;
     if v_updated<>(select count(*) from public.team_members where team_id=v_challenge.challenged_team_id and status='active') then raise exception 'Could not reserve the full accepting team wager.'; end if;
     insert into public.match_points_transactions(player_id,amount,transaction_type,reference_id,description)
     select tm.player_id,-v_challenge.wager_points,'challenge_wager',p_challenge_id,'Match Points stake for a team-versus-team challenge'
     from public.team_members tm where tm.team_id=v_challenge.challenged_team_id and tm.status='active';
   end if;
 else
   if v_challenge.wager_type='match_points' then
     select count(*) into v_count from public.match_points_transactions where reference_id=p_challenge_id and transaction_type='challenge_wager';
     if v_count<>1 or not exists(select 1 from public.match_points_transactions where reference_id=p_challenge_id and player_id=v_challenge.challenger_id and transaction_type='challenge_wager' and amount=-v_challenge.wager_points) then raise exception 'The challenger wager could not be verified.'; end if;
     if exists(select 1 from public.match_points_transactions where reference_id=p_challenge_id and player_id=auth.uid() and transaction_type='challenge_wager') then raise exception 'Your wager has already been recorded.'; end if;
     update public.match_points_accounts set balance=balance-v_challenge.wager_points,updated_at=now() where player_id=auth.uid() and balance>=v_challenge.wager_points;
     if not found then raise exception 'Not enough Match Points to accept.'; end if;
     insert into public.match_points_transactions(player_id,amount,transaction_type,reference_id,description)
     values(auth.uid(),-v_challenge.wager_points,'challenge_wager',p_challenge_id,'Points staked on an accepted private challenge.');
   end if;
 end if;
 update public.private_challenges set status='accepted',accepted_at=now() where id=p_challenge_id;
 return true;
end; $function$;

CREATE OR REPLACE FUNCTION public.admin_resolve_challenge(p_challenge_id uuid, p_resolution text, p_reason text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c public.private_challenges%rowtype; v_winner uuid; v_team uuid; v_count integer; v_updated integer; v_amount integer;
begin
 if auth.uid() is null or not public.is_vypr_admin() then raise exception 'Administrator permission required.'; end if;
 if p_reason is null or length(trim(p_reason))<5 then raise exception 'A meaningful resolution reason is required.'; end if;
 if p_resolution not in ('challenger','challenged','void') then raise exception 'Invalid resolution.'; end if;
 select * into c from public.private_challenges where id=p_challenge_id for update;
 if not found then raise exception 'Challenge not found.'; end if;
 if c.status in ('completed','cancelled','declined') then raise exception 'Challenge has already been resolved.'; end if;
 if c.wager_type='cash' then raise exception 'Cash settlement is not enabled.'; end if;
 if p_resolution='void' then
   if c.wager_type='match_points' then
     select count(*) into v_count from public.match_points_transactions where reference_id=p_challenge_id and transaction_type='challenge_wager';
     if v_count=0 then raise exception 'No verified stakes exist to refund.'; end if;
     if exists(select 1 from public.match_points_transactions where reference_id=p_challenge_id and transaction_type in ('challenge_refund','challenge_win')) then raise exception 'A refund or payout already exists.'; end if;
     if exists(select 1 from public.match_points_transactions where reference_id=p_challenge_id and transaction_type='challenge_wager' and amount<>-c.wager_points) then raise exception 'One or more stakes do not match the challenge amount.'; end if;
     update public.match_points_accounts a set balance=a.balance+c.wager_points,updated_at=now()
       from public.match_points_transactions w where w.reference_id=p_challenge_id and w.transaction_type='challenge_wager' and w.player_id=a.player_id;
     get diagnostics v_updated=row_count;
     if v_updated<>v_count then raise exception 'One or more player points accounts are missing; refund could not be completed.'; end if;
     insert into public.match_points_transactions(player_id,amount,transaction_type,reference_id,description)
     select player_id,c.wager_points,'challenge_refund',p_challenge_id,'Administrator voided challenge; Match Points stake refunded.'
     from public.match_points_transactions where reference_id=p_challenge_id and transaction_type='challenge_wager';
   end if;
   update public.private_challenges set status='cancelled',completed_at=now() where id=p_challenge_id;
 else
   if c.status not in ('accepted','in_progress','awaiting_confirmation','disputed') then raise exception 'Challenge is not eligible for winner resolution.'; end if;
   if c.match_format='team_vs_team' then
     if p_resolution='challenger' then v_winner:=c.challenger_id; v_team:=c.challenger_team_id; else v_winner:=c.challenged_player_id; v_team:=c.challenged_team_id; end if;
     if c.wager_type='match_points' then
       select count(*) into v_count from public.match_points_transactions where reference_id=p_challenge_id and transaction_type='challenge_wager';
       if v_count<2 or v_count%2<>0 or exists(select 1 from public.match_points_transactions where reference_id=p_challenge_id and transaction_type='challenge_wager' and amount<>-c.wager_points) then raise exception 'Both team stakes must be verified before payout.'; end if;
       if exists(select 1 from public.match_points_transactions where reference_id=p_challenge_id and transaction_type in ('challenge_refund','challenge_win')) then raise exception 'A refund or payout already exists.'; end if;
       update public.match_points_accounts a set balance=a.balance+c.wager_points*2,updated_at=now()
        from public.match_points_transactions w join public.team_challenge_wager_roster tm on tm.player_id=w.player_id and tm.team_id=v_team
        where w.reference_id=p_challenge_id and w.transaction_type='challenge_wager' and w.amount=-c.wager_points and a.player_id=w.player_id;
       get diagnostics v_updated=row_count;
       if v_updated<>(v_count/2) then raise exception 'Winning team payout roster changed or an account is missing; payout requires review.'; end if;
       insert into public.match_points_transactions(player_id,amount,transaction_type,reference_id,description)
       select w.player_id,c.wager_points*2,'challenge_win',p_challenge_id,'Administrator verified team challenge victory.'
       from public.match_points_transactions w join public.team_challenge_wager_roster tm on tm.player_id=w.player_id and tm.team_id=v_team
       where w.reference_id=p_challenge_id and w.transaction_type='challenge_wager' and w.amount=-c.wager_points;
     end if;
   else
     if c.challenger_id is null or c.challenged_player_id is null then raise exception 'Invalid player challenge.'; end if;
     if p_resolution='challenger' then v_winner:=c.challenger_id; else v_winner:=c.challenged_player_id; end if;
     if c.wager_type='match_points' then
       select count(*) into v_count from public.match_points_transactions where reference_id=p_challenge_id and transaction_type='challenge_wager';
       if v_count<>2 or exists(select 1 from public.match_points_transactions where reference_id=p_challenge_id and transaction_type in ('challenge_refund','challenge_win')) then raise exception 'Both player stakes must be verified and unpaid.'; end if;
       update public.match_points_accounts set balance=balance+c.wager_points*2,updated_at=now() where player_id=v_winner;
       if not found then raise exception 'Winner points account missing.'; end if;
       insert into public.match_points_transactions(player_id,amount,transaction_type,reference_id,description)
       values(v_winner,c.wager_points*2,'challenge_win',p_challenge_id,'Administrator verified private challenge victory.');
     end if;
   end if;
   update public.private_challenges set status='completed',completed_at=now() where id=p_challenge_id;
 end if;
 insert into public.vypr_admin_actions(admin_id,challenge_id,action,reason,details)
 values(auth.uid(),p_challenge_id,'challenge_'||p_resolution,trim(p_reason),jsonb_build_object('previous_status',c.status,'wager_type',c.wager_type,'wager_points',c.wager_points,'match_format',c.match_format));
 return true;
end; $function$;

CREATE OR REPLACE FUNCTION public.capture_team_challenge_wager_roster()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c public.private_challenges%rowtype; v_team uuid; v_side text;
begin
 if new.transaction_type<>'challenge_wager' or new.reference_id is null then return new; end if;
 select * into c from public.private_challenges where id=new.reference_id;
 if not found or c.match_format<>'team_vs_team' then return new; end if;
 select tm.team_id into v_team from public.team_members tm
 where tm.player_id=new.player_id and tm.status='active'
 and tm.team_id in (c.challenger_team_id,c.challenged_team_id)
 order by case when tm.team_id=c.challenger_team_id then 0 else 1 end limit 1;
 if v_team is null then raise exception 'Team wager player is not on an active challenge roster.'; end if;
 v_side:=case when v_team=c.challenger_team_id then 'challenger' else 'challenged' end;
 insert into public.team_challenge_wager_roster(challenge_id,team_id,player_id,side,stake_points)
 values(new.reference_id,v_team,new.player_id,v_side,-new.amount);
 return new;
end; $function$;

CREATE OR REPLACE FUNCTION public.create_vypr_team_challenge(p_challenger_team_id uuid, p_challenged_team_id uuid, p_game_title text, p_game_mode text DEFAULT NULL::text, p_rules text DEFAULT NULL::text, p_wager_points integer DEFAULT 0)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_opponent_captain uuid; v_challenge_id uuid; v_a integer; v_b integer; v_updated integer;
begin
 if auth.uid() is null then raise exception 'You must be logged in.'; end if;
 if p_challenger_team_id is null or p_challenged_team_id is null or p_challenger_team_id=p_challenged_team_id then raise exception 'Choose two different teams.'; end if;
 if p_game_title is null or length(btrim(p_game_title))=0 then raise exception 'A game title is required.'; end if;
 if p_wager_points is null or p_wager_points<0 or p_wager_points>100000 then raise exception 'Invalid Match Points wager.'; end if;
 if not exists(select 1 from public.teams where id=p_challenger_team_id and captain_id=auth.uid()) then raise exception 'Only your team captain can send a team challenge.'; end if;
 select captain_id into v_opponent_captain from public.teams where id=p_challenged_team_id;
 if not found then raise exception 'The opposing team was not found.'; end if;
 if v_opponent_captain=auth.uid() then raise exception 'You cannot challenge your own team.'; end if;
 select count(*) into v_a from public.team_members where team_id=p_challenger_team_id and status='active';
 select count(*) into v_b from public.team_members where team_id=p_challenged_team_id and status='active';
 if v_a=0 or v_b=0 then raise exception 'Both teams need an active roster before they can compete.'; end if;
 if p_wager_points>0 and v_a<>v_b then raise exception 'Wagered team challenges require equal active roster sizes.'; end if;
 if p_wager_points>0 then
   select count(*) into v_updated from public.team_members tm join public.match_points_accounts a on a.player_id=tm.player_id
   where tm.team_id=p_challenger_team_id and tm.status='active' and a.balance>=p_wager_points;
   if v_updated<>v_a then raise exception 'Every active player on your team needs a Match Points account with enough points.'; end if;
 end if;
 insert into public.private_challenges(challenger_id,challenged_player_id,challenger_team_id,challenged_team_id,game_title,game_mode,match_format,wager_points,wager_type,status,rules)
 values(auth.uid(),v_opponent_captain,p_challenger_team_id,p_challenged_team_id,btrim(p_game_title),nullif(btrim(p_game_mode),''),'team_vs_team',p_wager_points,case when p_wager_points=0 then 'free' else 'match_points' end,'pending',nullif(btrim(p_rules),''))
 returning id into v_challenge_id;
 if p_wager_points>0 then
   update public.match_points_accounts a set balance=a.balance-p_wager_points,updated_at=now()
   from public.team_members tm where tm.team_id=p_challenger_team_id and tm.status='active' and tm.player_id=a.player_id and a.balance>=p_wager_points;
   get diagnostics v_updated = row_count;
   if v_updated<>v_a then raise exception 'Could not reserve the full challenger team wager.'; end if;
   insert into public.match_points_transactions(player_id,amount,transaction_type,reference_id,description)
   select tm.player_id,-p_wager_points,'challenge_wager',v_challenge_id,'Match Points stake for a team-versus-team challenge.'
   from public.team_members tm where tm.team_id=p_challenger_team_id and tm.status='active';
 end if;
 return v_challenge_id;
end; $function$;

CREATE OR REPLACE FUNCTION public.decline_private_challenge(p_challenge_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_challenge public.private_challenges%rowtype; v_count integer; v_updated integer;
begin
 if auth.uid() is null then raise exception 'You must be logged in.'; end if;
 select * into v_challenge from public.private_challenges where id=p_challenge_id for update;
 if not found then raise exception 'Challenge not found.'; end if;
 if v_challenge.challenged_player_id is distinct from auth.uid() then raise exception 'You cannot decline this challenge.'; end if;
 if v_challenge.status<>'pending' then raise exception 'This challenge cannot be declined.'; end if;
 if v_challenge.wager_type='match_points' then
   if v_challenge.match_format='team_vs_team' then
     select count(*) into v_count from public.match_points_transactions where reference_id=p_challenge_id and transaction_type='challenge_wager';
     if v_count=0 or exists(select 1 from public.match_points_transactions where reference_id=p_challenge_id and transaction_type='challenge_wager' and amount<>-v_challenge.wager_points) then raise exception 'The challenger team stake could not be verified.'; end if;
     if exists(select 1 from public.match_points_transactions where reference_id=p_challenge_id and transaction_type='challenge_refund') then raise exception 'A refund has already been recorded.'; end if;
     update public.match_points_accounts a set balance=a.balance+v_challenge.wager_points,updated_at=now()
       from public.match_points_transactions w where w.reference_id=p_challenge_id and w.transaction_type='challenge_wager' and w.player_id=a.player_id;
     get diagnostics v_updated=row_count;
     if v_updated<>v_count then raise exception 'A team member points account is missing; refund requires administrator review.'; end if;
     insert into public.match_points_transactions(player_id,amount,transaction_type,reference_id,description)
     select player_id,v_challenge.wager_points,'challenge_refund',p_challenge_id,'Refund for a declined team challenge.'
     from public.match_points_transactions where reference_id=p_challenge_id and transaction_type='challenge_wager';
   else
     select count(*) into v_count from public.match_points_transactions where reference_id=p_challenge_id and transaction_type='challenge_wager';
     if v_count<>1 or not exists(select 1 from public.match_points_transactions where reference_id=p_challenge_id and player_id=v_challenge.challenger_id and transaction_type='challenge_wager' and amount=-v_challenge.wager_points) then raise exception 'The challenger wager could not be verified.'; end if;
     update public.match_points_accounts set balance=balance+v_challenge.wager_points,updated_at=now() where player_id=v_challenge.challenger_id;
     if not found then raise exception 'Challenger points account not found.'; end if;
     insert into public.match_points_transactions(player_id,amount,transaction_type,reference_id,description)
     values(v_challenge.challenger_id,v_challenge.wager_points,'challenge_refund',p_challenge_id,'Refund for a declined private challenge.');
   end if;
 end if;
 update public.private_challenges set status='declined' where id=p_challenge_id;
 return true;
end; $function$;

CREATE OR REPLACE FUNCTION public.settle_private_challenge(p_challenge_id uuid, p_winner_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 c public.private_challenges%rowtype; v_reports integer; v_sides integer; v_agreed integer; v_reported text;
 v_wagers integer; v_payout integer; v_winner_team uuid; v_expected integer; v_updated integer;
begin
 if auth.uid() is null then raise exception 'You must be logged in.'; end if;
 select * into c from public.private_challenges where id=p_challenge_id for update;
 if not found then raise exception 'Challenge not found.'; end if;
 if not (auth.uid()=c.challenger_id or auth.uid()=c.challenged_player_id or public.is_vypr_admin()
   or exists(select 1 from public.team_members tm where tm.team_id in (c.challenger_team_id,c.challenged_team_id) and tm.player_id=auth.uid() and tm.status='active')) then
   raise exception 'Only a challenge participant, team member, or VYPR administrator can settle this result.';
 end if;
 if p_winner_id is null then raise exception 'A winner is required.'; end if;
 if c.status<>'awaiting_confirmation' then raise exception 'Challenge is not ready for settlement.'; end if;
 if c.wager_type='cash' then raise exception 'Cash settlement is not enabled.'; end if;
 select count(*),count(distinct submitted_side),count(distinct reported_winner),min(reported_winner)
 into v_reports,v_sides,v_agreed,v_reported from public.challenge_reports where challenge_id=p_challenge_id;
 if v_reports<>2 or v_sides<>2 or v_agreed<>1 then raise exception 'Two matching reports from both sides are required.'; end if;
 if c.match_format='team_vs_team' then
   if v_reported='challenger' then
     if p_winner_id is distinct from c.challenger_id then raise exception 'Winner does not match submitted reports.'; end if;
     v_winner_team:=c.challenger_team_id;
   else
     if p_winner_id is distinct from c.challenged_player_id then raise exception 'Winner does not match submitted reports.'; end if;
     v_winner_team:=c.challenged_team_id;
   end if;
   if c.wager_type='match_points' then
     if c.wager_points<=0 then raise exception 'Invalid Match Points wager.'; end if;
     select count(*) into v_wagers from public.match_points_transactions where reference_id=p_challenge_id and transaction_type='challenge_wager';
     select count(*) into v_expected from public.match_points_transactions where reference_id=p_challenge_id and transaction_type='challenge_wager' and amount=-c.wager_points;
     if v_wagers<2 or v_wagers<>v_expected or v_wagers%2<>0 then raise exception 'Both team stakes must be verified before payout.'; end if;
     if exists(select 1 from public.match_points_transactions where reference_id=p_challenge_id and transaction_type in ('challenge_refund','challenge_win')) then raise exception 'This challenge already has a refund or payout.'; end if;
     if (select count(*) from public.match_points_transactions w join public.team_challenge_wager_roster tm on tm.player_id=w.player_id and tm.team_id=v_winner_team where w.reference_id=p_challenge_id and w.transaction_type='challenge_wager')=0 then
       raise exception 'Winning team stake roster could not be verified.';
     end if;
     v_payout:=c.wager_points*2;
     update public.match_points_accounts a set balance=a.balance+v_payout,updated_at=now()
       from public.match_points_transactions w join public.team_challenge_wager_roster tm on tm.player_id=w.player_id and tm.team_id=v_winner_team
       where w.reference_id=p_challenge_id and w.transaction_type='challenge_wager' and w.amount=-c.wager_points and a.player_id=w.player_id;
     get diagnostics v_updated=row_count;
     if v_updated<>(v_wagers/2) then raise exception 'Winning team payout roster changed or an account is missing; administrator review required.'; end if;
     insert into public.match_points_transactions(player_id,amount,transaction_type,reference_id,description)
     select w.player_id,v_payout,'challenge_win',p_challenge_id,'Verified team-versus-team challenge victory.'
     from public.match_points_transactions w join public.team_challenge_wager_roster tm on tm.player_id=w.player_id and tm.team_id=v_winner_team
     where w.reference_id=p_challenge_id and w.transaction_type='challenge_wager' and w.amount=-c.wager_points;
   end if;
 else
   if c.challenger_id is null or c.challenged_player_id is null or p_winner_id not in (c.challenger_id,c.challenged_player_id) then raise exception 'Winner must be a challenge participant.'; end if;
   if (v_reported='challenger' and p_winner_id is distinct from c.challenger_id) or (v_reported='challenged' and p_winner_id is distinct from c.challenged_player_id) then raise exception 'Winner does not match submitted reports.'; end if;
   if c.wager_type='match_points' then
     select count(*) into v_wagers from public.match_points_transactions where reference_id=p_challenge_id and transaction_type='challenge_wager';
     if v_wagers<>2 or not exists(select 1 from public.match_points_transactions where reference_id=p_challenge_id and player_id=c.challenger_id and transaction_type='challenge_wager' and amount=-c.wager_points)
       or not exists(select 1 from public.match_points_transactions where reference_id=p_challenge_id and player_id=c.challenged_player_id and transaction_type='challenge_wager' and amount=-c.wager_points) then raise exception 'Both player stakes must be verified before payout.'; end if;
     if exists(select 1 from public.match_points_transactions where reference_id=p_challenge_id and transaction_type in ('challenge_refund','challenge_win')) then raise exception 'This challenge already has a refund or payout.'; end if;
     update public.match_points_accounts set balance=balance+c.wager_points*2,updated_at=now() where player_id=p_winner_id;
     if not found then raise exception 'Winner points account not found.'; end if;
     insert into public.match_points_transactions(player_id,amount,transaction_type,reference_id,description)
     values(p_winner_id,c.wager_points*2,'challenge_win',p_challenge_id,'Verified private challenge victory.');
   end if;
 end if;
 update public.private_challenges set status='completed',completed_at=now() where id=p_challenge_id;
 return true;
end; $function$;
drop trigger if exists capture_team_challenge_wager_roster on public.match_points_transactions;
create trigger capture_team_challenge_wager_roster
after insert on public.match_points_transactions
for each row execute function public.capture_team_challenge_wager_roster();
revoke all on function public.capture_team_challenge_wager_roster() from public,anon,authenticated;
revoke all on function public.create_vypr_team_challenge(uuid,uuid,text,text,text,integer) from public,anon;
grant execute on function public.create_vypr_team_challenge(uuid,uuid,text,text,text,integer) to authenticated;
