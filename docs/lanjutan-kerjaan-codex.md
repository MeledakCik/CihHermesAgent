# Lanjutan kerjaan Codex

Untuk AI atau orang yang melanjutkan. Ditulis 25 Desember 2026, dibandingkan dengan `main` di commit `a98dba7` (versi 0.60.0).

## Singkatnya

Codex mengerjakan banyak hal sekaligus di atas versi lama (`98d40e7`) dan tidak pernah di-commit. Sementara itu `main` sudah jauh berubah. Karena sekitar 30 file bentrok, hasilnya **tidak digabung mentah**. Perbaikan yang masih berguna dipindahkan satu per satu ke branch `claude/codex-merge`. Sisanya dicatat di bawah.

- Salinan lengkap kerjaan Codex: branch **lokal** `backup/codex-public-tools-2026-12-25` (`14ddd2c`). Branch ini hanya ada di laptop pemilik dan jangan dihapus atau di-push tanpa izin pemilik.
- Melihat satu file: `git show backup/codex-public-tools-2026-12-25:electron/phone-link.cjs`
- Jangan jalankan `git merge` dari branch itu ke `main`.

## Sudah dipindahkan ke `claude/codex-merge`

| Bagian | Perubahan | File utama |
| --- | --- | --- |
| Kartu izin HP | Kartu jenis `phone` tidak punya ikon, sehingga tampilan berhenti saat meminta "cek baterai hp". Sudah diulang di jendela aplikasi sebelum dan sesudah diperbaiki. | `src/OperationView.tsx` |
| Status akun dan daftar model | Codex, Claude, dan Docker diperiksa di samping aplikasi, jadi jendela tidak ikut menunggu. Pertanyaan yang bersamaan memakai satu pemeriksaan. | `electron/main.cjs`, `electron/model-sources.cjs` |
| Mikrofon Tanya cepat | Klik kedua berarti selesai bicara. Menutup bar membatalkan rekaman. | `electron/mini-bar.cjs`, `electron/mini-preload.cjs`, `src/voice.ts` |
| Menyambungkan HP lewat Wi-Fi | Alamat diperiksa lebih dulu, dan "tersambung" hanya ditampilkan kalau adb memastikannya. | `electron/adb.cjs` |
| Model laptop | Ruang disk diperiksa sebelum mengunduh. Proses lama yang baru berhenti tidak membuat aplikasi lupa proses yang baru. | `electron/local-brain.cjs` |
| Hasil alat yang disimpan | Jumlah dan ukurannya dibatasi, yang kedaluwarsa dibersihkan saat aplikasi dibuka. | `electron/tool-registry.cjs` |
| Terminal dan MCP | Baris sangat panjang dipotong, daftar shell hanya yang tersedia, dan daftar alat MCP diperbarui saat pengaturannya berubah. | `electron/agent-terminal.cjs`, `electron/project-terminal.cjs`, `electron/mcp-catalog.cjs` |

Sebagian ditulis ulang supaya cocok dengan `main`, jadi isinya tidak selalu sama dengan versi Codex.

## Tidak dipakai karena `main` sudah punya gantinya

| Dari Codex | Gantinya di `main` |
| --- | --- |
| Pembaca mata kuliah (`course-read`, `studyIntent`) | Cek semua tugas LMS (`site-survey`) |
| Perbaikan buka halaman dan pencarian YouTube | `page-load.cjs` |
| Pemulihan tugas HP | Batas waktu per keputusan (`decision-clock`) |
| Menunggu RAM untuk model laptop | Model ringan |
| Aturan kata untuk memilih jalur dan bertanya balik | Pemahaman yang lebih dalam di `main` |
| Layar awal, catatan rilis README, roadmap 0.47 sampai 1.0, nomor versi beta, kumpulan soal tes | Versi terbaru di `main` |
| Pemeriksa sistem dengan Go | Tidak perlu, menambah satu bahasa untuk hal yang sudah bisa |

## Bagus, tapi fitur baru

Belum digabung, karena rencana menuju 1.0 sedang menahan fitur baru. Kode di sini belum diuji ulang terhadap `main`. Urutan di bawah adalah saran, bukan keputusan pemilik.

1. **Pemeriksa isi installer** (`scripts/verify-pack.cjs`). Bukan fitur untuk pengguna, tapi membantu sebelum rilis.
2. **Sambungkan HP dengan QR**, cari alamat otomatis, sambung ulang, dan status kunci layar (`phone-link.cjs`, `phone-wifi.cjs`, `src/PhoneSettings.tsx`). Perlu paket `qrcode-generator`. Tidak ditemukan bukti pernah dicoba di HP asli.
3. **Dokumen Word** (`presentation-task.cjs`) dan **ringkasan CSV** di laptop (`csv-preview.cjs`).
4. **Lampiran JPEG dan WebP sampai 16 MB**, dibaca di proses terpisah (`src/attachments.ts`, `src/office-worker.ts`). Perlu paket `saxes`.
5. **Baca gambar tanpa internet** (`photo-reader.cjs`). Perlu unduhan tambahan sekitar 672 MB.
6. **Pengenal suara di proses sendiri** (`speech-host.cjs`, `speech-worker.cjs`).
7. **Pembuat website awal** (`site-starter.cjs`, `site-server.cjs`).
8. **Halaman cache** (`cache-control.cjs`, `src/CacheSettings.tsx`) dan **daftar tab Chrome**.
9. **Aplikasi Android** untuk melihat layar laptop (`companion/`, `companion.cjs`). Paling besar, perlu rancangan dan pemeriksaan keamanan sendiri.
10. **Cadangan alat terenkripsi** di server, dengan migration `202612200001`. Migration belum disetujui dan **jangan dijalankan** tanpa izin pemilik.

## Cara melanjutkan

1. Buat branch baru dari `main` terbaru. Ambil satu bagian saja per branch.
2. Baca filenya dengan `git show`, lalu cocokkan dengan kode sekarang. Jangan menyalin `electron/main.cjs`, `src/App.tsx`, atau `package.json` utuh.
3. Tambahkan tes. Lalu jalankan:
   - `npm run lint`, `npx tsc -b`, `npx vite build`
   - `npm run test:training`
   - Tes jendela satu per satu, jangan bersamaan: `test:phone-card`, `test:simple`, `test:crisis`, `test:builtin`, `test:fallback`, `test:mini`
4. Perbarui dokumen ini kalau satu bagian selesai atau dibatalkan.

Perlu izin pemilik lebih dulu: menggabungkan ke `main`, rilis publik, deploy server, dan migration Supabase. Repo ini publik, jadi jangan memasukkan kunci, data pribadi, atau temuan keamanan yang belum diperbaiki.

## Yang belum diuji

- Perbaikan Wi-Fi baru diuji dengan adb tiruan, belum dengan HP asli.
- Mikrofon diuji di jendela Tanya cepat dengan sumber suara tiruan, belum dengan suara orang.
- Installer dari branch ini belum dibuat.
