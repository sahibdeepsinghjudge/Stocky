-- Leaving a home and deleting an account (Google Play requires in-app account deletion).

-- People's rows outlive them: keep what they added, just forget who added it.
alter table public.pantry_items drop constraint pantry_items_created_by_fkey,
  add constraint pantry_items_created_by_fkey foreign key (created_by) references public.profiles (id) on delete set null;
alter table public.pantry_events drop constraint pantry_events_user_id_fkey,
  add constraint pantry_events_user_id_fkey foreign key (user_id) references public.profiles (id) on delete set null;
alter table public.shopping_items drop constraint shopping_items_added_by_fkey,
  add constraint shopping_items_added_by_fkey foreign key (added_by) references public.profiles (id) on delete set null;
-- The lifetime unlock belongs to the home, not the buyer.
alter table public.households drop constraint households_unlocked_by_fkey,
  add constraint households_unlocked_by_fkey foreign key (unlocked_by) references public.profiles (id) on delete set null;

/**
 * Leave your home. The next-longest member becomes owner; if nobody is left, the home
 * and everything in it is deleted. You go back to onboarding to start or join another.
 */
create function public.leave_household()
returns void
language plpgsql
security definer set search_path = ''
as $$
declare
  home uuid := public.my_household_id();
  heir uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if home is null then
    return;
  end if;

  delete from public.household_members where user_id = auth.uid();

  select user_id into heir from public.household_members where household_id = home order by joined_at limit 1;
  if heir is null then
    delete from public.households where id = home;
  elsif (select owner_id from public.households where id = home) = auth.uid() then
    update public.households set owner_id = heir where id = home;
    update public.household_members set role = 'owner' where household_id = home and user_id = heir;
  end if;

  update public.profiles set onboarded_at = null where id = auth.uid();
end;
$$;

/** Delete your account for good: leave your home, then remove you from auth (profile cascades). */
create function public.delete_my_account()
returns void
language plpgsql
security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Not signed in';
  end if;
  perform public.leave_household();
  delete from auth.users where id = me;
end;
$$;

revoke execute on function public.leave_household() from public, anon;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.leave_household() to authenticated;
grant execute on function public.delete_my_account() to authenticated;
