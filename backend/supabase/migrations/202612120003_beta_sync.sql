begin;

alter table public.cloud_usage_events add column if not exists event_id uuid;
create unique index if not exists cloud_usage_event_key on public.cloud_usage_events(user_id, event_id);

do $$
declare target text;
begin
  foreach target in array array['cloud_lessons','cloud_usage_events','cloud_devices','cloud_remote_jobs'] loop
    execute format('drop policy if exists beta_access on public.%I', target);
    execute format('create policy beta_access on public.%I as restrictive for all to authenticated
      using (exists (select 1 from public.portal_profiles where user_id = (select auth.uid()) and access_status = ''active''))
      with check (exists (select 1 from public.portal_profiles where user_id = (select auth.uid()) and access_status = ''active''))', target);
  end loop;
end $$;
commit;
