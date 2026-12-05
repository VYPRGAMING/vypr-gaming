-- Fix player-visible Match Points reads and persist game-specific competition match types.
grant select on table public.match_points_accounts to authenticated;

alter table public.vypr_events
  add column if not exists match_type text not null default 'Open format';

alter table public.tournaments
  add column if not exists match_type text not null default '1v1';

update public.tournaments
set match_type = case
  when participant_type = 'team' and team_size is not null then team_size::text || 'v' || team_size::text
  else '1v1'
end
where match_type is null or btrim(match_type) = '';
