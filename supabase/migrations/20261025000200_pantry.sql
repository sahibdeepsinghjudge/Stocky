-- Pantry: one global catalog everyone shares, and each home's stock.
--
-- Prediction inputs live on pantry_items:
--   quantity      amount bought, in the item's unit (g / ml / pcs), as of stocked_at
--   daily_use     how much ONE person uses per day (starts from the catalog, learned later)
--   users_count   how many people use it
-- remaining = quantity - daily_use * users_count * days_since(stocked_at)

alter table public.households
  add column low_alert_days int not null default 2 check (low_alert_days between 1 and 7);

create table public.catalog_items (
  id text primary key,
  name text not null,
  emoji text not null,
  category text not null check (category in ('dairy', 'staples', 'spices', 'drinks', 'veggies', 'fruits', 'snacks', 'cleaning', 'personal')),
  unit text not null check (unit in ('g', 'ml', 'pcs')),
  -- For pcs: "egg" or "loaf|loaves" (singular|plural).
  count_noun text,
  -- Pack sizes shown as chips, in unit.
  sizes numeric[] not null,
  -- Typical use by one person per day, in unit.
  daily_use numeric not null check (daily_use > 0),
  -- Other names people search for (Hindi names, brands-as-generic).
  aliases text[] not null default '{}',
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.pantry_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  catalog_id text references public.catalog_items (id),
  name text not null check (char_length(name) between 1 and 40),
  emoji text,
  unit text not null check (unit in ('g', 'ml', 'pcs')),
  count_noun text,
  quantity numeric not null check (quantity >= 0),
  stocked_at timestamptz not null default now(),
  daily_use numeric not null check (daily_use > 0),
  users_count int not null default 1 check (users_count between 1 and 20),
  created_by uuid references public.profiles (id) default auth.uid(),
  updated_at timestamptz not null default now()
);

-- One row per catalog item per home; custom items (no catalog_id) are free-form.
create unique index pantry_items_one_per_catalog on public.pantry_items (household_id, catalog_id) where catalog_id is not null;
create index pantry_items_household on public.pantry_items (household_id);

-- History the learning step will use: every restock, "finished" and correction.
create table public.pantry_events (
  id bigint generated always as identity primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  pantry_item_id uuid not null references public.pantry_items (id) on delete cascade,
  kind text not null check (kind in ('stocked', 'finished', 'adjusted')),
  quantity numeric,
  at timestamptz not null default now(),
  user_id uuid references public.profiles (id) default auth.uid()
);

create index pantry_events_item on public.pantry_events (pantry_item_id, at);

create function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger catalog_items_touch before update on public.catalog_items
  for each row execute function public.touch_updated_at();
create trigger pantry_items_touch before update on public.pantry_items
  for each row execute function public.touch_updated_at();

alter table public.catalog_items enable row level security;
alter table public.pantry_items enable row level security;
alter table public.pantry_events enable row level security;

-- Catalog is read-only for apps; only the service role edits it.
create policy "Anyone signed in can read the catalog"
  on public.catalog_items for select to authenticated
  using (true);

create policy "Home members read pantry"
  on public.pantry_items for select to authenticated
  using (household_id = public.my_household_id());
create policy "Home members add to pantry"
  on public.pantry_items for insert to authenticated
  with check (household_id = public.my_household_id());
create policy "Home members update pantry"
  on public.pantry_items for update to authenticated
  using (household_id = public.my_household_id())
  with check (household_id = public.my_household_id());
create policy "Home members remove from pantry"
  on public.pantry_items for delete to authenticated
  using (household_id = public.my_household_id());

create policy "Home members read history"
  on public.pantry_events for select to authenticated
  using (household_id = public.my_household_id());
create policy "Home members add history"
  on public.pantry_events for insert to authenticated
  with check (household_id = public.my_household_id());

-- Live sync between family phones. Full identity so deletes reach other devices.
alter table public.pantry_items replica identity full;
alter publication supabase_realtime add table public.pantry_items;
