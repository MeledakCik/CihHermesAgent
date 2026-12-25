# Cik Hermes API

> **Status: opsional, dibekukan sampai 1.0.** Server tetap menyala untuk akun, sinkron, dan “Belajar bersama”. Aplikasi bisa dipakai penuh tanpa masuk akun. Sampai 1.0 hanya ada perbaikan keamanan dan kesalahan.

Backend untuk profil pengguna, penggunaan model, dan latihan proyek. Supabase memverifikasi akun dan menjalankan kebijakan akses per pengguna. Aplikasi desktop menjalankan browser, CLI, dan computer use.

Deployment produksi berada di tim Vercel `meledakciks-projects` dengan nama proyek `cikharmes-be`. Desktop Windows mulai versi 0.1.12 memakai URL ini secara default. [Status API produksi](https://cikharmes-be.vercel.app/api/health)

## Peran Supabase dan Turso mulai 1.3.0

**Supabase** memegang akun, sesi masuk, status akses beta dan statistik penggunaan. **Turso** memegang semua data training dan memori: skor, statistik tool, ingatan proyek, catatan yang disetujui, daftar tool, persetujuan dan contoh latihan. Isi Turso terenkripsi AES-256-GCM dan ID pemilik serta proyek disamarkan dengan HMAC. Baris lesson lama di Supabase tetap dibaca lalu disalin ke Turso, tanpa dihapus.

| Tabel Turso | Isi |
|---|---|
| project_knowledge | Bahasa, teknologi, jenis skrip dan folder dari daftar istilah tetap, hitungan hasil pemeriksaan, catatan yang disetujui |
| training_lessons | Tool dan urutan baca per proyek |
| training_consent | Pilihan **Bantu latih model** beserta versi kebijakan |
| training_examples | Contoh permintaan singkat dari akun yang mengizinkan. Dihapus saat izin dicabut |

`/api/consent` membaca (GET), mengubah (POST) dan menerima contoh (PUT). `DELETE /api/training?all=1` menghapus seluruh data Turso milik akun. Statistik penggunaan di Supabase tidak ikut terhapus. `node --env-file=.env.local scripts/export-examples.mjs hasil.jsonl` menulis contoh dari akun yang izinnya masih berlaku tanpa identitas pemilik. Kebijakan privasi berada di `docs/kebijakan-privasi.md`. Setelah mengubahnya jalankan `npm run build:policy` di akar repositori, dan naikkan versi di `backend/lib/training.ts` serta `electron/consent.cjs` bila kegunaan data berubah.

## Tool dan hasil training 1.5.0

`POST /api/tools` menyimpan definisi tool, hasil tool, dan skor latihan satu proyek. `GET /api/tools?project=<kunci-proyek>` membacanya kembali untuk tombol **Cek isi cloud**. Tabel Turso **saved_tools**, **tool_results**, **training_runs**, dan **tool_catalog** dibuat pada permintaan pertama. Nama dan definisi tool dienkripsi, sedangkan skor dan jumlah pemakaian terbaca.

Katalog 65 tool berasal dari `electron/toolkit.json`. Jalankan `npm run build:catalog` di akar repositori setelah mengubahnya. Migrasi `202612150002_tool_catalog.sql` membuat tabel yang sama di Supabase dan `202612150003_more_tools.sql` serta `202612150004_council_and_work_tools.sql` melengkapi isinya. Deploy server lebih dulu daripada aplikasi, karena server lama menolak hasil dari tool yang belum dikenalnya. Kolom `enabled` di salah satu database dapat mematikan tool, tetapi tidak dapat menambah tool baru ke aplikasi.

## Arsip Turso 1.2.0

Desktop 0.6.1 mengirim hasil lewat `POST /api/training`. API memeriksa sesi Supabase, akses beta dan kunci proyek. Pemilik selalu berasal dari sesi terverifikasi. Gunakan `DELETE /api/training?project=<kunci-proyek>` untuk menghapus arsip akun pada proyek itu. Hentikan sinkronisasi pada perangkat jika tidak ingin arsip dikirim ulang. Penghapusan arsip terpisah dari penghapusan lesson dan data lokal.

Tabel **training_results** menyimpan cuplikan hingga 12 skor latihan agent terakhir dan **tool_stats** memuat jumlah alur, aturan, penggunaan serta perbaikan. Tiap akun dan proyek menyimpan satu cuplikan terbaru per tabel. Perangkat lain dengan riwayat berbeda dapat menggantikan cuplikan skor dan statistik. **codebase_memory** menyimpan penanda teknologi dan hingga 30 urutan langkah baca bila pengguna mengaktifkan memori antarperangkat. Versi memori dibandingkan berdasarkan waktu dan revisi. **training_overflow** tetap dipakai untuk cadangan lesson saat Supabase kehabisan kapasitas.

Di Vercel isi TURSO_DATABASE_URL, TURSO_AUTH_TOKEN dan CIK_TRAINING_KEY dari pengelola rahasia. Kunci terakhir berupa 32 byte acak dalam Base64 untuk enkripsi dan pemetaan ID. Pertahankan nilai itu saat mengganti token Turso. Kehilangannya membuat arsip tidak terbaca. Migrasi produksi saat build membuat tabel jika diperlukan, lalu menguji penyimpanan, pembacaan, isolasi serta pembersihan pada proyek acak sementara. Jangan menaruh rahasia backend di desktop.

Cuplikan hanya memuat metrik dan penanda terbatas. Tidak ada chat, kode, nama file, domain, catatan bebas, atau persetujuan menjalankan alat dalam skema arsip. Penggunaan data untuk melatih model lintas pengguna memerlukan keputusan dan persetujuan terpisah.

## Menjalankan lokal

Gunakan Node.js 24. Salin dua nilai dari proyek Supabase Anda ke .env.local sesuai .env.example.

    npm ci
    npm test
    npm run dev

Server lokal melayani http://127.0.0.1:3000/api/health. Tes menggunakan akun dan data simulasi.

## Mengunggah ke Vercel

1. Unggah isi folder CikHarmesBe ke repositori backend, lalu impor repositori tersebut di Vercel. Pilih **Other** dan gunakan direktori yang berisi package.json sebagai **Root Directory**.
2. Isi **SUPABASE_URL** dan **SUPABASE_PUBLISHABLE_KEY** untuk lingkungan deployment. Endpoint data menggunakan token sesi Supabase pengguna dengan kebijakan RLS.
3. Jalankan migrasi yang masih tertunda di Supabase menurut urutan nama file dalam `supabase/migrations`. Migrasi 202612120003 membatasi tabel cloud ke profil aktif serta menambahkan ID unik untuk pengiriman ulang statistik.
4. Jalankan **Deploy**, lalu kunjungi **/api/health** pada domain hasil deployment. Endpoint **/api/me** mengembalikan 401 sampai menerima token pengguna.
5. Di proyek desktop, isi **VITE_CIKHARMES_API_URL** dengan URL deployment yang diakhiri **/api** sebelum membangun installer.

## Endpoint

| Metode | Rute | Kegunaan |
|---|---|---|
| GET | /api/health | Memeriksa fungsi HTTP |
| GET | /api/me | Membaca profil pengguna yang masuk |
| POST | /api/usage | Mencatat penggunaan yang dilaporkan klien |
| GET, POST | /api/lessons | Membaca atau menyimpan latihan pengguna |
| GET, POST | /api/tools | Membaca atau menyimpan tool dan hasil training |
| DELETE | /api/lessons?workspace=… | Menghapus latihan pengguna di satu proyek |

Semua endpoint data menggunakan header Authorization dengan skema Bearer. Pemeriksaan kesehatan bersifat publik.

## Akses beta dan cadangan

Profil baru memiliki status `waitlist`. Pengelola dapat menetapkan status `active` melalui dashboard Supabase. Profil `suspended` dan `waitlist` hanya bisa memeriksa profil sendiri. API memverifikasi identitas dan status sebelum mengakses data, termasuk cadangan.

Simpan `TURSO_DATABASE_URL` dan `TURSO_AUTH_TOKEN` sebagai secret produksi di Vercel untuk database Turso khusus. URL harus menggunakan skema libsql dan host turso.io. Backend membuat tabel `training_overflow` saat pertama diakses. Bila penulisan latihan ditolak karena kapasitas atau mode baca saja, API memakai Turso dan melaporkan `storage` pada respons. GET menggabungkan dua sumber per pengguna, proyek, dan pola dengan memilih entri terbaru. Nilai `backup` menunjukkan kesiapan cadangan. Hapus entri dengan filter proyek dan pola untuk membersihkan kedua penyimpanan.

Turso menyimpan data latihan yang melimpah. Otentikasi dan profil masih memerlukan Supabase. Kegagalan jaringan, kegagalan otorisasi, dan statistik yang gagal terkirim ditangani oleh antrean desktop. Untuk statistik, kirim UUID `eventId` yang sama pada percobaan ulang.
