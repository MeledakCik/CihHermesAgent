# ADR 0001: Runtime provider lokal

- Status: diterima
- Tanggal: 2026-12-11

## Konteks

Cik Hermes perlu menjalankan skill lokal dan memakai sesi provider yang sudah dimiliki pengguna, tanpa menyimpan API key model di aplikasi. Setiap vendor mengatur autentikasi, paket, kuota, dan billingnya sendiri. Nous Portal menjadi opsi satu login dan langganan untuk katalog multi-model; login Google saja bukan pengganti paket atau API provider lain.

## Keputusan

- Codex CLI menjadi provider default dan memakai sesi login lokal Codex.
- Hermes Agent menjadi runtime tambahan untuk pilihan provider dan toolset yang didukung Hermes.
- Kredensial model tetap dikelola oleh CLI/provider resmi; Cik Hermes tidak membaca atau menyalin rahasia login provider.
- Mode Rencana dan Agent memilih batas tool. Codex tetap menggunakan sandbox berbasis workspace; Hermes dapat memakai Docker untuk terminal/file atau backend lokal jika dipilih.
- Browser dan computer use berjalan di perangkat pengguna dan memerlukan runtime serta driver yang sesuai. Mode Agent menjalankan langkah lokal yang diminta. Untuk tindakan eksternal yang tujuannya ambigu, agen meminta klarifikasi singkat.
- Koneksi MCP yang disimpan di Cik Hermes hanya diteruskan ke Codex. Runtime Hermes memakai konfigurasi MCP Hermes sendiri.
- Riwayat dan memori workspace disimpan lokal, dienkripsi dengan `safeStorage` Electron bila OS menyediakan enkripsi.

## Konsekuensi

- Pengguna harus memiliki sesi/provider yang didukung untuk model pilihan. Paket dan kuota mengikuti vendor atau Nous Portal.
- Hermes menyediakan OAuth untuk Codex, autentikasi Claude Code bagi Claude Pro/Max, dan Nous Portal untuk katalog model multi-provider. Gemini/DeepSeek langsung memakai autentikasi provider masing-masing; Groq dapat dikonfigurasi sebagai endpoint khusus.
- Cik Hermes dapat menyembunyikan jendelanya ke system tray dan berjalan saat Windows menyala, tetapi tidak menjalankan tugas jika perangkat mati.
- Docker diperlukan hanya jika sandbox Docker dipilih; aplikasi tidak memasang atau menjalankan daemon Docker secara otomatis.
- Setiap integrasi provider dan MCP tetap memiliki batas serta formatnya sendiri.
