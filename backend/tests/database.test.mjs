import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

test('migrations restore existing accounts and isolate data between signed-in users', async t => {
  const database = await PGlite.create()
  t.after(() => database.close())
  const alice = '00000000-0000-4000-8000-000000000001'
  const bob = '00000000-0000-4000-8000-000000000002'
  // Supply the Auth schema and roles that Supabase creates before application migrations.
  await database.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated;
  `)
  await database.query('insert into auth.users values ($1, $2::jsonb)', [alice, '{"name":"Alice"}'])

  const folder = new URL('../supabase/migrations/', import.meta.url)
  for (const filename of (await readdir(folder)).filter(name => name.endsWith('.sql')).sort()) {
    await database.exec(await readFile(new URL(filename, folder), 'utf8'))
  }
  await database.query('insert into auth.users values ($1, $2::jsonb)', [bob, '{"name":"Bob"}'])
  await database.exec('set role authenticated')

  const setUser = id => database.query("select set_config('request.jwt.claim.sub', $1, false)", [id])
  const insertLesson = id => database.query(
    'insert into public.cloud_lessons (user_id, workspace_path, pattern, instruction) values ($1, $2, $3, $4)',
    [id, 'Shared project name', 'Schedule', 'Read the project calendar'],
  )
  await setUser(alice)
  assert.deepEqual((await database.query('select display_name from public.portal_profiles')).rows, [{ display_name: 'Alice' }])
  // Everyone signed in can read the tool list. Only the project owner can change it.
  assert.equal((await database.query('select id from public.tool_catalog where enabled')).rows.length, 83)
  await assert.rejects(database.exec('update public.tool_catalog set enabled=false'), { code: '42501' })
  assert.equal((await database.query('select id from public.base_knowledge where enabled')).rows.length, 91)
  await assert.rejects(database.exec('update public.base_knowledge set enabled=false'), { code: '42501' })
  await assert.rejects(insertLesson(alice), { code: '42501' })
  await assert.rejects(database.exec("update public.portal_profiles set access_status='active'"), { code: '42501' })
  await database.exec("reset role; update public.portal_profiles set access_status='active'; set role authenticated")
  await insertLesson(alice)
  for (let i = 0; i < 2; i++) {
    await database.query('insert into public.cloud_usage_events (user_id, provider, event_id) values ($1, $2, $3) on conflict(user_id,event_id) do nothing', [alice, 'local', alice])
  }
  assert.equal((await database.query('select id from public.cloud_usage_events')).rows.length, 1)
  await setUser(bob)
  assert.deepEqual((await database.query('select display_name from public.portal_profiles')).rows, [{ display_name: 'Bob' }])
  assert.equal((await database.query('select id from public.cloud_usage_events')).rows.length, 0)
  assert.equal((await database.query('select id from public.cloud_lessons')).rows.length, 0)
  assert.equal((await database.query('delete from public.cloud_lessons')).affectedRows, 0)
  await assert.rejects(insertLesson(alice), { code: '42501' })
  await insertLesson(bob)
  await setUser(alice)
  assert.deepEqual((await database.query('select user_id from public.cloud_lessons')).rows, [{ user_id: alice }])
  await database.exec("reset role; update public.portal_profiles set access_status='suspended'; set role authenticated")
  assert.equal((await database.query('select id from public.cloud_lessons')).rows.length, 0)
  await assert.rejects(insertLesson(alice), { code: '42501' })
  // The limits hold for someone who calls the database API directly, without the backend.
  await database.exec("reset role; update public.portal_profiles set access_status='active'; set role authenticated")
  const usage = (n, provider = 'x') => database.query("insert into public.cloud_usage_events (user_id, provider, created_at) select $1, $2, '2001-01-01' from generate_series(1, $3::int)", [alice, provider, n])
  await usage(1)
  assert.equal((await database.query("select id from public.cloud_usage_events where created_at < now() - interval '1 day'")).rows.length, 0)
  await assert.rejects(usage(1, 'x'.repeat(81)), { code: '23514' })
  await assert.rejects(usage(5000), { code: '54000' })
  const device = (from, to) => database.query("insert into public.cloud_devices (user_id, hwid_hash) select $1, lpad(to_hex(i), 64, '0') from generate_series($2::int, $3::int) i", [alice, from, to])
  await device(1, 50)
  await assert.rejects(device(51, 51), { code: '54000' })
  await assert.rejects(database.query("insert into public.cloud_devices (user_id, hwid_hash) values ($1, 'x')", [alice]), { code: '23514' })
  await assert.rejects(database.query("insert into public.cloud_lessons (user_id, workspace_path, pattern, instruction) values ($1, 'p', 'q', repeat('x', 2001))", [alice]), { code: '23514' })
  await assert.rejects(database.query("insert into public.cloud_remote_jobs (user_id, prompt_redacted) values ($1, 'x')", [alice]), { code: '42501' })
  await setUser(bob)
  await insertLesson(bob).catch(error => assert.equal(error.code, '23505'))
  await database.query("insert into public.cloud_usage_events (user_id, provider) values ($1, 'x')", [bob])
  await database.exec('reset role; set role anon')
  for (const table of ['portal_profiles', 'cloud_devices', 'cloud_usage_events', 'cloud_lessons', 'cloud_remote_jobs', 'tool_catalog', 'base_knowledge'])
    await assert.rejects(database.exec('select * from public.' + table), { code: '42501' }, table)
})
