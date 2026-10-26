-- Stocky: people, homes and who belongs to which home.
-- Everything a family shares hangs off households.id; RLS keeps homes apart.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) between 1 and 40),
  created_at timestamptz not null default now()
);

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  people_count int not null default 2 check (people_count between 1 and 20),
  invite_code text not null unique,
  owner_id uuid not null references public.profiles (id),
  created_at timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id),
  -- V1: one home per person.
  unique (user_id)
);

-- A profile row for every new auth user.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Security definer so policies can ask "same home?" without recursing into RLS.
create function public.my_household_id()
returns uuid
language sql
stable
security definer set search_path = ''
as $$
  select household_id from public.household_members where user_id = auth.uid()
$$;

alter table public.profiles enable row level security;
alter table public.households enable row level security;
alter table public.household_members enable row level security;

create policy "See yourself and your family"
  on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or id in (select user_id from public.household_members where household_id = public.my_household_id())
  );

create policy "Edit your own profile"
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy "See your home"
  on public.households for select to authenticated
  using (id = public.my_household_id());

create policy "Members can edit their home"
  on public.households for update to authenticated
  using (id = public.my_household_id())
  with check (id = public.my_household_id());

create policy "See who is in your home"
  on public.household_members for select to authenticated
  using (household_id = public.my_household_id());

-- Homes are created and joined only through these functions, so the
-- membership row and the invite code always stay consistent.

-- 6 characters without look-alikes (no 0/O, 1/I/L).
create function public.generate_invite_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  code text;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.households where invite_code = code);
  end loop;
  return code;
end;
$$;

create function public.create_household(p_name text, p_people int)
returns public.households
language plpgsql
security definer set search_path = ''
as $$
declare
  home public.households;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if exists (select 1 from public.household_members where user_id = auth.uid()) then
    raise exception 'You already belong to a home';
  end if;

  insert into public.households (name, people_count, invite_code, owner_id)
  values (trim(p_name), p_people, public.generate_invite_code(), auth.uid())
  returning * into home;

  insert into public.household_members (household_id, user_id, role)
  values (home.id, auth.uid(), 'owner');

  return home;
end;
$$;

create function public.join_household(p_code text)
returns public.households
language plpgsql
security definer set search_path = ''
as $$
declare
  home public.households;
  clean text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if exists (select 1 from public.household_members where user_id = auth.uid()) then
    raise exception 'You already belong to a home';
  end if;

  select * into home from public.households where invite_code = clean;
  if home.id is null then
    raise exception 'No home found with that code';
  end if;

  insert into public.household_members (household_id, user_id, role)
  values (home.id, auth.uid(), 'member');

  return home;
end;
$$;

revoke execute on function public.generate_invite_code() from public, anon, authenticated;
revoke execute on function public.create_household(text, int) from public, anon;
revoke execute on function public.join_household(text) from public, anon;
grant execute on function public.create_household(text, int) to authenticated;
grant execute on function public.join_household(text) to authenticated;
