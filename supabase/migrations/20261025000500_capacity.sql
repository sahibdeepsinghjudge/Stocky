-- "Full" for the stock meter: the total right after the last stock-up.
-- Level corrections reset quantity/stocked_at (the burn-down baseline) but keep capacity,
-- so "about half left" still shows a half-full meter.
alter table public.pantry_items add column capacity numeric check (capacity > 0);
update public.pantry_items set capacity = quantity where quantity > 0;
