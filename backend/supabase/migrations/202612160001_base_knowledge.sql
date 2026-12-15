-- What Cik Hermes knows about itself, answered without a model. Public text only: no user data or keys.
-- Edit an answer or set enabled to false in the Table Editor; every app picks it up within a day.
begin;

create table if not exists public.base_knowledge (
  id text primary key check (id ~ '^[a-z-]{3,40}$'),
  title text not null check (length(title) <= 80),
  keys jsonb not null,
  answer text not null check (length(answer) <= 900),
  enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.base_knowledge enable row level security;
drop policy if exists "Signed-in users read the base knowledge" on public.base_knowledge;
create policy "Signed-in users read the base knowledge" on public.base_knowledge for select to authenticated using (true);
revoke all on public.base_knowledge from anon, authenticated;
grant select on public.base_knowledge to authenticated;

insert into public.base_knowledge (id, title, keys, answer) values
  ('model-sambung', 'Menyambungkan model', '["cara|gimana|bagaimana","sambung|hubung|connect|tambah","model|akun|gemini|groq|chatgpt|codex|copilot|claude|api key"]'::jsonb, 'Buka **Pengaturan → Akun & model**. Untuk ChatGPT atau GitHub Copilot, klik **Hubungkan** lalu login. Untuk Gemini, Groq, Claude, dan lainnya, tempel API key kamu lalu klik **Simpan**. API key hanya disimpan terenkripsi di laptop ini.'),
  ('model-gratis', 'Model gratis', '["gratis|free","model|api key|gemini|groq"]'::jsonb, 'Groq dan Gemini punya jatah gratis dengan API key dari akunmu sendiri, dan jumlahnya ditentukan mereka. Sambungkan keduanya di **Pengaturan → Akun & model**, jadi kalau satu habis, Cik Hermes pindah ke yang lain.'),
  ('kuota-habis', 'Kalau kuota habis', '["kenapa|gimana|bagaimana|kalau|kalo","kuota|jatah|limit|token","habis|abis|kena|penuh"]'::jsonb, 'Cik Hermes pindah ke model lain yang kamu sambungkan, lalu ke otak lokal kalau sudah diunduh. Tanpa keduanya, hal dasar tetap jalan: pengingat, aksi Windows, hitungan, mode kerja, dan tool bawaan. Atur di **Pengaturan → Akun & model**.'),
  ('batas-harian', 'Batas token harian', '["apa|kenapa|cara|gimana|ubah","batas|limit","harian|per hari|tugas"]'::jsonb, 'Batas harian hanya untuk tugas yang memakai tool, file, atau agent. Obrolan biasa tidak punya batas dari aplikasi, tetapi kuota penyedia modelnya tetap berlaku. Ubah angkanya di **Pengaturan → Akun & model → Pemakaian token**.'),
  ('otak-lokal', 'Otak lokal', '["apa|cara|gimana|bagaimana|bisa","otak lokal|model lokal|tanpa internet|offline"]'::jsonb, 'Otak lokal adalah model kecil yang berjalan di laptopmu, tanpa kuota dan tanpa internet setelah diunduh. Jawabannya lebih sederhana daripada model cloud, jadi dipakai sebagai cadangan. Unduh atau hapus di **Pengaturan → Akun & model → Otak lokal**.'),
  ('flash-pro', 'Flash dan pro', '["beda|apa itu|pilih","flash|pro","cik|mode|model"]'::jsonb, '**cik-flash-v1** mengutamakan jawaban cepat. **cik-pro-v1** mulai dari model terkuat yang tersambung dan memberinya waktu berpikir lebih lama. Keduanya memakai model yang kamu sambungkan, bukan model latihan sendiri.'),
  ('mode-rutinitas', 'Mode dan rutinitas', '["cara|gimana|bagaimana|apa itu","mode kerja|rutinitas|mode belajar"]'::jsonb, 'Tulis isinya sekali, misalnya **atur mode kerja: buka vscode, chrome, spotify, jangan ganggu**. Setelah itu cukup bilang **mode kerja**, dan **selesai kerja** untuk mengembalikan notifikasi.'),
  ('ringkasan-pagi', 'Ringkasan pagi', '["cara|gimana|bagaimana|apa itu","ringkasan pagi|briefing pagi"]'::jsonb, 'Bilang **ringkasan pagi jam 7** supaya muncul tiap hari, atau **ringkasan pagi** untuk melihatnya sekarang. Isinya cuaca, jadwal, pengingat, dan email penting kalau akun Google sudah tersambung. Bilang **kotaku Bandung** untuk mengatur kota.'),
  ('google', 'Google Calendar dan Gmail', '["cara|gimana|bagaimana|bisa","google calendar|kalender|gmail|akun google","sambung|hubung|connect|pakai|baca"]'::jsonb, 'Buka **Pengaturan → Akun & model → Google Calendar dan Gmail**, lalu ikuti langkah di **Cara menyiapkan file client**. Setelah tersambung, coba **jadwal hari ini** atau **cek email penting**.'),
  ('pengingat', 'Pengingat', '["cara|gimana|bagaimana","pengingat|reminder|alarm|timer"]'::jsonb, 'Tulis seperti biasa, misalnya **ingetin aku besok jam 7 minum obat**, **alarm jam 5**, atau **timer 10 menit**. Pengingat berbunyi selama Cik Hermes menyala, termasuk saat di tray.'),
  ('bar-cepat', 'Bar tanya cepat', '["cara|gimana|apa itu|bagaimana","bar tanya|tanya cepat|alt spasi|pintasan"]'::jsonb, 'Tekan **Alt+Spasi** di mana saja untuk membuka bar tanya cepat. Pintasannya bisa diganti di **Pengaturan → Komputer**.'),
  ('suara', 'Perintah suara', '["cara|gimana|bagaimana|bisa","suara|ngomong|bicara|hai cik"]'::jsonb, 'Klik ikon mikrofon lalu bicara, atau nyalakan **Hai Cik** di **Pengaturan → Komputer**. Suaramu dikenali di laptop ini dan rekamannya tidak dikirim ke server.'),
  ('privasi', 'Privasi data', '["data|chat|api key|privasi","disimpan|simpan|aman|dikirim|privasi","mana|apa|apakah|aman|dimana"]'::jsonb, 'Isi chat dan API key tetap di laptop ini. Permintaanmu dikirim ke penyedia model yang menjawab. Isi kalender dan email tidak dikirim ke model. Kebijakan lengkap ada di Pengaturan.')
on conflict (id) do nothing;

commit;
