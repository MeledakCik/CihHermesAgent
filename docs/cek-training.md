# Cara cek hasil training dan tool

Semua hasil tersimpan sendiri. Kamu tidak perlu menekan tombol simpan.

## Di aplikasi (paling mudah)

1. Buka **Pengaturan**. Kalau tab Training belum kelihatan, tekan **Mode lanjutan** di kanan atas.
2. Pilih tab **Training**, lalu lihat kartu **Cek hasil training**.
3. Tekan **Uji tool bawaan**. Aplikasi mencoba tool di proyek contoh sementara, bukan di proyekmu. Hasil yang sehat adalah **13/13 lulus**.
4. **Latihan terakhir** menampilkan tanggal dan skor tiap latihan. **Tool tersimpan** menampilkan tool yang dibuat kamu atau model.
5. Tekan **Cek isi cloud** untuk membaca ulang data dari server. Kamu harus sudah masuk dengan Google dan Data proyek harus menyala.

Contoh untuk dicoba di chat:

- `daftar tool`
- `cari file *.tsx`
- `baca file package.json baris 1-20`
- `cari teks "login" di src`
- `cari di web harga emas hari ini`
- `tambah todo cek backup`
- `buat file catatan.md: isi catatan` (minta izin dulu)
- `jalankan perintah npm test` (minta izin dulu)
- `isi folder src`
- `kerangka file src/App.tsx`
- `cek rahasia di proyek`
- `lihat diff`
- `cek situs https://depupstudio.com`
- `jalankan skrip build` (minta izin dulu)
- `commit perubahan: rapikan halaman login` (minta izin dulu)
- `push branch ini` (minta izin dulu)

## Di Turso

1. Masuk ke [app.turso.tech](https://app.turso.tech) dan buka database Cik Hermes.
2. Buka penyunting datanya, lalu pilih salah satu tabel di bawah. Kalau ada kotak SQL, kamu juga bisa menjalankan perintah di sebelahnya.

| Tabel | Isi | Contoh perintah |
| --- | --- | --- |
| `training_runs` | Skor latihan | `SELECT kind, finished_at, passed, total FROM training_runs ORDER BY at DESC LIMIT 20` |
| `tool_results` | Berapa kali tool dipakai dan lulus | `SELECT tool, runs, passed FROM tool_results ORDER BY runs DESC` |
| `saved_tools` | Tool yang dibuat kamu atau model | `SELECT kind, version, uses, passed, failed FROM saved_tools` |
| `tool_catalog` | Daftar tool bawaan | `SELECT id, title, enabled FROM tool_catalog` |

Kode acak di kolom `owner`, `project`, dan `payload` itu **bukan data rusak**. Identitas akun, nama proyek, dan nama tool buatanmu disamarkan supaya tidak terbaca dari dashboard. Skor dan jumlah pemakaian tetap bisa dibaca. Untuk melihat nama tool, pakai tombol **Cek isi cloud** di aplikasi.

## Di Supabase

1. Masuk ke [supabase.com/dashboard](https://supabase.com/dashboard) dan buka proyek CikHermes.
2. Pilih **Table Editor**, lalu tabel `tool_catalog`. Seharusnya ada 36 baris.
3. Kolom `enabled` adalah saklar. Kalau diubah ke `false`, tool itu mati di semua laptop pada sinkronisasi berikutnya.

Supabase hanya menyimpan akun, pemakaian, perangkat, dan daftar tool. Hasil training ada di Turso.

## Kalau kosong

- **Tersimpan di laptop ini saja**: kamu belum masuk, atau Data proyek dimatikan.
- **Server belum diperbarui untuk menerima tool**: server perlu di-deploy dulu.
- **Belum terkirim**: aplikasi mencoba lagi sendiri.
