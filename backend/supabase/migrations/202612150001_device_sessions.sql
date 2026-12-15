-- Device list for "sessions on this account": app version, platform and the names of connected model
-- providers. No keys, tokens or provider logins are stored.
begin;

alter table public.cloud_devices add column if not exists app_version text;
alter table public.cloud_devices add column if not exists platform text;
alter table public.cloud_devices add column if not exists providers text[] not null default '{}';

alter table public.cloud_devices drop constraint if exists cloud_devices_name_length;
alter table public.cloud_devices add constraint cloud_devices_name_length check (char_length(coalesce(name, '')) <= 80);
alter table public.cloud_devices drop constraint if exists cloud_devices_providers_count;
alter table public.cloud_devices add constraint cloud_devices_providers_count check (cardinality(providers) <= 20);

create index if not exists cloud_devices_user_seen_idx on public.cloud_devices (user_id, last_seen_at desc);

commit;
