alter table public.match_room_reports drop constraint if exists match_room_reports_room_id_submitted_side_key;
create unique index if not exists match_room_reports_room_submitter_unique on public.match_room_reports(room_id,submitted_by);
-- submit_match_room_status is replaced to store one report per individual player and
-- only mark a result ready for verification after both opposing sides agree.
create or replace function public.submit_match_room_status(p_room_id uuid,p_action text,p_dispute_reason text default null)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_user uuid:=auth.uid(); v_room public.match_rooms%rowtype; v_side text; v_winner uuid; v_side_count int; v_winner_count int;
begin
 if v_user is null then raise exception 'Sign in to report a match'; end if;
 if p_action not in ('advance','eliminated','dispute') then raise exception 'Invalid match action'; end if;
 if not public.is_match_room_member(p_room_id) then raise exception 'You are not a participant in this match'; end if;
 select * into v_room from public.match_rooms where id=p_room_id for update;
 if v_room.status in ('verified','closed') then raise exception 'This match is already closed'; end if;
 if v_room.challenge_id is not null then
  select case when c.challenger_id=v_user or exists(select 1 from public.team_members m where m.player_id=v_user and m.status='active' and m.team_id=c.challenger_team_id) then 'one' else 'two' end
  into v_side from public.private_challenges c where c.id=v_room.challenge_id;
  select case when (p_action='advance' and v_side='one') or (p_action='eliminated' and v_side='two') then coalesce(c.challenger_team_id,c.challenger_id) else coalesce(c.challenged_team_id,c.challenged_player_id) end
  into v_winner from public.private_challenges c where c.id=v_room.challenge_id;
 else
  select case when r1.id is not null and (r1.player_id=v_user or exists(select 1 from public.team_members m where m.player_id=v_user and m.status='active' and m.team_id=r1.team_id)) then 'one' else 'two' end
  into v_side from public.tournament_matches tm left join public.tournament_registrations r1 on r1.id=tm.participant_one_id where tm.id=v_room.tournament_match_id;
  select case when (p_action='advance' and v_side='one') or (p_action='eliminated' and v_side='two') then r1.id else r2.id end
  into v_winner from public.tournament_matches tm left join public.tournament_registrations r1 on r1.id=tm.participant_one_id left join public.tournament_registrations r2 on r2.id=tm.participant_two_id where tm.id=v_room.tournament_match_id;
 end if;
 if p_action='dispute' then
  update public.match_rooms set status='disputed',updated_at=now() where id=p_room_id;
  insert into public.match_room_reports(room_id,submitted_by,submitted_side,action,dispute_reason) values(p_room_id,v_user,v_side,'dispute',nullif(trim(p_dispute_reason),'')) on conflict(room_id,submitted_by) do update set submitted_side=excluded.submitted_side,action='dispute',reported_winner_id=null,dispute_reason=excluded.dispute_reason,created_at=now();
 else
  insert into public.match_room_reports(room_id,submitted_by,submitted_side,action,reported_winner_id) values(p_room_id,v_user,v_side,p_action,v_winner) on conflict(room_id,submitted_by) do update set submitted_side=excluded.submitted_side,action=excluded.action,reported_winner_id=excluded.reported_winner_id,dispute_reason=null,created_at=now();
  select count(distinct submitted_side),count(distinct reported_winner_id) into v_side_count,v_winner_count from public.match_room_reports where room_id=p_room_id and action in ('advance','eliminated');
  if v_side_count=2 and v_winner_count=1 then update public.match_rooms set status='awaiting_verification',updated_at=now() where id=p_room_id;
  else update public.match_rooms set status='awaiting_confirmation',updated_at=now() where id=p_room_id; end if;
 end if;
 insert into public.match_room_events(room_id,actor_id,event_type,payload) values(p_room_id,v_user,case when p_action='dispute' then 'dispute_opened' else 'status_reported' end,jsonb_build_object('action',p_action,'winner_id',case when p_action='dispute' then null else v_winner end,'reason',nullif(trim(p_dispute_reason),''),'side',v_side));
 return jsonb_build_object('status',(select status from public.match_rooms where id=p_room_id),'action',p_action);
end; $$;
revoke all on function public.submit_match_room_status(uuid,text,text) from public,anon;
grant execute on function public.submit_match_room_status(uuid,text,text) to authenticated;
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='match_room_messages') then alter publication supabase_realtime add table public.match_room_messages; end if;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='match_rooms') then alter publication supabase_realtime add table public.match_rooms; end if;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='match_room_reports') then alter publication supabase_realtime add table public.match_room_reports; end if;
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='match_room_events') then alter publication supabase_realtime add table public.match_room_events; end if;
 end if;
end $$;
