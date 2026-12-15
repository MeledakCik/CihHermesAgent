# ADR 0002: Cik Hermes sebagai model bawaan dan provider tambahan

- Status: diterima
- Tanggal: 2026-12-15

## Konteks

Pengguna ingin model yang tersambung tidak hanya Codex, tetapi juga Claude, GitHub Copilot, dan lainnya, dengan satu akun Google untuk mengecek sesi, dan model bawaan bernama Cik Hermes. Cik Hermes belum punya model sendiri dan belum punya perjanjian provider untuk menjual akses model.

## Keputusan

- **Cik Hermes** adalah lapisan pemilih, bukan model baru. Untuk tiap permintaan ia memilih provider yang sudah tersambung di laptop itu menurut jenis tugas (`electron/cik-hermes.cjs`), memakai urutan Codex, Claude, Copilot, lalu provider API lain, dan provider cepat lebih dulu untuk pertanyaan singkat. Kontrol aplikasi Windows selalu lewat Hermes. Jawaban menyebut provider yang menjawab, misalnya "Cik Hermes · Claude".
- Pilihannya ada dua mode (15 Desember 2026). **cik-flash-v1** (bawaan) memakai provider tercepat selama permintaan bisa dijawab langsung; tugas proyek yang panjang tetap mengikuti urutan biasa. **cik-pro-v1** selalu mulai dari provider terkuat dengan usaha berpikir tinggi. Di Groq, Flash memakai `openai/gpt-oss-20b` dengan usaha rendah dan Pro memakai `openai/gpt-oss-120b` dengan usaha tinggi. Keduanya bukan model latihan sendiri, dan perbandingan di Pengaturan berasal dari tes nyata (`scripts/cik-questions.json`, hasil di `src/cik-benchmark.json`).
- Jika provider pertama kehabisan kuota, belum login, atau tidak terpasang sebelum ada langkah yang berjalan, Cik Hermes bertanya dulu lalu mencoba provider berikutnya, paling banyak dua kali.
- **GitHub Copilot** memakai Copilot CLI resmi (`copilot -p`) dan login `copilot login` milik GitHub. Mode Rencana menolak tool `write` dan `shell`; mode Agent hanya mengizinkan `write`, karena Copilot CLI tidak punya sandbox seperti Codex. Instalasi npm dijalankan lewat Node, bukan `cmd.exe`, supaya prompt tidak diurai sebagai perintah.
- **Claude** hanya lewat API key Claude Console. Sejak Februari 2026 Anthropic tidak mengizinkan token OAuth Claude Free/Pro/Max dipakai di produk lain, jadi login Claude Pro/Max tidak ditawarkan.
- Provider API key baru: Gemini, DeepSeek, Mistral, dan Grok (xAI), dijalankan lewat Hermes. Kunci disimpan terenkripsi di laptop dan hanya diteruskan sebagai variabel lingkungan ke proses yang menjalankan permintaan itu.
- **Satu akun Google**: tiap laptop yang masuk mencatat nama komputer, versi aplikasi, sistem operasi, waktu terakhir dipakai, dan nama provider yang tersambung ke tabel `cloud_devices` lewat `/api/devices`. Laptop dikenali dengan kode acak yang disimpan sebagai hash. "Keluarkan perangkat lain" memakai `signOut({scope:'others'})` dari Supabase.

## Konsekuensi

- Pengguna tetap perlu paket atau API key di tiap provider; Cik Hermes tidak memberi akses model gratis.
- Sesi provider (Codex, Copilot, API key) tidak ikut berpindah antar laptop. Daftar sesi hanya menampilkan nama provider.
- Migrasi `202612150001_device_sessions.sql` perlu dijalankan di Supabase sebelum backend baru dipasang.
