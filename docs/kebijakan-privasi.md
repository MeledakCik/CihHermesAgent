# Kebijakan privasi Cik Hermes

Diperbarui 17 Desember 2026. Versi izin latihan model: 2026-12-14

Cik Hermes berjalan di laptop kamu. Halaman ini menjelaskan data apa yang tetap di laptop, apa yang disimpan ke akun, dan apa yang hanya dipakai kalau kamu mengizinkan.

## Yang tidak pernah kami simpan di server

- API key, sandi, token, kode verifikasi, dan cookie
- Isi chat dan jawaban model, kecuali contoh permintaan singkat kalau kamu mengizinkannya (lihat bagian izin di bawah)
- Isi file, kode sumber, nama file, dan lokasi folder
- Tangkapan layar dan isi halaman dari Browser kerja atau Chrome

## Yang tersimpan ke akunmu

Bagian ini aktif otomatis setelah kamu masuk, supaya laptop lain dengan akun yang sama ikut mengenal proyekmu. Kamu bisa mematikannya di Pengaturan, bagian Data proyek.

- **Akun.** Alamat email dan nama dari Google, disimpan di Supabase untuk proses masuk.
- **Perangkat dan sesi.** Nama komputer, versi aplikasi, jenis sistem operasi, waktu terakhir dipakai, dan nama penyedia model yang tersambung di tiap laptop (misalnya "Codex" atau "Claude"), disimpan di Supabase supaya kamu bisa mengecek sesi di semua laptop. Laptop dikenali dengan kode acak yang disimpan dalam bentuk hash. Login, token, dan API key penyedia model tidak ikut. Kamu bisa menghapus perangkat dari daftar atau mengeluarkan perangkat lain di Pengaturan, bagian Akun.
- **Statistik penggunaan.** Nama model, perkiraan jumlah token, jumlah pemakaian alat, dan status berhasil atau gagal, disimpan di Supabase.
- **Ingatan proyek.** Bahasa pemrograman dan jumlah filenya, teknologi umum yang dipakai, jenis skrip dan folder umum, jumlah file tes, serta hitungan pemeriksaan yang berhasil. Semuanya dipilih dari daftar istilah tetap, jadi nama paket pribadi tidak ikut.
- **Catatan proyek.** Hanya catatan yang kamu setujui di jendela Simpan catatan. Catatan yang terlihat memuat sandi, tautan, email, atau nomor panjang ditolak.
- **Tool dan latihan.** Nama pintasan, langkahnya, topik riset singkat, skor latihan, dan berapa kali tiap tool dipakai dan berhasil. Argumen dan keluaran tool, misalnya isi file atau perintah terminal, tidak ikut. Tool yang menyaring kata dari nama file tetap di laptop.

Ingatan, catatan, dan tool disimpan di Turso dalam bentuk terenkripsi. Skor latihan serta hitungan pemakaian tool disimpan sebagai angka biasa, dengan identitas akun dan proyek yang disamarkan. Server memegang kunci enkripsinya, jadi ini bukan enkripsi ujung ke ujung.

## Yang hanya dipakai dengan izinmu

Pilihan **Bantu latih model Cik Hermes** mati sejak awal. Kalau kamu menyalakannya, aplikasi menyimpan contoh permintaan singkat yang berhasil dikerjakan oleh alat baca bawaan. Contohnya “cek file dan skrip” beserta nama langkah yang cocok.

- Contoh yang memuat sandi, tautan, email, nomor panjang, atau lokasi folder dibuang sebelum dikirim.
- Email, nama, dan nama proyek tidak ikut dalam kumpulan data latihan.
- Contoh dari banyak pengguna dapat digabung untuk melatih model Cik Hermes.
- Penyaring otomatis bisa saja keliru. Jangan menulis informasi pribadi di permintaan singkat kalau pilihan ini menyala.

Saat kamu mematikannya, contoh milikmu dihapus dari server pada sinkronisasi berikutnya. Contoh yang sudah terlanjur dipakai melatih sebuah model tidak bisa ditarik dari model itu, tetapi tidak dipakai lagi untuk latihan berikutnya.

