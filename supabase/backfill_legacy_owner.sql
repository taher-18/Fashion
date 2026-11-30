-- Assign existing Closet records to the first account.
-- Run only after the account exists and after confirming profiles has exactly
-- one row. The transaction preserves all records and stops if ownership is
-- ambiguous or any rows remain unassigned.
begin;

do $$
declare
  owner_id uuid;
  profile_count integer;
begin
  select count(*) into profile_count from public.profiles;
  if profile_count <> 1 then
    raise exception 'Expected exactly one profile before assigning existing records; found %', profile_count;
  end if;

  select user_id into owner_id from public.profiles;

  update public.items set user_id = owner_id where user_id is null;
  update public.occasions set user_id = owner_id where user_id is null;
  update public.outfits_worn set user_id = owner_id where user_id is null;
  update public.fit_checks set user_id = owner_id where user_id is null;

  if exists (select 1 from public.items where user_id is null)
     or exists (select 1 from public.occasions where user_id is null)
     or exists (select 1 from public.outfits_worn where user_id is null)
     or exists (select 1 from public.fit_checks where user_id is null) then
    raise exception 'Some existing records remain unassigned; no changes were committed';
  end if;

  alter table public.items alter column user_id set not null;
  alter table public.occasions alter column user_id set not null;
  alter table public.outfits_worn alter column user_id set not null;
  alter table public.fit_checks alter column user_id set not null;
end
$$;

commit;
