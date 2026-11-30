alter table public.profiles
  add column if not exists favorite_colors text[] not null default '{}',
  add column if not exists preferred_fits text[] not null default '{}',
  add column if not exists avoid_item_ids uuid[] not null default '{}',
  add column if not exists avoid_subtypes text[] not null default '{}',
  add column if not exists default_occasion_id text,
  add column if not exists default_weather text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_default_weather_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_default_weather_check
      check (default_weather is null or default_weather in ('hot', 'warm', 'mild', 'cold'));
  end if;
end
$$;
