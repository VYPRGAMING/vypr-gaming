create or replace function public.clear_vypr_community_chat()
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  deleted_count integer;
begin
  if auth.uid() is null or not public.is_vypr_admin() then
    raise exception 'Not authorized to clear the VYPR community chat'
      using errcode = '42501';
  end if;

  delete from public.community_chat_messages;
  get diagnostics deleted_count = row_count;

  insert into public.vypr_admin_actions (admin_id, action, reason, details)
  values (
    auth.uid(),
    'clear_community_chat',
    'Cleared the VYPR community chat',
    jsonb_build_object('deleted_message_count', deleted_count)
  );

  return deleted_count;
end;
$function$;

revoke all on function public.clear_vypr_community_chat() from public, anon, authenticated;
grant execute on function public.clear_vypr_community_chat() to authenticated;
