-- Growth: friend referrals ("give 5, get 5") and public previews for invite links.
--
-- Every home gets a referral_code, separate from its invite_code: the invite code lets
-- someone into your pantry, the referral code only says "Aman's Home sent me" and is safe
-- to put at the bottom of a shopping list or in a WhatsApp group.
--
-- When a new home claims a referral, both homes get 5 extra free items (bonus_items).
-- The referrer's bonus stops growing at 25 (5 friends). Only these functions write it.

alter table public.households
  add column referral_code text unique,
  add column referred_by uuid references public.households (id) on delete set null,
  add column bonus_items int not null default 0 check (bonus_items between 0 and 100);

-- Same alphabet as invite codes, checked for uniqueness against both kinds of code so a
-- code can never be read as the other kind.
create function public.generate_referral_code()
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
    exit when not exists (select 1 from public.households where referral_code = code or invite_code = code);
  end loop;
  return code;
end;
$$;

-- Invite codes now also steer clear of referral codes.
create or replace function public.generate_invite_code()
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
    exit when not exists (select 1 from public.households where invite_code = code or referral_code = code);
  end loop;
  return code;
end;
$$;

update public.households set referral_code = public.generate_referral_code() where referral_code is null;
alter table public.households alter column referral_code set not null;

create function public.set_referral_code()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.referral_code is null then
    new.referral_code := public.generate_referral_code();
  end if;
  return new;
end;
$$;

create trigger households_referral_code before insert on public.households
  for each row execute function public.set_referral_code();

-- The free limit grows with the home's referral bonus.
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
     and (select count(*) from public.pantry_items where household_id = new.household_id) >= 15 + home.bonus_items then
    raise exception 'FREE_LIMIT' using hint = 'Unlock Stocky to track more items';
  end if;
  return new;
end;
$$;

-- A new home (made in the last 14 days, by its owner) says who referred it, once.
-- Returns the referring home's name, for "You and Aman's Home both got 5 more items".
create function public.claim_referral(p_code text)
returns text
language plpgsql
security definer set search_path = ''
as $$
declare
  mine public.households;
  theirs public.households;
  clean text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  select h.* into mine
    from public.households h
    join public.household_members m on m.household_id = h.id
   where m.user_id = auth.uid() and m.role = 'owner'
   for update of h;
  if mine.id is null then
    raise exception 'Only whoever set up the home can use a referral';
  end if;
  if mine.referred_by is not null then
    raise exception 'This home already used a referral';
  end if;
  if mine.created_at < now() - interval '14 days' then
    raise exception 'Referrals are for new homes';
  end if;

  select * into theirs from public.households where referral_code = clean for update;
  if theirs.id is null then
    raise exception 'No home found with that referral';
  end if;
  if theirs.id = mine.id then
    raise exception 'You can''t refer your own home';
  end if;

  update public.households set referred_by = theirs.id, bonus_items = bonus_items + 5 where id = mine.id;
  update public.households set bonus_items = least(bonus_items + 5, 25) where id = theirs.id and bonus_items < 25;
  return theirs.name;
end;
$$;

-- How many new homes this home has brought in.
create function public.referral_count()
returns int
language sql
stable
security definer set search_path = ''
as $$
  select count(*)::int from public.households where referred_by = public.my_household_id()
$$;

-- What a link preview may show before anyone signs in: the home's name and how many
-- people are in it. Only someone holding the code can ask, and the code was shared on purpose.
create function public.invite_preview(p_code text)
returns table (kind text, home_name text, members int)
language sql
stable
security definer set search_path = ''
as $$
  with clean as (select upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) as code)
  select case when h.invite_code = clean.code then 'family' else 'referral' end,
         h.name,
         (select count(*)::int from public.household_members m where m.household_id = h.id)
    from public.households h, clean
   where length(clean.code) = 6 and (h.invite_code = clean.code or h.referral_code = clean.code)
   limit 1
$$;

revoke execute on function public.generate_referral_code() from public, anon, authenticated;
revoke execute on function public.set_referral_code() from public, anon, authenticated;
revoke execute on function public.claim_referral(text) from public, anon;
revoke execute on function public.referral_count() from public, anon;
revoke execute on function public.invite_preview(text) from public;
grant execute on function public.claim_referral(text) to authenticated;
grant execute on function public.referral_count() to authenticated;
grant execute on function public.invite_preview(text) to anon, authenticated;
