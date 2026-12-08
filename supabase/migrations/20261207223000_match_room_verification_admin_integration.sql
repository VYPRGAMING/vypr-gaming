-- Link chat-based match reports to the existing admin verification queue.
alter table public.match_verification_cases
  add column if not exists match_room_id uuid references public.match_rooms(id) on delete set null;
create unique index if not exists match_verification_cases_match_room_unique
  on public.match_verification_cases(match_room_id) where match_room_id is not null;

create or replace function public.sync_match_room_verification_status()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.match_room_id is not null and new.status in ('verified','rejected','void') then
    update public.match_rooms
    set status=case when new.status='verified' then 'verified' when new.status='void' then 'closed' else 'disputed' end,
        updated_at=now()
    where id=new.match_room_id;
  end if;
  return new;
end $$;
drop trigger if exists sync_match_room_verification_status on public.match_verification_cases;
create trigger sync_match_room_verification_status
after update of status on public.match_verification_cases
for each row
when (new.match_room_id is not null and new.status in ('verified','rejected','void'))
execute function public.sync_match_room_verification_status();

-- The current submit_match_room_status implementation reuses an existing pending
-- challenge/tournament verification case when one exists, otherwise creates one.
-- It records each submitter, blocks result reporting while disputed, and changes
-- the case to review_required when the dispute or both-side agreement needs review.


create or replace function public.submit_match_room_status(p_room_id uuid,p_action text,p_dispute_reason text default null)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare
 v_user uuid:=auth.uid(); v_room public.match_rooms%rowtype; v_side text; v_winner uuid;
 v_side_count int; v_winner_count int; v_game text; v_mode text; v_format text; v_rules jsonb; v_case_status text; v_case_id uuid;