## Laporan masalah aplikasi

Kalau aplikasi mengalami error atau berhenti mendadak, laporan singkat dikirim otomatis saat kamu sedang masuk. Kamu bisa mematikannya di Pengaturan, bagian Pembaruan dan laporan masalah.

- Isinya hanya versi aplikasi, versi Windows, jenis dan kode error, nomor baris di kode aplikasi Cik Hermes, dan jumlah kejadian.
- Pesan error, isi chat, nama file, lokasi folder, dan nama proyek tidak ikut.
- Server memeriksa akunmu supaya laporan tidak bisa dikirim sembarang orang, tetapi akunmu tidak disimpan bersama laporan. Karena itu laporan tidak bisa dicari atau dihapus per akun.

Untuk mencegah penyalahgunaan, server juga menghitung jumlah permintaan tiap akun dalam bentuk kode acak.

Untuk pembaruan, aplikasi memeriksa versi baru di GitHub. GitHub menerima alamat IP kamu seperti saat membuka situs lain.

## Ingatan tentang kamu dan pengingat

Cik Hermes mengingat hal yang kamu ceritakan sendiri di chat, misalnya nama panggilan, kebiasaan, aplikasi favorit, dan gaya jawaban yang kamu suka. Ingatan ini disimpan terenkripsi di laptop dan tidak disinkronkan ke akun.

- Ingatan yang cocok ikut dikirim ke penyedia model yang menjawab, bersama permintaanmu.
- Sandi, token, tautan, email, dan nomor panjang ditolak. Soal kesehatan, agama, keuangan, dan hubungan pribadi hanya disimpan kalau kamu memintanya dengan kata “ingat”.
- Kamu bisa melihat, menghapus, atau mematikannya di Pengaturan, bagian Ingatan.

**Kontrol HP** hanya berjalan saat kamu memintanya dan mengizinkannya untuk tugas itu. Cik Hermes membaca tulisan dan tombol di layar HP lewat adb, lalu mengirimnya ke model yang disebut di kartu izin. Dengan otak lokal, isi layar tetap di laptop. Selama tugas berjalan, gambar layar HP ditampilkan di Cik Hermes sekitar sekali per detik supaya kamu bisa melihat apa yang dikerjakan. Gambar itu tidak disimpan, tidak masuk riwayat chat, dan tidak dikirim ke model atau server. Aplikasi bank, dompet digital, dan sandi yang dikenali tidak dikendalikan. Alat adb diunduh dari Google setelah kamu setuju.

**Chat di aplikasi laptop**, misalnya WhatsApp, hanya dibaca setelah kamu menyetujui kartu untuk tugas itu. Nama dan isi pesan yang terlihat di jendela dikirim ke model yang disebut di kartu. Dengan otak lokal, isinya tetap di laptop. Membuka satu chat dan mengirim pesan ditanyakan lagi.

**Tugas terjadwal** dan riwayat hasilnya disimpan terenkripsi di laptop saja, dan setiap hasil disimpan sebagai chat di laptop. Saat dijalankan, perintahnya dan hasil terakhir tugas itu diproses oleh model yang kamu pilih, seperti chat biasa.

Kalau model online mau mencari di chat lamamu, Cik Hermes meminta izin dulu setiap kali, karena cuplikan yang cocok diproses oleh model itu.

Pengingat, alarm, dan timer juga disimpan terenkripsi di laptop saja. Kalimat pengingat yang dikenali aplikasi tidak dikirim ke model. Kalimat yang tidak dikenali diperlakukan seperti chat biasa. Setelah pengingat tersimpan, isinya hanya ikut ke model kalau kamu menanyakannya lewat kalimat yang dijawab model.

## Model AI yang kamu pilih

