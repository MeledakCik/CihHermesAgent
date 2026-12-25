# Cik Hermes di terminal

> **Status: eksperimental, dijeda sampai sesudah 1.0.** Tetap bisa dipakai dari Mode lanjutan, tetapi tidak ditambah fitur dan tidak menahan rilis.

Tampilan terminal untuk Cik Hermes. Terhubung ke aplikasi desktop yang sedang berjalan lewat
pipe lokal yang hanya bisa dibuka akun Windows yang sama, jadi kunci API, akun, dan model tetap
di aplikasi desktop. Terminal ini tidak menyimpan kunci apa pun.

Di aplikasi: Pengaturan → **Cik Hermes di terminal** → aktifkan, lalu **Buka**. Aksesnya mati sejak awal,
karena selama aktif program lain di akun Windows yang sama juga bisa memakainya.

Dari sumber (aksesnya tetap harus diaktifkan dulu):

```powershell
cd tui
npm install
npm run build
.\cik.cmd
```

Perintah: `/help`, `/baru`, `/riwayat`, `/status`, `/jadwal`, `/bersih`, `/keluar`.
Tombol: Enter kirim, `\` lalu Enter untuk baris baru, ↑/↓ pesan sebelumnya, Tab lengkapi
perintah, Esc hentikan tugas, Ctrl+C dua kali untuk keluar. Kartu izin dijawab dengan `y` atau `n`, satu detik
setelah kartunya muncul supaya ketikan yang sedang berjalan tidak ikut menjawab.

Cara kerja: `electron/tui-bridge.cjs` membuka named pipe acak dan menulis alamat serta kunci
sekali pakai ke `%LOCALAPPDATA%\CikHermes\tui.json` selama aksesnya aktif. Terminal
membaca file itu, membuktikan kuncinya dengan HMAC, lalu bertukar JSON per baris.

Terinspirasi dari `ui-tui` milik NousResearch hermes-agent (lisensi MIT, © 2025 Nous Research):
susunan React + Ink dan protokol JSON per baris ke proses utama. Kodenya ditulis ulang untuk
Cik Hermes memakai Ink publik; tidak ada kode yang disalin. Huruf banner dari font figlet
"ANSI Shadow" dan "Small".
