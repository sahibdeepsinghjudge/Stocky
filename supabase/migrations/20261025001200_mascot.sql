-- Each person picks their own Stocky colour; family members see it next to their name.
alter table public.profiles
  add column mascot text not null default 'classic'
  check (mascot in ('classic', 'mint', 'berry', 'sunset', 'ocean', 'grape', 'lime', 'cocoa'));
