-- Plans: monthly and yearly subscriptions alongside lifetime.
-- unlocked_until = when access ends (null = lifetime). A home is unlocked while
-- unlocked_at is set and unlocked_until is null or in the future.
alter table public.households add column unlocked_until timestamptz;

create function public.household_unlocked(h public.households)
returns boolean
language sql
immutable
as $$
  select h.unlocked_at is not null and (h.unlocked_until is null or h.unlocked_until > now())
$$;

create or replace function public.enforce_free_limit()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  home public.households;
begin
  select * into home from public.households where id = new.household_id;
  if not public.household_unlocked(home)
     and (select count(*) from public.pantry_items where household_id = new.household_id) >= 15 then
    raise exception 'FREE_LIMIT' using hint = 'Unlock Stocky to track more than 15 items';
  end if;
  return new;
end;
$$;
