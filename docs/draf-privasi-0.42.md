# Draf pembaruan kebijakan privasi untuk rilis publik berikutnya

Belum dipasang di website. Teks di bawah menambah `docs/kebijakan-privasi.md` (terakhir diperbarui 17 Desember 2026, rilis publik 0.30.0) untuk fitur 0.31 sampai 0.42. Setelah disetujui, salin ke halaman website, ganti tanggal di baris kedua, lalu rilis.

## Tambahan di bagian "Model AI yang kamu pilih"

**Gambar.** Kalau kamu minta dibuatkan gambar, permintaannya dikirim ke ChatGPT lewat Codex CLI di laptopmu. Gambar hasilnya disalin ke folder `gambar-cik-hermes` di dalam folder proyek dan ditampilkan di chat. Gambar itu tidak dikirim ke server Cik Hermes. Kalau Codex belum tersambung, aplikasi bilang begitu dan tidak mengirim permintaan ke penyedia lain.

**Cerita dan curhat.** Obrolan santai, cerita, dan curhat diperlakukan seperti chat biasa. Isinya dikirim ke penyedia model yang menjawab, atau tetap di laptop kalau yang menjawab otak lokal, dan tidak disimpan di server Cik Hermes. Kalau ada tanda kamu dalam bahaya, Cik Hermes menampilkan nomor bantuan seperti Healing119 (119 ext. 8) dan 112. Cik Hermes tidak menghubungi siapa pun atas namamu.

**Editor kode.** File proyek dibuka dan disimpan di laptopmu. Teks yang belum disimpan disimpan terenkripsi di laptop agar tidak hilang saat aplikasi ditutup. Saat kamu memakai **Ubah dengan AI**, bagian yang kamu pilih beserta sedikit kode di atas dan di bawahnya (paling banyak sekitar 3.000 dan 1.500 karakter) dikirim ke penyedia model yang menjawab. Kalau bagian itu terlihat memuat kunci API atau kata sandi, permintaannya hanya dikerjakan otak lokal di laptop, dan tidak dikerjakan kalau otak lokal belum diunduh. Perubahan dari AI selalu ditampilkan dulu dan baru tersimpan setelah kamu menerimanya.

**Otak Cik Hermes (graph).** Halaman ini disusun di laptopmu dari bagian-bagian aplikasi dan, kalau kamu membukanya untuk sebuah proyek, dari nama file dan nama fungsi di proyek itu. Untuk data tersimpan, yang tampil hanya jumlahnya, bukan isinya, kecuali pelajaran dari **Belajar sendiri**, yang kalimatnya ditampilkan supaya bisa kamu periksa. Selain itu, kunci yang tertulis di catatan disamarkan. Graph ini tidak dikirim ke model atau server.

**Daftar chat.** Sampai 1.000 chat terakhir disimpan terenkripsi di laptop, lengkap dengan nama chat yang dipilih otomatis dari isinya. Nama chat dibuat di laptop tanpa model.

**Belajar sendiri.** Fitur ini menyala sejak awal dan bisa dimatikan di halaman Otak Cik Hermes. Saat laptop tidak dipakai beberapa menit, Cik Hermes membaca ulang chat yang tersimpan di laptopmu untuk mencari kalimat yang tadinya salah dipahami dan cara menjawab yang kamu suka. Pembacaan ini berjalan di laptop. Kalau otak lokal sudah diunduh, otak lokal bisa ikut menebak arti kalimat yang gagal. Yang disimpan adalah kalimatmu, artinya, cara menjawab yang kamu suka, dan paling banyak 40 kalimat yang belum dipahami. Semuanya terenkripsi di laptop, dan chatnya tidak dikirim ke server untuk belajar. Kalau kamu sudah masuk dan **Simpan ke akun** menyala, arti kalimat dan cara menjawab yang kamu suka juga disimpan ke akunmu di Turso dalam bentuk terenkripsi, supaya ikut ke laptop lain dengan akun yang sama. Pengguna lain tidak bisa melihatnya. Server memegang kunci enkripsinya, jadi ini bukan enkripsi ujung ke ujung. Kalimat yang belum dipahami tidak ikut disimpan ke akun. Kalimat yang terlihat memuat sandi, tautan, email, atau nomor panjang tidak dijadikan pelajaran. Saat sebuah pelajaran dipakai, artinya diproses seperti pesan yang kamu ketik sendiri. Cara menjawab yang kamu suka ikut dikirim ke model yang menjawab, dalam kalimat baku seperti "Jawab singkat". Kalau pelajaran dibatalkan, kalimatnya dihapus dari akunmu saat laptop tersambung, dan yang tersisa di server hanya kode acak dan waktunya supaya laptop lain ikut membatalkan. Catatan pembatalannya tetap ada di laptop. Menghapus sebuah chat juga menghapus arti kalimat yang dipelajari otomatis dari chat itu, di laptop dan di akunmu, tetapi tidak menghapus arti yang kamu ajarkan langsung dan cara menjawab yang sudah dipelajari. **Hapus data cloud** menghapus semua pelajaran dari server.

## Tambahan di bagian "Kontrol HP" (setelah paragraf Kontrol HP)

**Fungsi bawaan HP dan laptop.** Untuk membuka halaman Pengaturan, menekan tombol volume atau media, membuka panel notifikasi, dan menekan pintasan keyboard Windows, Cik Hermes memakai perintah bawaan Android dan Windows dari daftar tetap di aplikasi. Perintah itu berjalan di HP atau laptopmu. Membuka nomor di aplikasi Telepon tidak langsung menelepon, dan membuka SMS, email, atau chat WhatsApp tidak mengirim pesan apa pun.

**HP virtual dan Windows Sandbox.** HP virtual adalah emulator Android dari Android Studio yang sudah terpasang di laptopmu, dinyalakan hanya dari tombol di Pengaturan, dan berjalan di laptop. Aturannya sama dengan Kontrol HP di atas. Cik Hermes tidak mengunduh atau membagikan Android SDK. Windows Sandbox dibuka tanpa internet dan tanpa folder yang dibagikan, dan isinya hilang saat ditutup.

## Yang perlu dicek sebelum dipasang

- Fitur 0.41.x dari pengembangan lain (mode akses terbatas, pratinjau langsung, pembuatan file PPTX, latihan perangkat) belum ditulis di draf ini. Pastikan apakah ada data yang keluar dari laptop.
- Tanggal di baris kedua kebijakan diganti ke tanggal rilis.
