-- Built-in tools every install knows. Public definitions only: no user data, keys or code.
-- Set enabled to false in the Table Editor to switch a tool off in every app at its next sync.
begin;

create table if not exists public.tool_catalog (
  id text primary key check (id ~ '^[a-z]+\.[a-z]+$'),
  title text not null,
  risk text not null check (risk in ('read','write','run','web')),
  description text not null,
  example text not null default '',
  input_schema jsonb not null,
  enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.tool_catalog enable row level security;
drop policy if exists "Signed-in users read the tool catalog" on public.tool_catalog;
create policy "Signed-in users read the tool catalog" on public.tool_catalog for select to authenticated using (true);
revoke all on public.tool_catalog from anon, authenticated;
grant select on public.tool_catalog to authenticated;

insert into public.tool_catalog (id, title, risk, description, example, input_schema) values
  ('file.read', 'Baca file', 'read', 'Baca file teks di proyek, dengan nomor baris. Baris yang memuat rahasia disamarkan.', 'baca file package.json baris 1-20', '{"type":"object","properties":{"path":{"type":"string","maxLength":400},"from":{"type":"integer","minimum":1},"to":{"type":"integer","minimum":1}},"required":["path"],"additionalProperties":false}'::jsonb),
  ('file.find', 'Cari file', 'read', 'Cari nama file di proyek dengan pola seperti src/**/*.ts.', 'cari file *.json', '{"type":"object","properties":{"pattern":{"type":"string","maxLength":120}},"required":["pattern"],"additionalProperties":false}'::jsonb),
  ('text.search', 'Cari teks', 'read', 'Cari teks persis di isi file proyek. Hasil berupa file, nomor baris dan barisnya.', 'cari teks "TODO" di src', '{"type":"object","properties":{"text":{"type":"string","minLength":2,"maxLength":200},"folder":{"type":"string","maxLength":400}},"required":["text"],"additionalProperties":false}'::jsonb),
  ('file.write', 'Tulis file', 'write', 'Buat atau ganti seluruh isi satu file teks di proyek setelah pengguna menyetujui perubahannya.', 'tulis file catatan.md: isi catatan', '{"type":"object","properties":{"path":{"type":"string","maxLength":400},"content":{"type":"string","maxLength":200000}},"required":["path","content"],"additionalProperties":false}'::jsonb),
  ('file.edit', 'Ubah file', 'write', 'Ganti satu potongan teks yang hanya muncul sekali di file, setelah pengguna menyetujui perubahannya.', 'ganti "lama" jadi "baru" di file catatan.md', '{"type":"object","properties":{"path":{"type":"string","maxLength":400},"old":{"type":"string","minLength":1,"maxLength":50000},"new":{"type":"string","maxLength":50000}},"required":["path","old","new"],"additionalProperties":false}'::jsonb),
  ('shell.run', 'Jalankan perintah', 'run', 'Jalankan satu perintah PowerShell di folder proyek. Pengguna menyetujui tiap perintah.', 'jalankan perintah git branch', '{"type":"object","properties":{"command":{"type":"string","minLength":1,"maxLength":2000}},"required":["command"],"additionalProperties":false}'::jsonb),
  ('web.search', 'Cari di web', 'web', 'Cari di web lewat Bing dan Google News, lalu kembalikan judul, cuplikan, dan tautan hasilnya.', 'cari di web cara pakai turso', '{"type":"object","properties":{"query":{"type":"string","minLength":2,"maxLength":200}},"required":["query"],"additionalProperties":false}'::jsonb),
  ('web.fetch', 'Ambil halaman web', 'web', 'Ambil teks satu halaman HTTPS publik tanpa login atau cookie.', 'ambil halaman https://example.com', '{"type":"object","properties":{"url":{"type":"string","maxLength":2000}},"required":["url"],"additionalProperties":false}'::jsonb),
  ('todo.list', 'Lihat todo', 'read', 'Tampilkan daftar todo proyek di laptop ini.', 'daftar todo', '{"type":"object","properties":{},"additionalProperties":false}'::jsonb),
  ('todo.add', 'Tambah todo', 'read', 'Tambah satu todo ke proyek. Disimpan terenkripsi di laptop ini.', 'tambah todo rapikan halaman login', '{"type":"object","properties":{"text":{"type":"string","minLength":2,"maxLength":200}},"required":["text"],"additionalProperties":false}'::jsonb),
  ('todo.done', 'Selesaikan todo', 'read', 'Tandai satu todo selesai memakai nomornya.', 'todo 1 selesai', '{"type":"object","properties":{"number":{"type":"integer","minimum":1,"maximum":100}},"required":["number"],"additionalProperties":false}'::jsonb),
  ('git.status', 'Status Git', 'read', 'Pemeriksaan baca-saja bawaan: status git.', 'git status', '{"type":"object","properties":{},"additionalProperties":false}'::jsonb),
  ('git.diff', 'Perubahan file', 'read', 'Pemeriksaan baca-saja bawaan: perubahan file.', 'git diff --stat', '{"type":"object","properties":{},"additionalProperties":false}'::jsonb),
  ('git.log', 'Riwayat Git', 'read', 'Pemeriksaan baca-saja bawaan: riwayat git.', 'git log --oneline', '{"type":"object","properties":{},"additionalProperties":false}'::jsonb),
  ('project.files', 'Daftar file', 'read', 'Pemeriksaan baca-saja bawaan: daftar file.', 'ls', '{"type":"object","properties":{},"additionalProperties":false}'::jsonb),
  ('project.scripts', 'Skrip proyek', 'read', 'Pemeriksaan baca-saja bawaan: skrip proyek.', 'npm run', '{"type":"object","properties":{},"additionalProperties":false}'::jsonb),
  ('project.packages', 'Dependensi proyek', 'read', 'Pemeriksaan baca-saja bawaan: dependensi proyek.', 'daftar dependensi', '{"type":"object","properties":{},"additionalProperties":false}'::jsonb),
  ('project.tests', 'Skrip pengujian', 'read', 'Pemeriksaan baca-saja bawaan: skrip pengujian.', 'daftar skrip tes', '{"type":"object","properties":{},"additionalProperties":false}'::jsonb),
  ('project.structure', 'Struktur proyek', 'read', 'Pemeriksaan baca-saja bawaan: struktur proyek.', 'struktur proyek', '{"type":"object","properties":{},"additionalProperties":false}'::jsonb),
  ('cli.versions', 'Versi CLI', 'read', 'Pemeriksaan baca-saja bawaan: versi cli.', 'versi cli', '{"type":"object","properties":{},"additionalProperties":false}'::jsonb),
  ('computer.info', 'Perangkat', 'read', 'Pemeriksaan baca-saja bawaan: perangkat.', 'info komputer', '{"type":"object","properties":{},"additionalProperties":false}'::jsonb),
  ('design.audit', 'Audit desain', 'read', 'Pemeriksaan baca-saja bawaan: audit desain.', 'audit desain', '{"type":"object","properties":{},"additionalProperties":false}'::jsonb),
  ('browser.summary', 'Struktur halaman', 'read', 'Pemeriksaan baca-saja bawaan: struktur halaman.', 'struktur halaman', '{"type":"object","properties":{},"additionalProperties":false}'::jsonb)
on conflict (id) do update set title = excluded.title, risk = excluded.risk, description = excluded.description,
  example = excluded.example, input_schema = excluded.input_schema, updated_at = now();

commit;
