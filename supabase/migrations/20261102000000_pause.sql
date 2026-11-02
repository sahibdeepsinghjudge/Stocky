-- Pause usage (away from home): while paused_at is set, nothing in the pantry burns down.
-- The apps freeze their clock at paused_at; on resume every item's stocked_at moves forward
-- by the time away, so estimates pick up exactly where they stopped.

alter table public.households add column paused_at timestamptz;

-- Only through set_usage_paused (it also shifts the pantry), never a bare update.
create function public.set_usage_paused(paused boolean)
returns timestamptz
language plpgsql
security definer set search_path = ''
as $$
declare
  home uuid := public.my_household_id();
  since timestamptz;
begin
  if home is null then
    raise exception 'NO_HOME';
  end if;
  select paused_at into since from public.households where id = home for update;

  if paused and since is null then
    update public.households set paused_at = now() where id = home;
  elsif not paused and since is not null then
    -- Bought before the pause: shift by the time away. Bought during it: starts burning now.
    update public.pantry_items
      set stocked_at = case when stocked_at <= since then stocked_at + (now() - since) else now() end
      where household_id = home;
    update public.households set paused_at = null where id = home;
  end if;

  return (select paused_at from public.households where id = home);
end;
$$;

revoke execute on function public.set_usage_paused(boolean) from public, anon;
grant execute on function public.set_usage_paused(boolean) to authenticated;
