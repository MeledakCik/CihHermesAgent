begin;

create table if not exists public.cloud_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  hwid_hash text not null,
  name text,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, hwid_hash)
);

create table if not exists public.cloud_usage_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  model_id text,
  estimated_tokens integer not null default 0 check (estimated_tokens >= 0),
  tool_calls integer not null default 0 check (tool_calls >= 0),
  duration_ms integer not null default 0 check (duration_ms >= 0),
  success boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.cloud_lessons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_path text not null,
  pattern text not null,
  instruction text not null,
  success boolean not null default false,
  uses integer not null default 0 check (uses >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, workspace_path, pattern)
);

create table if not exists public.cloud_remote_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid references public.cloud_devices(id) on delete set null,
  status text not null default 'queued' check (status in ('queued','leased','running','paused','completed','failed','cancelled')),
  prompt_redacted text not null,
  result_summary text,
  budget_tokens integer not null default 120000,
  budget_minutes integer not null default 90,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists cloud_usage_user_created_idx on public.cloud_usage_events (user_id, created_at desc);
create index if not exists cloud_lessons_user_updated_idx on public.cloud_lessons (user_id, updated_at desc);
create index if not exists cloud_remote_jobs_status_idx on public.cloud_remote_jobs (status, created_at desc);

alter table public.cloud_devices enable row level security;
alter table public.cloud_usage_events enable row level security;
alter table public.cloud_lessons enable row level security;
alter table public.cloud_remote_jobs enable row level security;

drop policy if exists "Users manage own devices" on public.cloud_devices;
create policy "Users manage own devices" on public.cloud_devices for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "Users read own usage" on public.cloud_usage_events;
create policy "Users read own usage" on public.cloud_usage_events for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Users insert own usage" on public.cloud_usage_events;
create policy "Users insert own usage" on public.cloud_usage_events for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage own lessons" on public.cloud_lessons;
create policy "Users manage own lessons" on public.cloud_lessons for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage own remote jobs" on public.cloud_remote_jobs;
create policy "Users manage own remote jobs" on public.cloud_remote_jobs for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.cloud_devices to authenticated;
grant select, insert on public.cloud_usage_events to authenticated;
grant select, insert, update, delete on public.cloud_lessons to authenticated;
grant select, insert, update, delete on public.cloud_remote_jobs to authenticated;

commit;
