create table if not exists public.outfit_rejections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  item_ids uuid[] not null check (cardinality(item_ids) between 3 and 12),
  occasion_id text not null references public.occasions (id) on delete cascade,
  weather text not null check (weather in ('hot','warm','mild','cold')),
  created_at timestamptz not null default now()
);

create index if not exists outfit_rejections_user_context_created_idx
  on public.outfit_rejections (user_id, occasion_id, weather, created_at desc);

alter table public.outfit_rejections enable row level security;

drop policy if exists "Users can access their own outfit rejections" on public.outfit_rejections;
create policy "Users can access their own outfit rejections"
  on public.outfit_rejections for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
