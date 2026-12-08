create table if not exists public.match_rooms (
  id uuid primary key default gen_random_uuid(),
  room_code text not null unique,
  room_type text not null check (room_type in ('pvp','team','tournament')),
  challenge_id uuid references public.private_challenges(id) on delete cascade,
  tournament_match_id uuid references public.tournament_matches(id) on delete cascade,
  status text not null default 'open' check (status in ('open','awaiting_confirmation','awaiting_verification','disputed','verified','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((challenge_id is not null)::int + (tournament_match_id is not null)::int = 1)
);
create unique index if not exists match_rooms_challenge_unique on public.match_rooms(challenge_id) where challenge_id is not null;
create unique index if not exists match_rooms_tournament_match_unique on public.match_rooms(tournament_match_id) where tournament_match_id is not null;
create index if not exists match_rooms_created_at_idx on public.match_rooms(created_at desc);
create table if not exists public.match_room_messages (
  id uuid primary key default gen_random_uuid(), room_id uuid not null references public.match_rooms(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade, message text not null check (char_length(trim(message)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists match_room_messages_room_created_idx on public.match_room_messages(room_id,created_at);
create table if not exists public.match_room_reports (
  id uuid primary key default gen_random_uuid(), room_id uuid not null references public.match_rooms(id) on delete cascade,
  submitted_by uuid not null references auth.users(id) on delete cascade, submitted_side text not null check (submitted_side in ('one','two')),
  action text not null check (action in ('advance','eliminated','dispute')), reported_winner_id uuid, dispute_reason text,
  created_at timestamptz not null default now(), unique(room_id,submitted_side)
);
create index if not exists match_room_reports_room_idx on public.match_room_reports(room_id,created_at);
create table if not exists public.match_room_events (
  id uuid primary key default gen_random_uuid(), room_id uuid not null references public.match_rooms(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null, event_type text not null, payload jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create index if not exists match_room_events_room_created_idx on public.match_room_events(room_id,created_at);
create or replace function public.is_match_room_member(p_room_id uuid)
returns boolean language sql stable security definer set search_path = public, auth as $$
 select exists(select 1 from public.match_rooms r
 left join public.private_challenges c on c.id=r.challenge_id
 left join public.tournament_matches tm on tm.id=r.tournament_match_id
 left join public.tournament_registrations tr1 on tr1.id=tm.participant_one_id
 left join public.tournament_registrations tr2 on tr2.id=tm.participant_two_id
 where r.id=p_room_id and auth.uid() is not null and (
 (c.id is not null and (c.challenger_id=auth.uid() or c.challenged_player_id=auth.uid()
  or exists(select 1 from public.team_members m where m.player_id=auth.uid() and m.status='active' and m.team_id in (c.challenger_team_id,c.challenged_team_id))))
 or (tm.id is not null and (tr1.player_id=auth.uid() or tr2.player_id=auth.uid()
  or exists(select 1 from public.team_members m where m.player_id=auth.uid() and m.status='active' and m.team_id in (tr1.team_id,tr2.team_id))))
 or public.is_vypr_admin()));
$$;
revoke all on function public.is_match_room_member(uuid) from public,anon;
grant execute on function public.is_match_room_member(uuid) to authenticated;
alter table public.match_rooms enable row level security;
alter table public.match_room_messages enable row level security;
alter table public.match_room_reports enable row level security;
alter table public.match_room_events enable row level security;
create policy "Match room participants can view rooms" on public.match_rooms for select to authenticated using (public.is_match_room_member(id));
create policy "Match room participants can view messages" on public.match_room_messages for select to authenticated using (public.is_match_room_member(room_id));
create policy "Match room participants can send messages" on public.match_room_messages for insert to authenticated with check (sender_id=auth.uid() and public.is_match_room_member(room_id));
create policy "Match room participants can view reports" on public.match_room_reports for select to authenticated using (public.is_match_room_member(room_id));
create policy "Match room participants can view events" on public.match_room_events for select to authenticated using (public.is_match_room_member(room_id));
grant select on public.match_rooms,public.match_room_messages,public.match_room_reports,public.match_room_events to authenticated;
grant insert on public.match_room_messages to authenticated;
create or replace function public.get_or_create_match_room(p_challenge_id uuid default null,p_tournament_match_id uuid default null)
returns table(room_id uuid,room_code text,room_type text,room_status text)
language plpgsql security definer set search_path=public,auth as $$
declare v_user uuid:=auth.uid(); v_room public.match_rooms%rowtype; v_type text; v_allowed boolean:=false;
begin
 if v_user is null or ((p_challenge_id is null)::int+(p_tournament_match_id is null)::int<>1) then raise exception 'A signed-in participant and exactly one match reference are required'; end if;
 if p_challenge_id is not null then
  select case when c.challenger_team_id is not null then 'team' else 'pvp' end,
   (c.challenger_id=v_user or c.challenged_player_id=v_user or exists(select 1 from public.team_members m where m.player_id=v_user and m.status='active' and m.team_id in (c.challenger_team_id,c.challenged_team_id)))
  into v_type,v_allowed from public.private_challenges c where c.id=p_challenge_id;
 else
  select 'tournament',(r1.player_id=v_user or r2.player_id=v_user or exists(select 1 from public.team_members m where m.player_id=v_user and m.status='active' and m.team_id in (r1.team_id,r2.team_id)))
  into v_type,v_allowed from public.tournament_matches tm left join public.tournament_registrations r1 on r1.id=tm.participant_one_id left join public.tournament_registrations r2 on r2.id=tm.participant_two_id where tm.id=p_tournament_match_id;
 end if;
 if not coalesce(v_allowed,false) and not public.is_vypr_admin() then raise exception 'You are not a participant in this match'; end if;
 if v_type is null then raise exception 'Match not found'; end if;
 if p_challenge_id is not null then
  insert into public.match_rooms(room_code,room_type,challenge_id) values('VYPR-'||case when v_type='team' then 'TEAM-' else 'PVP-' end||upper(substr(encode(gen_random_bytes(8),'hex'),1,6)),v_type,p_challenge_id) on conflict (challenge_id) where challenge_id is not null do nothing;
  select * into v_room from public.match_rooms where challenge_id=p_challenge_id;
 else
  insert into public.match_rooms(room_code,room_type,tournament_match_id) values('VYPR-TM-'||upper(substr(encode(gen_random_bytes(8),'hex'),1,6)),v_type,p_tournament_match_id) on conflict (tournament_match_id) where tournament_match_id is not null do nothing;
  select * into v_room from public.match_rooms where tournament_match_id=p_tournament_match_id;
 end if;
 return query select v_room.id,v_room.room_code,v_room.room_type,v_room.status;
end; $$;
revoke all on function public.get_or_create_match_room(uuid,uuid) from public,anon;
grant execute on function public.get_or_create_match_room(uuid,uuid) to authenticated;
create or replace function public.submit_match_room_status(p_room_id uuid,p_action text,p_dispute_reason text default null)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_user uuid:=auth.uid(); v_room public.match_rooms%rowtype; v_side text; v_winner uuid; v_report_count int;
begin
 if v_user is null then raise exception 'Sign in to report a match'; end if;
 if p_action not in ('advance','eliminated','dispute') then raise exception 'Invalid match action'; end if;
 if not public.is_match_room_member(p_room_id) then raise exception 'You are not a participant in this match'; end if;
 select * into v_room from public.match_rooms where id=p_room_id for update;
 if v_room.status in ('verified','closed') then raise exception 'This match room is already closed'; end if;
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
  insert into public.match_room_reports(room_id,submitted_by,submitted_side,action,dispute_reason) values(p_room_id,v_user,v_side,'dispute',nullif(trim(p_dispute_reason),'')) on conflict(room_id,submitted_side) do update set submitted_by=excluded.submitted_by,action='dispute',reported_winner_id=null,dispute_reason=excluded.dispute_reason,created_at=now();
 else
  insert into public.match_room_reports(room_id,submitted_by,submitted_side,action,reported_winner_id) values(p_room_id,v_user,v_side,p_action,v_winner)
  on conflict(room_id,submitted_side) do update set submitted_by=excluded.submitted_by,action=excluded.action,reported_winner_id=excluded.reported_winner_id,dispute_reason=null,created_at=now();
  select count(*) into v_report_count from public.match_room_reports where room_id=p_room_id and action in ('advance','eliminated');
  if v_report_count=2 and (select count(distinct reported_winner_id) from public.match_room_reports where room_id=p_room_id and action in ('advance','eliminated'))=1 then
   update public.match_rooms set status='awaiting_verification',updated_at=now() where id=p_room_id;
  else update public.match_rooms set status='awaiting_confirmation',updated_at=now() where id=p_room_id; end if;
 end if;
 insert into public.match_room_events(room_id,actor_id,event_type,payload) values(p_room_id,v_user,case when p_action='dispute' then 'dispute_opened' else 'status_reported' end,jsonb_build_object('action',p_action,'winner_id',v_winner,'reason',nullif(trim(p_dispute_reason),''),'side',v_side));
 return jsonb_build_object('status',(select status from public.match_rooms where id=p_room_id),'action',p_action);
end; $$;
revoke all on function public.submit_match_room_status(uuid,text,text) from public,anon;
grant execute on function public.submit_match_room_status(uuid,text,text) to authenticated;