begin
 if v_user is null then raise exception 'Sign in to report a match'; end if;
 if p_action not in ('advance','eliminated','dispute') then raise exception 'Invalid match action'; end if;
 if not public.is_match_room_member(p_room_id) then raise exception 'You are not a participant in this match'; end if;
 select * into v_room from public.match_rooms where id=p_room_id for update;
 if v_room.status in ('verified','closed') then raise exception 'This match is already closed'; end if;
 if v_room.status='disputed' and p_action<>'dispute' then raise exception 'This match is under dispute and must be reviewed by VYPR.'; end if;
 if v_room.challenge_id is not null then
  select case when c.challenger_id=v_user or exists(select 1 from public.team_members m where m.player_id=v_user and m.status='active' and m.team_id=c.challenger_team_id) then 'one' else 'two' end,
   c.game_title,c.game_mode,c.match_format,jsonb_build_object('rules',c.rules,'wager_type',c.wager_type)
  into v_side,v_game,v_mode,v_format,v_rules from public.private_challenges c where c.id=v_room.challenge_id;
  select case when (p_action='advance' and v_side='one') or (p_action='eliminated' and v_side='two') then coalesce(c.challenger_team_id,c.challenger_id) else coalesce(c.challenged_team_id,c.challenged_player_id) end
  into v_winner from public.private_challenges c where c.id=v_room.challenge_id;
 else
  select case when r1.id is not null and (r1.player_id=v_user or exists(select 1 from public.team_members m where m.player_id=v_user and m.status='active' and m.team_id=r1.team_id)) then 'one' else 'two' end,
   t.game_title,t.game_mode,t.match_type,jsonb_build_object('round',tm.round_number,'bracket_position',tm.bracket_position,'tournament_id',tm.tournament_id)
  into v_side,v_game,v_mode,v_format,v_rules from public.tournament_matches tm join public.tournaments t on t.id=tm.tournament_id
  left join public.tournament_registrations r1 on r1.id=tm.participant_one_id where tm.id=v_room.tournament_match_id;
  select case when (p_action='advance' and v_side='one') or (p_action='eliminated' and v_side='two') then r1.id else r2.id end
  into v_winner from public.tournament_matches tm left join public.tournament_registrations r1 on r1.id=tm.participant_one_id
  left join public.tournament_registrations r2 on r2.id=tm.participant_two_id where tm.id=v_room.tournament_match_id;
 end if;
 if p_action='dispute' then
  update public.match_rooms set status='disputed',updated_at=now() where id=p_room_id;
  insert into public.match_room_reports(room_id,submitted_by,submitted_side,action,dispute_reason)
  values(p_room_id,v_user,v_side,'dispute',nullif(trim(p_dispute_reason),'')) on conflict(room_id,submitted_by) do update
  set submitted_side=excluded.submitted_side,action='dispute',reported_winner_id=null,dispute_reason=excluded.dispute_reason,created_at=now();
 else
  insert into public.match_room_reports(room_id,submitted_by,submitted_side,action,reported_winner_id)
  values(p_room_id,v_user,v_side,p_action,v_winner) on conflict(room_id,submitted_by) do update
  set submitted_side=excluded.submitted_side,action=excluded.action,reported_winner_id=excluded.reported_winner_id,dispute_reason=null,created_at=now();
  select count(distinct submitted_side),count(distinct reported_winner_id) into v_side_count,v_winner_count
  from public.match_room_reports where room_id=p_room_id and action in ('advance','eliminated');
  if v_side_count=2 and v_winner_count=1 then update public.match_rooms set status='awaiting_verification',updated_at=now() where id=p_room_id;
  else update public.match_rooms set status='awaiting_confirmation',updated_at=now() where id=p_room_id; end if;
 end if;
 v_case_status:=case when p_action='dispute' or (select status from public.match_rooms where id=p_room_id)='awaiting_verification' then 'review_required' else 'evidence_pending' end;
 if v_room.challenge_id is not null then
  update public.match_verification_cases set match_room_id=p_room_id,status=case when v_case_status='review_required' then v_case_status else status end,updated_at=now()
  where id=(select id from public.match_verification_cases where challenge_id=v_room.challenge_id and match_room_id is null and status in ('evidence_pending','processing','review_required') order by created_at desc limit 1)
  returning id into v_case_id;
  if v_case_id is null then
   insert into public.match_verification_cases(match_room_id,challenge_id,game_title,game_mode,match_format,status,rules_snapshot,created_by)
   values(p_room_id,v_room.challenge_id,coalesce(v_game,'Unknown game'),v_mode,v_format,v_case_status,
    coalesce(v_rules,'{}'::jsonb)||jsonb_build_object('match_room_code',v_room.room_code),v_user) returning id into v_case_id;
  end if;
 else
  update public.match_verification_cases set match_room_id=p_room_id,status=case when v_case_status='review_required' then v_case_status else status end,updated_at=now()
  where id=(select id from public.match_verification_cases where tournament_match_id=v_room.tournament_match_id and match_room_id is null and status in ('evidence_pending','processing','review_required') order by created_at desc limit 1)
  returning id into v_case_id;
  if v_case_id is null then
   insert into public.match_verification_cases(match_room_id,tournament_match_id,game_title,game_mode,match_format,status,rules_snapshot,created_by)
   values(p_room_id,v_room.tournament_match_id,coalesce(v_game,'Unknown game'),v_mode,v_format,v_case_status,
    coalesce(v_rules,'{}'::jsonb)||jsonb_build_object('match_room_code',v_room.room_code),v_user) returning id into v_case_id;
  end if;
 end if;
 insert into public.match_room_events(room_id,actor_id,event_type,payload)
 values(p_room_id,v_user,case when p_action='dispute' then 'dispute_opened' else 'status_reported' end,
 jsonb_build_object('action',p_action,'winner_id',case when p_action='dispute' then null else v_winner end,'reason',nullif(trim(p_dispute_reason),''),'side',v_side));
 return jsonb_build_object('status',(select status from public.match_rooms where id=p_room_id),'action',p_action,'verification_case_id',v_case_id);
end; $$;
revoke all on function public.submit_match_room_status(uuid,text,text) from public,anon;
grant execute on function public.submit_match_room_status(uuid,text,text) to authenticated;
