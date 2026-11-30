create table if not exists public.outfit_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  planned_on date not null,
  item_ids uuid[] not null check (cardinality(item_ids) between 1 and 12),
  occasion_id text not null,
  weather text not null check (weather in ('hot', 'warm', 'mild', 'cold')),
  created_at timestamptz not null default now(),
  unique (user_id, planned_on)
);

alter table public.outfit_plans enable row level security;

drop policy if exists "Users can access their own outfit plans" on public.outfit_plans;
create policy "Users can access their own outfit plans"
  on public.outfit_plans for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
