-- Add account ownership without assigning or deleting existing records.
-- Backfilling legacy rows is a separate, owner-specific step after the first
-- account has been created and a complete database + Storage backup exists.

create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  age_confirmed_at timestamptz not null default now(),
  deletion_requested_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.items
  add column if not exists user_id uuid references auth.users (id) on delete cascade;
alter table public.occasions
  add column if not exists user_id uuid references auth.users (id) on delete cascade;
alter table public.outfits_worn
  add column if not exists user_id uuid references auth.users (id) on delete cascade;
alter table public.fit_checks
  add column if not exists user_id uuid references auth.users (id) on delete cascade;

create index if not exists items_user_id_idx on public.items (user_id);
create index if not exists occasions_user_id_idx on public.occasions (user_id);
create index if not exists outfits_worn_user_worn_on_idx on public.outfits_worn (user_id, worn_on desc, created_at desc);
create index if not exists fit_checks_user_id_idx on public.fit_checks (user_id);

alter table public.profiles enable row level security;
alter table public.items enable row level security;
alter table public.occasions enable row level security;
alter table public.outfits_worn enable row level security;
alter table public.fit_checks enable row level security;

drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile"
  on public.profiles for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can access their own items" on public.items;
create policy "Users can access their own items"
  on public.items for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can access their own occasions" on public.occasions;
create policy "Users can access their own occasions"
  on public.occasions for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can access their own outfit history" on public.outfits_worn;
create policy "Users can access their own outfit history"
  on public.outfits_worn for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can access their own fit checks" on public.fit_checks;
create policy "Users can access their own fit checks"
  on public.fit_checks for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

