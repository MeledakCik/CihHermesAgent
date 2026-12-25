# Cik Hermes

**Operator desktop lokal berbahasa Indonesia untuk Windows dan Android.** Tulis tugasnya seperti ngobrol biasa, lalu Cik Hermes mengerjakannya di laptop atau HP-mu, dan bertanya dulu sebelum langkah yang penting.

> “Buka Notepad lalu ketik daftar belanja” · “siapa yang chat di WA hari ini?” · “cek semua tugas LMS-ku” · “bikin PPT tentang siklus air, 5 slide”

[Unduh untuk Windows](https://github.com/MeledakCik/CihHermesAgent/releases/latest) · [Riwayat versi](CHANGELOG.md) · [Kebijakan privasi](https://www.depupstudio.com/cikharmes/privacy-policy)

Status: **beta**, menuju 1.0.

## Kenapa Cik Hermes

- **Berjalan di laptopmu.** Bisa dipakai tanpa akun. Chat dan API key disimpan terenkripsi oleh Windows.
- **Kamu yang pegang kendali.** Layar kerjanya terlihat di panel Progres, dengan tombol **Ambil alih** dan **Hentikan**.
- **Paham bahasa sehari-hari**, termasuk singkatan dan salah ketik.

## Fitur inti

- **Windows**: membuka aplikasi, mengeklik, mengetik, dan membaca jendela.
- **Android**: lewat kabel USB atau Wireless debugging (ADB), tanpa memasang aplikasi tambahan di HP.
- **Situs web**: Browser kerja sendiri dengan profil terpisah untuk tiap proyek.
- **Dokumen**: PPTX, PDF, dan Markdown. DOCX dan XLSX juga tersedia.
- **Skill**: paket bawaan, ditambah skill milikmu di `.agents/skills`.

| Mode | Artinya |
|---|---|
| Rencana | Membaca dan menjelaskan saja |
| Agent | Mengerjakan, dan bertanya sebelum langkah penting |
| Akses penuh | Lebih sedikit pertanyaan untuk proyek yang aktif. Menghapus, membayar, dan langkah sensitif tetap ditanyakan |

## Mulai memakai

1. Unduh dan jalankan installernya. Installer belum bertanda tangan digital, jadi SmartScreen bisa menampilkan peringatan. Pilih **More info**, lalu **Run anyway**.
2. Buka **Pengaturan → Akun & model**, lalu pilih salah satu: tempel API key Groq atau Gemini, atau unduh **otak lokal** supaya isi chat tidak dikirim ke penyedia model.
3. Untuk HP, nyalakan Debugging USB atau Wireless debugging, lalu sambungkan di bagian HP pada halaman yang sama.

Saat memakai penyedia online, isi permintaan dan layar yang dibaca untuk tugas itu dikirim ke penyedia yang kamu pilih.

## Tentang repositori ini

Repositori ini memuat halaman unduh, [riwayat versi](CHANGELOG.md), dan [semua installer resmi](https://github.com/MeledakCik/CihHermesAgent/releases). Aplikasi yang sudah terpasang mengambil pembaruannya dari sini. Kode sumbernya dikembangkan di tempat terpisah.

Menemukan masalah? Tulis di [Issues](https://github.com/MeledakCik/CihHermesAgent/issues). Jangan sertakan sandi, API key, atau isi chat.

## Hak cipta

Hak cipta dilindungi. Cik Hermes bukan open source. Lihat [LICENSE](LICENSE). Bagian dari pihak lain tetap memakai lisensinya masing-masing.
