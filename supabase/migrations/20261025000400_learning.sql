-- Usage learning: each home's daily_use drifts toward what it actually uses.
alter table public.pantry_items
  add column auto_learn boolean not null default true,
  -- How many real observations shaped daily_use (0 = still the catalog's guess).
  add column learned_count int not null default 0;

-- The rate we observed at that moment, so learning is auditable later.
alter table public.pantry_events
  add column observed_daily_use numeric;
