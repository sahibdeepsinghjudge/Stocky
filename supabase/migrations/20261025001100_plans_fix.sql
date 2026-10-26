-- household_unlocked() reads now(), so it must be stable, not immutable.
alter function public.household_unlocked(public.households) stable;
