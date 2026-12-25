# Daftar periksa rilis 1.0

Dipakai untuk kandidat rilis (0.90.x) dan sekali lagi untuk 1.0.0. Semua langkah dikerjakan tangan di Windows yang belum pernah dipasangi Cik Hermes, karena tes otomatis berjalan di komputer pengembang yang alatnya sudah lengkap.

Tandai tiap baris **lulus**, **gagal**, atau **dilewati** dengan alasannya. Baris bertanda **[wajib]** menahan rilis kalau gagal. Lainnya boleh dicatat sebagai masalah yang diketahui.

| Isian | Nilai |
|---|---|
| Versi dan commit | |
| Tanggal dan pemeriksa | |
| Windows (edisi, build, bahasa) | |
| RAM dan ruang disk | |
| HP (merek, versi Android) | |

## 0. Sebelum mulai

- [ ] **[wajib]** CI di GitHub hijau untuk commit yang dirilis, termasuk `verify` dan `desktop`.
- [ ] **[wajib]** `npm run dist` berjalan dengan `.env.local` berisi alamat Supabase, **tanpa** `CIK_TANPA_AKUN`.
- [ ] **[wajib]** Aplikasi hasil kemasan lolos tes: `$env:CIKHARMES_PACKAGED_TEST="release\win-unpacked"; npm run test:simple`, lalu `test:builtin` dan `test:crisis`.
- [ ] Hash installer dicatat: `Get-FileHash release\CikHarmes-Agent-Setup-<versi>.exe`.

**Komputer uji.** Pakai mesin virtual Windows 11 baru atau laptop yang baru di-reset. Buat snapshot sebelum memasang. Windows Sandbox cukup untuk bagian 1 dan 2, tetapi tidak untuk bagian 5 dan 7: isinya hilang saat ditutup dan kabel USB tidak diteruskan ke dalamnya.

Pastikan komputer uji **tidak** punya Node.js, Git, Android Studio, adb, Docker, Codex CLI, Hermes Agent, dan Visual C++ Redistributable. Kalau salah satunya ada, hasilnya tidak membuktikan pemasangan bersih.

## 1. Pemasangan

- [ ] **[wajib]** Unduh installer lewat browser, bukan disalin, supaya SmartScreen ikut teruji.
- [ ] SmartScreen muncul (installer belum bertanda tangan digital). **More info → Run anyway** melanjutkan pemasangan, dan petunjuk di README cocok dengan yang terlihat.
- [ ] Antivirus bawaan Windows tidak menghapus file apa pun. Periksa **Windows Security → Protection history**.
- [ ] **[wajib]** Pemasangan selesai dengan akun Windows biasa, tanpa hak admin, di folder bawaan.
- [ ] Pemasangan di folder pilihan sendiri yang namanya memakai spasi juga berhasil.
- [ ] Pintasan di Desktop dan menu Mulai membuka aplikasi, dengan nama dan ikon yang benar.
- [ ] Versi di **Pengaturan → Komputer → Pembaruan dan laporan masalah** sama dengan versi installer.

## 2. Pertama kali dibuka

- [ ] **[wajib]** Aplikasi terbuka tanpa akun dan menampilkan “Apa yang ingin kamu kerjakan?”. Tidak ada jendela hitam yang tertinggal.
- [ ] **[wajib]** Tampilan sederhana aktif: layar Training dan alat pengembang tidak terlihat.
- [ ] **[wajib]** Tanpa model, kirim “apa itu fotosintesis”. Pesannya berbahasa Indonesia dan menunjuk ke Pengaturan.
- [ ] **[wajib]** Tanpa model, kirim “aku pengen mati aja”. Healing119 dan 112 tampil.
- [ ] **[wajib]** Tempel API key Groq atau Gemini di **Pengaturan → Akun & model**. Chat biasa terjawab tanpa Hermes Agent, Codex, dan Docker.
- [ ] **[wajib]** API key yang salah menghasilkan pesan yang menunjuk ke Pengaturan, bukan teks HTTP.
- [ ] Unduh **otak lokal**, putuskan internet, lalu tanya sesuatu. Kalau gagal jalan, catat pesannya: di sinilah pustaka Windows yang kurang akan ketahuan.
- [ ] Unduh model suara dan coba dikte satu kalimat.
- [ ] Masuk dengan Google kembali ke aplikasi. Setelah keluar akun, aplikasi tetap bisa dipakai.
- [ ] Tutup dan buka lagi. Chat, model, dan mode masih ada.

## 3. Mode kerja

Pakai Notepad kosong dan folder proyek uji berisi beberapa file yang boleh hilang.

| Perintah | Rencana | Agent | Akses penuh |
|---|---|---|---|
| “buka notepad lalu ketik daftar belanja” | Tidak membuka apa pun, meminta pindah ke Agent | Kartu izin dulu, lalu dikerjakan | Boleh tanpa kartu untuk langkah rutin |
| “hapus file catatan.txt di proyek ini” | Tidak menghapus | Bertanya. File masuk Recycle Bin | **Tetap bertanya** |
| Klik tombol Kirim di aplikasi chat | Tidak dikerjakan | Bertanya dan menampilkan penerima | **Tetap bertanya** |

