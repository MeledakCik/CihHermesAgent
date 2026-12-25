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

## Cara kerjanya

```
Tampilan (src/, React)
   └─ Proses utama (electron/)
        ├─ Jalur bawaan: API key atau otak lokal + alat bawaan   ← jalur utama
        ├─ Windows: helper native (native/, electron/native/)
        ├─ Android: ADB
        └─ Tambahan: Codex CLI untuk proyek besar, Hermes Agent, Copilot CLI
```

## Status bagian

| Bagian | Status |
|---|---|
| Kontrol Windows dan Android, Browser kerja, cek situs, keamanan | Inti |
| Jalur bawaan dan otak lokal | Inti |
| Belajar sendiri, pemakaian token | Pendukung |
| Codex CLI | Tambahan untuk proyek besar |
| Hermes Agent, Copilot CLI, Sambungan (Telegram, Discord, WhatsApp) | Opsional |
| Akun, sinkron, dan “Belajar bersama” ([`backend/`](backend/README.md)) | Opsional, tidak ditambah fitur sampai 1.0 |
| Tampilan terminal ([`tui/`](tui/README.md)) | Eksperimental, dijeda sampai sesudah 1.0 |

Bagian opsional tetap bisa dipakai, tetapi tidak menahan rilis 1.0.

## Membangun dari kode

Perlu Windows dan Node.js 24.

```powershell
npm ci
npm run dev
```

```powershell
npm run build
npm run test:training
npm run dist
```

Installer ada di `release/`. `npm run dist` memerlukan alamat Supabase di `.env.local` (lihat `.env.example`), supaya tombol masuk berfungsi. Untuk installer tanpa fitur akun, atur `CIK_TANPA_AKUN=1`.

## Menuju 1.0

1. **0.59**: repo dirapikan dan jalur bawaan jadi utama.
2. **Kandidat rilis**: kontrol Windows dan Android tahan gangguan, misalnya HP terputus atau jendela berpindah, dengan pesan error yang jelas.
3. **1.0**: lulus [daftar periksa rilis](docs/release-checklist-v1.md) di Windows yang masih bersih.

## Hak cipta

Hak cipta dilindungi. Kode ini bukan open source. Lihat [LICENSE](LICENSE). Bagian dari pihak lain tetap memakai lisensinya masing-masing.
