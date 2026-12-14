-- Connector tokens: let an assistant (Claude's custom connector) reach one person's home
-- through the stocky-mcp Edge Function.
--
-- The token is a long random secret shown once; only its SHA-256 is stored. The function
-- looks the hash up, then acts for that person in the home they belong to right now,
-- so leaving a home or deleting the account cuts the connector off too.

create table public.connector_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  token_hash text not null unique,
  label text not null default 'Claude' check (char_length(label) between 1 and 40),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

create index connector_tokens_user on public.connector_tokens (user_id);

alter table public.connector_tokens enable row level security;

-- People can see (not read back) their own tokens; rows are only made by the functions below.
create policy "See your own connector tokens"
  on public.connector_tokens for select to authenticated
  using (user_id = auth.uid());

create policy "Remove your own connector tokens"
  on public.connector_tokens for delete to authenticated
  using (user_id = auth.uid());

-- 'stk_' + 64 hex characters (two v4 UUIDs: 244 random bits).
create function public.new_connector_token(p_user uuid, p_label text)
returns text
language plpgsql
volatile
security definer set search_path = ''
as $$
declare
  token text := 'stk_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  insert into public.connector_tokens (user_id, token_hash, label)
  values (p_user, encode(sha256(convert_to(token, 'UTF8')), 'hex'), coalesce(nullif(trim(p_label), ''), 'Claude'));
  return token;
end;
$$;

-- From the app: make a token for yourself. Returned once; store it nowhere else.
create function public.create_connector_token(p_label text default 'Claude')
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
  return public.new_connector_token(auth.uid(), p_label);
end;
$$;

-- From the Supabase SQL editor (service role / postgres only):
--   select public.issue_connector_token('you@example.com');
create function public.issue_connector_token(p_email text, p_label text default 'Claude')
returns text
language plpgsql
volatile
security definer set search_path = ''
as $$
declare
  who uuid;
begin
  select id into who from auth.users where lower(email) = lower(trim(p_email));
  if who is null then
    raise exception 'No Stocky account with that email';
  end if;
  if not exists (select 1 from public.household_members where user_id = who) then
    raise exception 'That account has not created or joined a home yet';
  end if;
  return public.new_connector_token(who, p_label);
end;
$$;

revoke execute on function public.new_connector_token(uuid, text) from public, anon, authenticated;
revoke execute on function public.issue_connector_token(text, text) from public, anon, authenticated;
revoke execute on function public.create_connector_token(text) from public, anon;
grant execute on function public.create_connector_token(text) to authenticated;
