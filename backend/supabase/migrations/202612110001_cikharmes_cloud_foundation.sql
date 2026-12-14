begin;

create table if not exists public.portal_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  access_status text not null default 'waitlist'
    check (access_status in ('waitlist', 'active', 'suspended')),
  created_at timestamptz not null default now()
);

alter table public.portal_profiles enable row level security;
grant select on public.portal_profiles to authenticated;

drop policy if exists "Users can read their own CikHarmes profile"
  on public.portal_profiles;

create policy "Users can read their own CikHarmes profile"
  on public.portal_profiles
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.portal_models (
  id text primary key,
  provider text not null,
  model_id text not null,
  display_name text not null,
  description text,
  capabilities text[] not null default array['chat']::text[],
  enabled boolean not null default false,
  created_at timestamptz not null default now(),
  unique (provider, model_id)
);

alter table public.portal_models enable row level security;
grant select on public.portal_models to authenticated;

drop policy if exists "Signed-in users can see enabled models"
  on public.portal_models;

create policy "Signed-in users can see enabled models"
  on public.portal_models
  for select
  to authenticated
  using (enabled);

create or replace function public.create_cikharmes_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.portal_profiles (user_id, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name')
  );
  return new;
end;
$$;

revoke all on function public.create_cikharmes_profile() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_create_cikharmes_profile on auth.users;

create trigger on_auth_user_created_create_cikharmes_profile
  after insert on auth.users
  for each row execute function public.create_cikharmes_profile();

commit;
