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
