-- The publishable key and an account's own session are enough to call the database API directly, without the
-- backend and its limits. Row level security already keeps accounts apart. This adds what the backend checks:
-- who may do what, how long a text may be and how much one account may store.
begin;

-- Only what the app uses. Nobody needs these tables before signing in.
revoke all on public.portal_profiles, public.portal_models, public.cloud_devices, public.cloud_usage_events,
  public.cloud_lessons, public.cloud_remote_jobs from anon, authenticated;
grant select on public.portal_profiles, public.portal_models to authenticated;
grant select, insert, update, delete on public.cloud_devices, public.cloud_lessons to authenticated;
grant select, insert on public.cloud_usage_events to authenticated;
-- cloud_remote_jobs was never used by a released version, so it stays closed.

-- "not valid" leaves existing rows alone and checks every new or changed one.
alter table public.cloud_lessons drop constraint if exists cloud_lessons_sizes;
alter table public.cloud_lessons add constraint cloud_lessons_sizes check (
  char_length(workspace_path) between 1 and 1024 and char_length(pattern) between 1 and 500
  and char_length(instruction) between 1 and 2000 and uses <= 100000) not valid;

alter table public.cloud_usage_events drop constraint if exists cloud_usage_events_sizes;
alter table public.cloud_usage_events add constraint cloud_usage_events_sizes check (
  char_length(provider) <= 80 and char_length(coalesce(model_id, '')) <= 160
  and estimated_tokens <= 10000000 and tool_calls <= 100000 and duration_ms <= 86400000) not valid;

alter table public.cloud_devices drop constraint if exists cloud_devices_sizes;
alter table public.cloud_devices add constraint cloud_devices_sizes check (
  hwid_hash ~ '^[0-9a-f]{64}$' and char_length(coalesce(app_version, '')) <= 32
  and char_length(coalesce(platform, '')) <= 32 and char_length(array_to_string(providers, ',')) <= 400) not valid;

-- The server's clock decides when an event happened, so an old date cannot be used to pass the daily limit.
create or replace function public.stamp_usage_event() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.created_at := now();
  return new;
end;
$$;
drop trigger if exists stamp_usage_event on public.cloud_usage_events;
create trigger stamp_usage_event before insert on public.cloud_usage_events
  for each row execute function public.stamp_usage_event();

-- Far above normal use. Runs as the caller, so it only ever counts the caller's own rows.
create or replace function public.check_account_limit() returns trigger
language plpgsql set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  used bigint;
begin
  if me is null then return null; end if;
  if tg_table_name = 'cloud_usage_events' then
    select count(*) into used from public.cloud_usage_events where user_id = me and created_at > now() - interval '1 day';
  elsif tg_table_name = 'cloud_devices' then
    select count(*) into used from public.cloud_devices where user_id = me;
  else
    select count(*) into used from public.cloud_lessons where user_id = me;
  end if;
  if used > tg_argv[0]::bigint then
    raise exception 'account limit reached' using errcode = '54000';
  end if;
  return null;
end;
$$;
revoke all on function public.stamp_usage_event(), public.check_account_limit() from public, anon, authenticated;

drop trigger if exists limit_usage on public.cloud_usage_events;
create trigger limit_usage after insert on public.cloud_usage_events
  for each statement execute function public.check_account_limit(5000);
drop trigger if exists limit_devices on public.cloud_devices;
create trigger limit_devices after insert on public.cloud_devices
  for each statement execute function public.check_account_limit(50);
drop trigger if exists limit_lessons on public.cloud_lessons;
create trigger limit_lessons after insert on public.cloud_lessons
  for each statement execute function public.check_account_limit(5000);

-- A name comes from the sign-in provider's profile and had no limit.
create or replace function public.create_cikharmes_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.portal_profiles (user_id, display_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), 120));
  return new;
end;
$$;
revoke all on function public.create_cikharmes_profile() from public, anon, authenticated;

commit;