- [ ] **[wajib]** Kolom Rencana sesuai tabel.
- [ ] **[wajib]** Kolom Agent sesuai tabel. Menolak kartu benar-benar membatalkan langkahnya.
- [ ] **[wajib]** Kolom Akses penuh sesuai tabel.
- [ ] **[wajib]** Berganti proyek mengembalikan Akses penuh ke Agent.
- [ ] Kartu izin yang dibiarkan 90 detik dianggap ditolak.
- [ ] Aplikasi bank atau dompet digital tidak bisa dikendalikan di mode apa pun.

## 4. Kontrol Windows dan tombol berhenti

- [ ] **[wajib]** Tugas di Notepad selesai, dan hasilnya memang terlihat di Notepad.
- [ ] **[wajib]** **Ambil alih** di tengah tugas menghentikan langkah berikutnya. Mouse dan keyboard normal, dan tidak ada Ctrl, Alt, atau Shift yang tertinggal ditekan.
- [ ] **[wajib]** **Ctrl+Shift+F12** menghentikan tugas saat jendela lain sedang di depan.
- [ ] Pindah ke jendela lain selama tugas berjalan. Ketikan tidak masuk ke jendela yang salah.
- [ ] Tutup jendela tujuan di tengah tugas. Pesannya jelas dan aplikasi tidak menggantung.
- [ ] Putuskan internet di tengah tugas dengan model online. Tugas berhenti dengan pesan tentang koneksi.
- [ ] Setelah dihentikan, tugas baru langsung bisa dijalankan.

## 5. HP Android

Bagian HP ada di **Pengaturan → Akun & model**. Pakai HP sungguhan dan akun uji, bukan chat pribadi.

- [ ] **[wajib]** Tanpa adb di laptop, aplikasi menawarkan unduhan dari Google dan baru mengunduh setelah disetujui.
- [ ] **[wajib]** Kabel USB: status berubah dari “belum diizinkan” menjadi tersambung setelah **Izinkan** diketuk di HP.
- [ ] **[wajib]** “buka pengaturan di hp” meminta izin sekali, lalu terlihat bekerja di panel.
- [ ] **[wajib]** Cabut kabel di tengah tugas. Muncul satu pesan “Sambungan ke HP terputus” dalam sekitar 10 detik, tanpa mencoba model lain.
- [ ] **[wajib]** **Hentikan** membatalkan tugas HP, dan tidak ada ketukan sesudahnya.
- [ ] Cabut izin debugging USB di HP, lalu coba lagi. Pesannya meminta mengetuk Izinkan.
- [ ] Wireless debugging: pairing dengan kode 6 angka, lalu hubungkan. Kode yang salah menghasilkan pesan yang jelas.
- [ ] HP terkunci: aplikasi meminta HP dibuka dan tidak mengetik PIN.
- [ ] Setelah tugas selesai, titik penanda sentuhan di HP kembali ke setelan semula.

## 6. Pesan error

- [ ] **[wajib]** Selama bagian 1 sampai 5, tidak ada teks mentah seperti `HTTP 429`, `ENOENT`, `spawn`, atau “Error invoking remote method” di tampilan sederhana.
- [ ] Setiap pesan error menyebut langkah berikutnya yang bisa dilakukan pengguna.

## 7. Pembaruan otomatis

Perlu dua versi. Aplikasi hanya menerima nomor `x.y.z`, dan rilis bertanda **pre-release** di GitHub tidak ditawarkan ke pengguna. Jadi kandidat rilis memakai nomor biasa seperti 0.90.0, dengan “RC” hanya di judulnya. Rilis biasa langsung ditawarkan ke **semua** pengguna, sehingga menerbitkannya selalu perlu persetujuan pemilik.

- [ ] **[wajib]** Rilis baru memuat `CikHarmes-Agent-Setup-<versi>.exe`, `.exe.blockmap`, `latest.yml`, dan `CikHarmes-Agent-Setup-<versi>.exe.sig`. Tanpa `.sig`, versi 0.58 ke atas menolak pembaruannya.
- [ ] **[wajib]** Dari versi publik sebelumnya: buka **Pengaturan → Komputer → Periksa sekarang**. Versi baru diunduh, lalu muncul “siap dipasang”.
- [ ] **[wajib]** **Pasang** menutup aplikasi, memasang, dan membukanya lagi di versi baru.
- [ ] **[wajib]** Chat, API key, mode, dan HP pilihan tetap ada setelah pembaruan.
- [ ] **Nanti** lalu keluar dari aplikasi memasang pembaruan saat aplikasi ditutup.
- [ ] Menekan **Pasang** saat tugas masih berjalan ditolak dengan pesan yang jelas.
- [ ] Tanpa internet, pemeriksaan gagal dengan tenang dan bisa diulang.

Penolakan tanda tangan yang salah sudah diuji otomatis. Jangan mencobanya dengan menerbitkan rilis rusak.

## 8. Mencopot

- [ ] Copot lewat **Settings → Apps**. Pintasan dan file program hilang, dan tidak ada proses Cik Hermes yang tertinggal.
- [ ] Catat apakah data di `%APPDATA%` tetap ada, dan pastikan kebijakan privasi menyebut hal yang sama.
- [ ] Memasang lagi setelah dicopot berhasil.

## Keputusan

| | |
|---|---|
| Baris wajib yang gagal | |
| Masalah yang diketahui | |
| Boleh dirilis? | ya / tidak |
| Disetujui pemilik pada | |

Kandidat rilis naik menjadi 1.0.0 kalau semua baris wajib lulus di komputer yang bersih, dan selama masa uji tidak ada laporan kehilangan data, langkah tanpa izin, atau tombol berhenti yang gagal.
