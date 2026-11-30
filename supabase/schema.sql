-- Closet schema. Paste this whole file into Supabase > SQL Editor and run it once.
-- Safe to re-run: tables/indexes use "if not exists" and policies are replaced.
-- New accounts receive their own occasions; `npm run seed` optionally adds sample items.

-- ---------- profiles ----------
create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  age_confirmed_at timestamptz not null default now(),
  deletion_requested_at timestamptz,
  favorite_colors text[] not null default '{}',
  preferred_fits text[] not null default '{}',
  avoid_item_ids uuid[] not null default '{}',
  avoid_subtypes text[] not null default '{}',
  default_occasion_id text,
  default_weather text check (default_weather is null or default_weather in ('hot', 'warm', 'mild', 'cold')),
  created_at timestamptz not null default now()
);

-- ---------- items ----------
create table if not exists public.items (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid references auth.users (id) on delete cascade,
  name          text not null,
  brand         text,
  category      text not null check (category in ('base','mid','jacket','pants','shoes','accessory')),
  subtype       text not null,
  color         text not null check (color in (
                  'white','off_white','cream','beige','light_grey','grey','charcoal','black',
                  'navy','royal_blue','bright_blue','light_blue_denim','mid_blue_denim','dark_blue_denim',
                  'tan','camel','brown','dark_brown','burgundy','olive','red','other')),
  formality     int  not null check (formality between 1 and 5),
  warmth        int  not null check (warmth between 1 and 5),
  fit           text check (fit in ('slim','regular','baggy','oversized')),
  flags         text[] not null default '{}',
  photo_path    text,
  in_wash       boolean not null default false,
  notes         text,
  needs_confirm boolean not null default false,
  created_at    timestamptz not null default now()
);

create index if not exists items_category_idx on public.items (category);
create index if not exists items_user_id_idx on public.items (user_id);

-- ---------- occasions ----------
create table if not exists public.occasions (
  id               text primary key,
  user_id          uuid references auth.users (id) on delete cascade,
  label            text not null,
  target_formality numeric(2,1) not null check (target_formality between 1 and 5),
  strict           boolean not null default false,
  indoor           boolean not null default false,
  notes            text,
  sort_order       int not null default 0   -- order of the chips on the Today screen
);
create index if not exists occasions_user_id_idx on public.occasions (user_id);

-- ---------- outfits_worn ----------
create table if not exists public.outfits_worn (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references auth.users (id) on delete cascade,
  item_ids    uuid[] not null,
  occasion_id text references public.occasions (id) on delete set null,
  weather     text check (weather in ('hot','warm','mild','cold')),
  rating      int check (rating in (-1, 0, 1)),
  worn_on     date not null default current_date,
  created_at  timestamptz not null default now()  -- orders several outfits on the same day
);

create index if not exists outfits_worn_worn_on_idx on public.outfits_worn (worn_on desc, created_at desc);
create index if not exists outfits_worn_item_ids_idx on public.outfits_worn using gin (item_ids);
create index if not exists outfits_worn_user_worn_on_idx on public.outfits_worn (user_id, worn_on desc, created_at desc);

-- ---------- outfit rejections ----------
create table if not exists public.outfit_rejections (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  item_ids    uuid[] not null check (cardinality(item_ids) between 3 and 12),
  occasion_id text not null references public.occasions (id) on delete cascade,
  weather     text not null check (weather in ('hot','warm','mild','cold')),
  created_at  timestamptz not null default now()
);
create index if not exists outfit_rejections_user_context_created_idx
  on public.outfit_rejections (user_id, occasion_id, weather, created_at desc);

-- ---------- outfit plans ----------
create table if not exists public.outfit_plans (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  planned_on  date not null,
  item_ids    uuid[] not null check (cardinality(item_ids) between 1 and 12),
  occasion_id text not null,
  weather     text not null check (weather in ('hot','warm','mild','cold')),
  created_at  timestamptz not null default now(),
  unique (user_id, planned_on)
);

-- ---------- fit_checks ----------
create table if not exists public.fit_checks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references auth.users (id) on delete cascade,
  photo_path  text not null,
  occasion_id text references public.occasions (id) on delete set null,
  ai_result   jsonb not null,
  created_at  timestamptz not null default now()
);
create index if not exists fit_checks_user_id_idx on public.fit_checks (user_id);

-- ---------- lock everything down ----------
-- RLS on with no policies = the public anon key can read/write nothing.
-- The app only talks to Supabase from the server with the service role key, which bypasses RLS.
alter table public.items        enable row level security;
alter table public.occasions    enable row level security;
alter table public.outfits_worn enable row level security;
alter table public.outfit_rejections enable row level security;
alter table public.outfit_plans enable row level security;
alter table public.fit_checks   enable row level security;
alter table public.profiles     enable row level security;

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

drop policy if exists "Users can access their own outfit rejections" on public.outfit_rejections;
create policy "Users can access their own outfit rejections"
  on public.outfit_rejections for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can access their own outfit plans" on public.outfit_plans;
create policy "Users can access their own outfit plans"
  on public.outfit_plans for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can access their own fit checks" on public.fit_checks;
create policy "Users can access their own fit checks"
  on public.fit_checks for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);


-- ---------- storage ----------
-- Private bucket for clothing photos and mirror selfies (max 5 MB, images only).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('clothes', 'clothes', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
