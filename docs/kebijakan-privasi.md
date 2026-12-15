# Kebijakan privasi CikHarmes

Diperbarui 15 Desember 2026. Versi izin latihan model: 2026-12-14

CikHarmes Agent berjalan di laptop kamu. Halaman ini menjelaskan data apa yang tetap di laptop, apa yang disimpan ke akun, dan apa yang hanya dipakai kalau kamu mengizinkan.

## Yang tidak pernah kami simpan di server

- API key, sandi, token, kode verifikasi, dan cookie
- Isi chat dan jawaban model, kecuali contoh permintaan singkat kalau kamu mengizinkannya (lihat bagian izin di bawah)
- Isi file, kode sumber, nama file, dan lokasi folder
- Tangkapan layar dan isi halaman dari Browser kerja atau Chrome

## Yang tersimpan ke akunmu

Bagian ini aktif otomatis setelah kamu masuk, supaya laptop lain dengan akun yang sama ikut mengenal proyekmu. Kamu bisa mematikannya di Pengaturan, bagian Data proyek.

- **Akun.** Alamat email dan nama dari Google, disimpan di Supabase untuk proses masuk.
- **Statistik penggunaan.** Nama model, perkiraan jumlah token, jumlah pemakaian alat, dan status berhasil atau gagal, disimpan di Supabase.
- **Ingatan proyek.** Bahasa pemrograman dan jumlah filenya, teknologi umum yang dipakai, jenis skrip dan folder umum, jumlah file tes, serta hitungan pemeriksaan yang berhasil. Semuanya dipilih dari daftar istilah tetap, jadi nama paket pribadi tidak ikut.
- **Catatan proyek.** Hanya catatan yang kamu setujui di jendela Simpan catatan. Catatan yang terlihat memuat sandi, tautan, email, atau nomor panjang ditolak.
- **Tool dan latihan.** Nama pintasan, langkahnya, topik riset singkat, dan skor latihan.

Ingatan, catatan, tool, dan latihan disimpan di Turso dalam bentuk terenkripsi. Server memegang kunci enkripsinya, jadi ini bukan enkripsi ujung ke ujung.

## Yang hanya dipakai dengan izinmu

Pilihan **Bantu latih model CikHarmes** mati sejak awal. Kalau kamu menyalakannya, aplikasi menyimpan contoh permintaan singkat yang berhasil dikerjakan oleh alat baca bawaan. Contohnya “cek file dan skrip” beserta nama langkah yang cocok.

- Contoh yang memuat sandi, tautan, email, nomor panjang, atau lokasi folder dibuang sebelum dikirim.
- Email, nama, dan nama proyek tidak ikut dalam kumpulan data latihan.
- Contoh dari banyak pengguna dapat digabung untuk melatih model CikHarmes.
- Penyaring otomatis bisa saja keliru. Jangan menulis informasi pribadi di permintaan singkat kalau pilihan ini menyala.

Saat kamu mematikannya, contoh milikmu dihapus dari server pada sinkronisasi berikutnya. Contoh yang sudah terlanjur dipakai melatih sebuah model tidak bisa ditarik dari model itu, tetapi tidak dipakai lagi untuk latihan berikutnya.

## Laporan masalah aplikasi

Kalau aplikasi mengalami error atau berhenti mendadak, laporan singkat dikirim otomatis saat kamu sedang masuk. Kamu bisa mematikannya di Pengaturan, bagian Pembaruan dan laporan masalah.

- Isinya hanya versi aplikasi, versi Windows, jenis dan kode error, nomor baris di kode aplikasi CikHarmes, dan jumlah kejadian.
- Pesan error, isi chat, nama file, lokasi folder, dan nama proyek tidak ikut.
- Server memeriksa akunmu supaya laporan tidak bisa dikirim sembarang orang, tetapi akunmu tidak disimpan bersama laporan. Karena itu laporan tidak bisa dicari atau dihapus per akun.

Untuk mencegah penyalahgunaan, server juga menghitung jumlah permintaan tiap akun dalam bentuk kode acak.

Untuk pembaruan, aplikasi memeriksa versi baru di GitHub. GitHub menerima alamat IP kamu seperti saat membuka situs lain.

## Model AI yang kamu pilih

Permintaan, potongan percakapan yang terkait, ingatan proyek, dan catatan yang cocok dikirim ke penyedia model yang kamu pilih, misalnya ChatGPT, Claude, Gemini, Groq, atau OpenRouter. Penyedia itu punya kebijakannya sendiri. Model lokal lewat Ollama berjalan di laptopmu.

Aksi cepat Windows (volume, kecerahan, Wi-Fi, musik, buka aplikasi, kunci, tidur dan screenshot) berjalan di laptopmu dan tidak dikirim ke model atau server. Screenshot hanya disimpan di folder Pictures\Screenshots. Pertanyaan biasa dari bar tanya cepat diperlakukan sama seperti chat di jendela utama.

Suara yang kamu ucapkan ke CikHarmes dikenali di laptopmu dengan model Whisper dan tidak dikirim ke server. Teks hasilnya diperlakukan sama seperti chat yang kamu ketik. Fitur “Hai Cik” memakai pengenal suara offline Windows yang hanya mencari kata itu, tanpa menyimpan rekaman. Model suara diunduh sekali dari Hugging Face, yang menerima alamat IP seperti unduhan biasa.

## Menghapus data

- **Hapus data cloud** di Pengaturan menghapus ingatan proyek, catatan, tool, skor, dan contoh latihan milik akunmu di semua proyek. Penyimpanan ke akun lalu berhenti sampai kamu menyalakannya lagi.
- Data di laptop tetap ada. Hapus lewat Lupakan memori di bagian Training atau dengan mencopot aplikasi.
- Akun dan statistik penggunaan belum bisa dihapus dari aplikasi. Minta penghapusannya lewat email ke [depupdev@gmail.com](mailto:depupdev@gmail.com) dari alamat email akunmu.

## Perubahan

Tanggal di atas berubah setiap kali kebijakan ini diperbarui. Kalau kegunaan contoh latihan berubah, izin untuk melatih model ditanyakan lagi.

## Kontak

Pertanyaan soal privasi: [depupdev@gmail.com](mailto:depupdev@gmail.com). Pengembang: Depup Studio, Bandung, Indonesia.

Kebijakan ini juga tersedia di [depupstudio.com/cikharmes/privacy-policy](https://depupstudio.com/cikharmes/privacy-policy).
