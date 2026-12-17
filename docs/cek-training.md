# Cara cek hasil training dan tool

Semua hasil tersimpan sendiri. Kamu tidak perlu menekan tombol simpan.

Ketik **Latihan agent** di chat untuk mencoba 41 skenario sintetis. Empat skenario terbaru memeriksa jendela dan fokus HP. Latihan ini menguji keputusan aplikasi. Bobot model tetap sama.

## Di aplikasi (paling mudah)

1. Buka **Pengaturan**. Kalau tab Training belum kelihatan, tekan **Mode lanjutan** di kanan atas.
2. Pilih tab **Training**, lalu lihat kartu **Cek hasil training**.
3. Tekan **Uji tool bawaan**. Aplikasi mencoba tool di proyek contoh sementara, bukan di proyekmu. Hasil yang sehat adalah **48/48 lulus**.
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

Riset dan mutu (dari plugin Hermes Council):

- `mulai riset: apakah pengingat SMS mengurangi pasien tidak hadir`
- `audit riset`
- `cek kontras #777777 di #FFFFFF`
- `bandingkan rasio 200/1000 dengan 150/1000 janji temu`
- `cek gaya tulisan: Di era digital, aplikasi kami sangat cepat.`
- `audit plugin plugins/contoh`

Untuk pekerjaan sehari-hari:

- Guru: `rekap nilai nilai-kelas.csv kkm 75`, `analisis soal jawaban.csv kunci ABCDA`, `bagi 4 kelompok dari siswa.xlsx`
- IT: `hitung subnet 192.168.1.10/26`, `cek cron 30 7 * * 1-5`, `cek log server.log`, `encode base64 halo`
- Keuangan dan usaha: `hitung cicilan 100 juta bunga 12% 24 bulan`, `hitung harga jual modal 10.000 margin 20%`, `terbilang 1.250.000`
- Kantor dan teknik: `hitung hari kerja 2026-12-01 sampai 2026-12-31`, `konversi 5 km ke m`
- Peneliti dan penulis: `hitung sampel populasi 1000 galat 5%`, `ringkas data penjualan.csv`, `statistik tulisan draf.md`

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
2. Pilih **Table Editor**, lalu tabel `tool_catalog`. Jumlah baris dapat berbeda dari katalog Turso. Periksa juga angka katalog lewat **Cek isi cloud**.
3. Kolom `enabled` adalah saklar. Kalau diubah ke `false`, tool itu mati di semua laptop pada sinkronisasi berikutnya.

Supabase hanya menyimpan akun, pemakaian, perangkat, dan daftar tool. Hasil training ada di Turso.

## Kalau kosong

- **Tersimpan di laptop ini saja**: kamu belum masuk, atau Data proyek dimatikan.
- **Server belum diperbarui untuk menerima tool**: server perlu di-deploy dulu.
- **Belum terkirim**: aplikasi mencoba lagi sendiri.