Permintaan, potongan percakapan yang terkait, ingatan proyek, dan catatan yang cocok dikirim ke penyedia model yang kamu pilih. Saat mengerjakan proyek, bagian file dan hasil tool yang dibutuhkan ikut dikirim ke penyedia itu. Penyedianya misalnya ChatGPT, GitHub Copilot, Claude, Gemini, DeepSeek, Mistral, Grok, Groq, atau OpenRouter. Penyedia itu punya kebijakannya sendiri. Model lokal lewat Ollama berjalan di laptopmu.

Model bawaan **Cik Hermes** bukan model terpisah. Untuk tiap permintaan, Cik Hermes memilih salah satu penyedia yang sudah kamu sambungkan di laptop itu sesuai jenis tugas, dan jawabannya selalu menyebut penyedia yang menjawab. Kalau penyedia itu kehabisan kuota atau belum login, aplikasi bertanya sekali sebelum mengirim permintaan yang sama ke penyedia lain. Setelah kamu setuju, perpindahan berikutnya berjalan otomatis, hanya ke penyedia yang sudah kamu sambungkan. Kamu bisa mematikannya di Pengaturan, bagian Akun & model. Permintaan tidak dikirim ke server Cik Hermes.

**Bekerja di aplikasi.** Kalau kamu menyuruh Cik Hermes menyelesaikan tugas di sebuah aplikasi, halaman Chrome, atau browser milik Cik Hermes sendiri, ia membaca tulisan, tombol, dan isi kolom di jendela itu setelah kamu mengizinkannya. Isi itu dikirim ke penyedia model yang namanya tertulis di kartu izin, atau tetap di laptop kalau yang dipakai otak lokal. Kalau jatah satu penyedia habis di tengah tugas, pekerjaan dilanjutkan oleh otak lokal, atau oleh penyedia lain yang sudah kamu sambungkan setelah kamu mengizinkannya lagi. Kalau tulisan di jendela tidak bisa dibaca langsung oleh Windows, Cik Hermes mengambil gambar jendela itu saja dan membacanya dengan OCR Windows di laptop. Gambar itu hanya ada di memori selama dibaca, tidak disimpan dan tidak dikirim ke mana pun. Hanya tulisan hasil bacaannya yang diperlakukan seperti isi jendela di atas. Jendela yang menampilkan sandi tidak dibaca, dan teks yang diketik tidak ikut ditulis di daftar langkah.

Kalau kamu memilih **cik-base-v1**, permintaan hanya dijawab otak lokal dan tidak dialihkan ke penyedia model lain. Pertanyaan soal hal terbaru tetap dicari di web seperti dijelaskan di bawah.

**Otak lokal** adalah model kecil yang hanya diunduh kalau kamu memintanya. Mesinnya diunduh dari GitHub dan modelnya dari Hugging Face, dan keduanya menerima alamat IP seperti unduhan biasa. Setelah itu model berjalan di laptopmu dan permintaannya tidak dikirim ke mana pun. Pencarian web tetap berjalan seperti dijelaskan di bawah.

Pertanyaan sederhana seperti jam, hitungan, kondisi laptop, dan proyek yang sedang dibuka dijawab di laptop tanpa model. Untuk proyek yang dibuka, aplikasi membaca judul jendela editor kode saja, dan hanya saat kamu bertanya.

Login ChatGPT dan GitHub Copilot ditangani aplikasi resmi mereka (Codex CLI dan Copilot CLI) di laptopmu. API key yang kamu tempel disimpan terenkripsi di laptop itu saja dan hanya diteruskan ke penyedianya sendiri.

Aksi cepat Windows (volume, kecerahan, Wi-Fi, musik, buka aplikasi, kunci, tidur dan screenshot) berjalan di laptopmu dan tidak dikirim ke model atau server. Screenshot hanya disimpan di folder Pictures\Screenshots. Pertanyaan biasa dari bar tanya cepat diperlakukan sama seperti chat di jendela utama.

Suara yang kamu ucapkan ke Cik Hermes dikenali di laptopmu dengan model Whisper dan tidak dikirim ke server. Teks hasilnya diperlakukan sama seperti chat yang kamu ketik. Fitur “Hai Cik” memakai pengenal suara offline Windows yang hanya mencari kata itu, tanpa menyimpan rekaman. Model suara diunduh sekali dari Hugging Face, yang menerima alamat IP seperti unduhan biasa.

