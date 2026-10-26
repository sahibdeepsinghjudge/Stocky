-- Free up to 15 pantry items per home; one lifetime purchase unlocks the whole home.

alter table public.households
  add column unlocked_at timestamptz,
  add column unlocked_by uuid references public.profiles (id);

-- A purchase unlocks one home only.
create unique index households_one_unlock_per_buyer on public.households (unlocked_by) where unlocked_by is not null;

-- Members may rename their home or change settings, but never mark it unlocked:
-- only the verify-unlock function (service role) writes unlocked_at.
revoke update on public.households from authenticated;
grant update (name, people_count, low_alert_days) on public.households to authenticated;

create function public.enforce_free_limit()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if (select unlocked_at from public.households where id = new.household_id) is null
     and (select count(*) from public.pantry_items where household_id = new.household_id) >= 15 then
    raise exception 'FREE_LIMIT' using hint = 'Unlock Stocky to track more than 15 items';
  end if;
  return new;
end;
$$;

create trigger pantry_items_free_limit before insert on public.pantry_items
  for each row execute function public.enforce_free_limit();
