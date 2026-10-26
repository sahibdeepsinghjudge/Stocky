-- Set when someone finishes onboarding (after creating/joining a home and seeing the invite step).
alter table public.profiles add column onboarded_at timestamptz;