## Google Calendar dan Gmail

Bagian ini mati sampai kamu menyambungkan akun Google sendiri di Pengaturan. Ini terpisah dari login akun Cik Hermes.

- Aplikasi membaca jadwal, serta pengirim, subjek, waktu, dan cuplikan email yang belum dibaca, hanya saat kamu memintanya atau saat ringkasan pagi dibuat.
- Data itu diambil langsung dari Google ke laptopmu. Isinya tidak dikirim ke server Cik Hermes atau ke model AI, dan tidak dipakai untuk iklan atau melatih model.
- Jawabannya tersimpan di riwayat chat terenkripsi di laptop, dan tidak ikut dikirim sebagai konteks ke model.
- Menambah jadwal dan mengirim email selalu menampilkan isi lengkapnya dan menunggu persetujuanmu.
- Izin dari Google disimpan terenkripsi di laptop. Tombol Putuskan menghapusnya dan mencabut izin di Google.

## Website publik lewat Depup

Kalau kamu minta website ditayangkan dan menyetujui kartunya, file website yang disebut di kartu dikirim ke akun Depup milikmu di depup.cloud. Siapa pun yang punya link bisa membukanya sampai waktunya habis atau kamu matikan. Cik Hermes mencari kunci akses rahasia di file itu dan membatalkan pengiriman kalau menemukannya, tapi pemeriksaan ini tidak bisa menjamin semuanya terdeteksi. Izin masuk Depup disimpan terenkripsi di laptop dan hanya dikirim ke depup.cloud.

## Cuaca dan rutinitas

Isi mode kerja, jadwal ringkasan pagi, dan kotamu disimpan terenkripsi di laptop. Untuk cuaca, nama kota dan koordinat kota itu dikirim ke Open-Meteo, yang juga menerima alamat IP kamu. Lokasi laptop tidak dibaca.

## Pencarian web

Kalau kamu bertanya soal hal yang berubah, misalnya harga, berita, jadwal, atau versi terbaru, aplikasi mencari jawabannya di web dari laptopmu. Teks pertanyaan itu dikirim ke Bing dan Google News, dan beberapa halaman hasilnya dibuka tanpa cookie atau login. Mereka menerima alamat IP kamu seperti saat membuka situs lain. Ringkasan hasilnya disimpan di proyek di laptop dan diteruskan ke model yang menjawab.

Pertanyaan yang menyebut proyek, file, akun, atau data pribadi, atau yang memuat sandi, tautan, email, atau nomor panjang, tidak dicari di web secara otomatis. Penyaring ini bisa keliru. Sesi privat tidak memakai pencarian ini. Kamu bisa mematikan pencarian otomatis dengan mematikan Mode pintar di Pengaturan.

## Menghapus data

- **Hapus data cloud** di Pengaturan menghapus ingatan proyek, catatan, tool, skor, dan contoh latihan milik akunmu di semua proyek. Penyimpanan ke akun lalu berhenti sampai kamu menyalakannya lagi.
- Data di laptop tetap ada. Hapus lewat Lupakan memori di bagian Training, lewat bagian Ingatan untuk ingatan tentang kamu dan pengingat, atau dengan mencopot aplikasi.
- Akun dan statistik penggunaan belum bisa dihapus dari aplikasi. Minta penghapusannya lewat email ke [depupdev@gmail.com](mailto:depupdev@gmail.com) dari alamat email akunmu.

## Perubahan

Tanggal di atas berubah setiap kali kebijakan ini diperbarui. Kalau kegunaan contoh latihan berubah, izin untuk melatih model ditanyakan lagi.

## Kontak

Pertanyaan soal privasi: [depupdev@gmail.com](mailto:depupdev@gmail.com). Pengembang: Depup Studio, Bandung, Indonesia.

Kebijakan ini juga tersedia di [depupstudio.com/cikharmes/privacy-policy](https://depupstudio.com/cikharmes/privacy-policy).
