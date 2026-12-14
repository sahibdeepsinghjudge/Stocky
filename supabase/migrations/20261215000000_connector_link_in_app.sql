-- "Connect Claude" in the app: one connector link per person, replaced in one step.
-- The new token is returned once; only its hash is kept, so the app can't show an old link again.

create function public.reset_connector_token()
returns text
language plpgsql
volatile
security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if public.my_household_id() is null then
    raise exception 'NO_HOME';
  end if;
  delete from public.connector_tokens where user_id = auth.uid();
  return public.new_connector_token(auth.uid(), 'Claude');
end;
$$;

revoke execute on function public.reset_connector_token() from public, anon;
grant execute on function public.reset_connector_token() to authenticated;

-- The app reads when its link was made and last used, and can turn it off (RLS limits both to your own rows).
grant select, delete on public.connector_tokens to authenticated;
