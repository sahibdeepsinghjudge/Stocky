-- Daily streak: one row per person per day they updated their groceries.
-- `day` is the phone's local date, so "today" matches what the person sees.
create table public.activity_days (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);

alter table public.activity_days enable row level security;

create policy "Read your own days" on public.activity_days for select to authenticated
  using (user_id = auth.uid());
create policy "Record your own days" on public.activity_days for insert to authenticated
  with check (user_id = auth.uid());
