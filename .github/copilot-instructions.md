# Copilot Instructions

## Project Guidelines

- Cik Hermes adalah operator desktop lokal berbahasa Indonesia untuk Windows dan Android (ADB), dibuat dengan Electron + React.
- Jalur utama adalah jalur bawaan aplikasi: API key atau otak lokal dengan alat bawaan. Codex CLI adalah tambahan untuk proyek besar. Hermes Agent dan Copilot CLI opsional, jadi jangan membuat fitur inti yang mewajibkannya.
- Sampai 1.0 tidak ada fitur baru di `backend/` dan `tui/`. Jangan menghapus kodenya.
- Katalog model harus mendukung empat jalur: login akun otomatis, API key, model lokal ringan, dan model default bawaan CikHarmes.
- Gunakan satu pemilih model yang ringkas dan rapi. Jangan memindahkan kredensial vendor ke bundle renderer atau source control.
- Tampilan chat, ringkasan progres, thinking mode, checkpoint, audit, dan pengaturan harus mengikuti gaya desktop modern yang tenang, mudah dipahami, dan tidak berbelit.
- Chat, lesson, tool cache, checkpoint, audit, dan memori proyek harus disimpan aman secara lokal; penyimpanan lokal tetap menjadi sumber utama sampai sinkron backend diaktifkan.

## Agent Runtime

- Utamakan routing lokal: lesson, tool cache, skill, dan MCP/Browser/CLI yang sudah tersedia harus dipakai sebelum membuat tool atau memanggil model baru.
- Jangan otomatis fine-tune model. Fine-tuning hanya dilakukan melalui dataset/export, evaluasi, persetujuan pengguna, dan job resmi provider; export JSONL bukan bukti model sudah dilatih.
- Lesson otomatis harus memakai confidence dan status review. Lesson yang bermasalah dapat ditolak, dibersihkan, dan disinkronkan tanpa mengekspresikan rahasia.
- Cache harus memiliki scope workspace, source/URL, masa berlaku, dan invalidation. Cache tidak boleh menyimpan API key, cookie, password, atau private page content mentah.
- Sesi 24/7 wajib memiliki batas turn, tool-call, estimasi token, durasi, cancel, checkpoint, dan stop aman.
- Usage hanya boleh ditampilkan sebagai estimasi lokal kecuali provider mengembalikan usage resmi. Jangan menyebut angka estimasi sebagai tagihan atau limit provider.

## Security

- Main process Electron memakai sandbox, context isolation, dan nodeIntegration off. Jangan menambah Node.js ke renderer.
- Semua IPC sensitif harus melewati trusted local handler dan validasi field-by-field. Batasi panjang prompt, objek nested, workspace, ID percakapan, MCP, dan file.
- Navigasi eksternal hanya ke host HTTPS yang diizinkan. Jangan membuka URL random dari prompt atau halaman remote.
- API key, secret, token, cookie, dan environment rahasia tidak boleh dicetak, disimpan sebagai lesson, dikirim ke cloud, atau masuk log audit.
- Aksi sensitif memerlukan persetujuan eksplisit: pembayaran, hapus, wipe, upload, deploy, shell berisiko, password, dan remote kontrol tingkat tinggi.
- Audit log hanya menyimpan data redacted: kategori, aksi, outcome, request ID, dan workspace hash.
- HWID hanya device binding/telemetri lokal. Jangan membuat ban permanen berdasarkan HWID saja; dibutuhkan bukti pelanggaran dan alur review.

## Backend Handoff

- Backend ada di `backend/` dan sudah menyala untuk akun, sinkron, dan “Belajar bersama”. Semuanya opsional: aplikasi harus tetap bisa dipakai penuh tanpa masuk akun.
- Vercel adalah target API serverless tipis. JANGAN menjalankan Computer Use atau proses desktop di Vercel function.
- Gunakan Supabase Auth/Postgres sebagai identity dan database utama untuk profil, device, usage, lesson, dan remote-job. Vercel function hanya health/profile/usage/lesson/webhook/job API yang pendek.
- Long-running remote jobs harus memakai queue/worker dengan lease, checkpoint, resume, cancellation, dan timeout.
- Supabase publishable key aman di desktop; service-role key, Stripe secret, webhook secret, Turso token, dan provider key hanya boleh ada di server environment.

## Validation

- Setelah perubahan: jalankan `npm run build`.
- Jalankan `npm run test:all` untuk coverage cloud, security, dan desktop.
- Jalankan syntax check untuk `electron/main.cjs`, `electron/preload.cjs`, `electron/security.cjs`, dan `electron/checkpoint.cjs`.
- Jangan menyelesaikan pekerjaan dengan build lulus tetapi ada runtime smoke atau close/recovery yang gagal.
