-- The home's shared shopping list. Rows are deleted once bought items are restocked.
create table public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  -- Set when it came from the pantry; null for things the home doesn't track yet.
  pantry_item_id uuid references public.pantry_items (id) on delete set null,
  catalog_id text references public.catalog_items (id),
  name text not null check (char_length(name) between 1 and 40),
  emoji text,
  unit text not null check (unit in ('g', 'ml', 'pcs')),
  count_noun text,
  amount numeric not null check (amount > 0),
  done boolean not null default false,
  added_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now()
);

create index shopping_items_household on public.shopping_items (household_id);
-- An item is on the list at most once.
create unique index shopping_items_one_per_pantry_item on public.shopping_items (household_id, pantry_item_id) where pantry_item_id is not null;
create unique index shopping_items_one_per_catalog on public.shopping_items (household_id, catalog_id) where catalog_id is not null;

alter table public.shopping_items enable row level security;

create policy "Home members read list" on public.shopping_items for select to authenticated
  using (household_id = public.my_household_id());
create policy "Home members add to list" on public.shopping_items for insert to authenticated
  with check (household_id = public.my_household_id());
create policy "Home members update list" on public.shopping_items for update to authenticated
  using (household_id = public.my_household_id()) with check (household_id = public.my_household_id());
create policy "Home members remove from list" on public.shopping_items for delete to authenticated
  using (household_id = public.my_household_id());

alter table public.shopping_items replica identity full;
alter publication supabase_realtime add table public.shopping_items;
