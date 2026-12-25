# Kebijakan privasi Cik Hermes

Diperbarui 25 Desember 2026. Versi izin latihan model: 2026-12-14

Cik Hermes berjalan di laptop kamu. Halaman ini menjelaskan data apa yang tetap di laptop, apa yang disimpan ke akun, dan apa yang hanya dipakai kalau kamu mengizinkan. Versi publik saat ini adalah 0.49.0. Bagian [Belajar sendiri](#belajar-sendiri), [Belajar bersama](#belajar-bersama), dan [Telegram dan Discord](#sambungan) menjelaskan fitur yang belum ada di versi itu dan baru berlaku mulai versi berikutnya.

## Yang tidak pernah kami simpan di server

- API key, sandi, token, kode verifikasi, dan cookie
- Isi chat dan jawaban model, kecuali contoh permintaan singkat kalau kamu mengizinkannya (lihat [bagian izin](#izin) di bawah) dan, mulai versi berikutnya, kalimat pendek yang menjadi pelajaran di [Belajar sendiri](#belajar-sendiri)
- Isi file, kode sumber, nama file, dan lokasi folder
- Tangkapan layar dan isi halaman dari Browser kerja atau Chrome

## Yang tersimpan ke akunmu

Bagian ini aktif otomatis setelah kamu masuk, supaya laptop lain dengan akun yang sama ikut mengenal proyekmu. Kamu bisa mematikannya di Pengaturan, bagian Data proyek.

- **Akun.** Alamat email dan nama dari Google, disimpan di Supabase untuk proses masuk.
- **Perangkat dan sesi.** Nama komputer, versi aplikasi, jenis sistem operasi, waktu terakhir dipakai, dan nama penyedia model yang tersambung di tiap laptop (misalnya “Codex” atau “Claude”), disimpan di Supabase supaya kamu bisa mengecek sesi di semua laptop. Laptop dikenali dengan kode acak yang disimpan dalam bentuk hash. Login, token, dan API key penyedia model tidak ikut. Kamu bisa menghapus perangkat dari daftar atau mengeluarkan perangkat lain di Pengaturan, bagian Akun.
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

## Belajar sendiri

**Berlaku mulai versi setelah 0.49.0.** Fitur ini menyala sejak awal dan bisa dimatikan di halaman Otak Cik Hermes. Saat laptop tidak dipakai beberapa menit, Cik Hermes membaca ulang chat yang tersimpan di laptopmu untuk mencari kalimat yang tadinya salah dipahami dan cara menjawab yang kamu suka. Pembacaan ini berjalan di laptop. Kalau otak lokal sudah diunduh, otak lokal bisa ikut menebak arti kalimat yang gagal.

- **Yang disimpan di laptop.** Kalimatmu, artinya, cara menjawab yang kamu suka, dan paling banyak 40 kalimat yang belum dipahami. Semuanya terenkripsi. Kalimat yang terlihat memuat sandi, tautan, email, atau nomor panjang tidak dijadikan pelajaran. Penyaring ini bisa keliru.
- **Yang disimpan ke akun.** Kalau kamu sudah masuk dan Simpan ke akun menyala, kalimat yang sudah dipelajari, artinya, dan cara menjawab yang kamu suka disimpan ke akunmu di Turso dalam bentuk terenkripsi, supaya ikut ke laptop lain dengan akun yang sama. Pengguna lain tidak bisa melihatnya. Server memegang kunci enkripsinya, jadi ini bukan enkripsi ujung ke ujung. Seluruh isi chat dan kalimat yang belum dipahami tidak ikut disimpan ke akun.
- **Saat dipakai.** Arti kalimatnya diproses seperti pesan yang kamu ketik sendiri. Cara menjawab yang kamu suka ikut dikirim ke model yang menjawab, dalam kalimat baku seperti “Jawab singkat”.
- **Membatalkan pelajaran.** Pelajaran bisa dilihat dan dibatalkan di halaman Otak Cik Hermes. Kalimatnya dihapus dari akunmu saat laptop tersambung. Yang tersisa di server hanya kode acak dan waktunya, supaya laptop lain ikut membatalkan. Catatan pembatalannya tetap ada di laptop.
- **Menghapus chat.** Arti kalimat yang dipelajari otomatis dari chat itu ikut dihapus, di laptop dan di akunmu. Arti yang kamu ajarkan langsung dan cara menjawab yang sudah dipelajari tidak ikut terhapus.

## Belajar bersama

**Berlaku mulai versi setelah 0.49.0.** Cik Hermes belajar tool mana yang cocok untuk jenis permintaan apa dari pemakaian banyak orang. Pilihan Belajar bersama menyala sejak awal untuk pengguna yang sudah masuk dan menyalakan Simpan ke akun. Sebelum ada yang dikirim, aplikasi menampilkan pemberitahuan. Pengiriman baru dimulai setelah kamu menekan Oke, atau sehari setelah pemberitahuan itu tampil.

- **Yang dikirim.** Dua sampai lima kata umum dari daftar tetap di aplikasi (misalnya “cari”, “file”, “error”), satu sampai tiga nama alat baca bawaan (misalnya “baca file”), dan berapa kali cara itu berhasil atau gagal.
- **Yang tidak dikirim.** Kalimatmu, isi file, kode, nama file, lokasi folder, nama proyek, nama orang, kunci, dan sandi. Kata yang tidak ada di daftar tetap dibuang di laptop, dan server menolak kiriman yang memuat hal lain. Permintaan yang terlihat memuat sandi, tautan, email, atau nomor panjang tidak dihitung.
- **Penyimpanan.** Hitungan ini disimpan di Turso tanpa enkripsi tambahan, dengan identitas akun yang disamarkan dan tanggal pertama dikirim. Pilihanmu, menyala atau mati, dan waktunya juga disimpan supaya berlaku di semua laptopmu.
- **Kapan dipakai orang lain.** Setelah paling sedikit lima akun menunjukkan hal yang sama, paling sedikit 80 persen dari akun yang mencobanya berhasil, dan sudah lewat tiga hari. Pengguna lain hanya menerima kata umum dan nama alatnya, tanpa jumlah dan tanpa tahu dari siapa.
- **Batasnya.** Pola ini hanya menjadi saran alat baca mana yang dicoba dulu. Pola tidak bisa menjalankan perintah, menghapus atau mengirim sesuatu, atau mengubah kartu izin.
- **Berhenti ikut.** Matikan Belajar bersama di Pengaturan, bagian Akun & model, di kartu Data proyek. Hitungan milikmu dihapus dari server saat laptop tersambung. Mematikan Simpan ke akun hanya menghentikan pengiriman. Saran dari pengguna lain yang sudah diunduh tetap dipakai di laptopmu.

Pola yang tidak lagi didukung lima akun berhenti dibagikan. Saran yang sudah diunduh laptop lain diperbarui paling cepat sehari sekali. Pilihan ini terpisah dari [Bantu latih model Cik Hermes](#izin), yang tetap mati sejak awal.

## Laporan masalah aplikasi

Kalau aplikasi mengalami error atau berhenti mendadak, laporan singkat dikirim otomatis saat kamu sedang masuk. Kamu bisa mematikannya di Pengaturan, bagian Pembaruan dan laporan masalah.

- Isinya hanya versi aplikasi, versi Windows, jenis dan kode error, nomor baris di kode aplikasi Cik Hermes, dan jumlah kejadian.
- Pesan error, isi chat, nama file, lokasi folder, dan nama proyek tidak ikut.
- Server memeriksa akunmu supaya laporan tidak bisa dikirim sembarang orang, tetapi akunmu tidak disimpan bersama laporan. Karena itu laporan tidak bisa dicari atau dihapus per akun.

Untuk pembaruan, aplikasi memeriksa versi baru di GitHub. GitHub menerima alamat IP kamu seperti saat membuka situs lain.

## Perlindungan dari serangan

Supaya server tidak dibanjiri atau dicoba-coba orang lain, Cik Hermes menjalankan beberapa pemeriksaan. Pemeriksaan di server berlaku untuk semua versi aplikasi, termasuk 0.49.0, dan selalu aktif. Blokir sementara dan catatan tanda serangan mulai berjalan setelah server diperbarui, segera sesudah halaman ini terbit.

- **Batas permintaan.** Server menghitung jumlah permintaan tiap akun dan tiap alamat internet dalam waktu singkat. Akun dicatat sebagai kode acak. Alamat internet hanya ada di memori server selama dihitung dan tidak disimpan.
- **Blokir sementara.** Alamat yang berkali-kali mengirim izin masuk palsu ditolak selama 15 menit. Pengguna lain di jaringan yang sama bisa ikut tertolak selama waktu itu.
- **Catatan tanda serangan.** Yang dicatat hanya tanggal, jenis tandanya, jumlah kejadian, waktu terakhir, dan sebuah kode yang diganti setiap hari. Jenis tandanya adalah izin masuk palsu, permintaan terlalu cepat, akun melewati batas, kiriman terlalu besar, dan permintaan dari situs lain. Kode itu dibuat dari alamat internet atau akun dengan kunci rahasia, jadi alamat, email, dan namanya tidak tertulis di catatan.
- **Yang tidak ikut dicatat.** Isi chat, isi kiriman, izin masuk, dan API key.
- **Lama simpan.** Catatan yang lebih tua dari 30 hari dihapus saat catatan berikutnya masuk. Catatan ini hanya dipakai untuk mengenali serangan, tidak untuk iklan atau melatih model.

Vercel, tempat server berjalan, dan Supabase, tempat proses masuk, menerima alamat IP kamu seperti saat membuka situs lain, dan punya catatan serta kebijakannya sendiri.

Di laptop, Cik Hermes juga mencari kalimat yang terlihat seperti perintah tersembunyi di file, halaman web, dan pesan yang dibacanya. Pemeriksaan ini berjalan di laptop. Catatan keamanannya hanya berisi jenis kejadian, tanpa isi file atau pesan, dan tidak dikirim ke server.

## Ingatan tentang kamu dan pengingat

Cik Hermes mengingat hal yang kamu ceritakan sendiri di chat, misalnya nama panggilan, kebiasaan, aplikasi favorit, dan gaya jawaban yang kamu suka. Ingatan ini disimpan terenkripsi di laptop dan tidak disinkronkan ke akun.

- Ingatan yang cocok ikut dikirim ke penyedia model yang menjawab, bersama permintaanmu.
- Sandi, token, tautan, email, dan nomor panjang ditolak. Soal kesehatan, agama, keuangan, dan hubungan pribadi hanya disimpan kalau kamu memintanya dengan kata “ingat”.
- Kamu bisa melihat, menghapus, atau mematikannya di Pengaturan, bagian Ingatan.

**Kontrol HP** hanya berjalan saat kamu memintanya dan mengizinkannya untuk tugas itu. Cik Hermes membaca tulisan dan tombol di layar HP lewat adb, lalu mengirimnya ke model yang disebut di kartu izin. Dengan otak lokal, isi layar tetap di laptop. Aplikasi bank, dompet digital, dan sandi yang dikenali tidak dikendalikan. Alat adb diunduh dari Google setelah kamu setuju.

**Gambar layar HP.** Selama tugas di HP berjalan, gambar layarnya ditampilkan di Cik Hermes sekitar sekali per detik supaya kamu bisa mengikuti langkahnya. Gambar itu tidak dikirim ke model atau server, tidak disimpan di laptop, dan tidak masuk riwayat chat. Layar terkunci serta aplikasi bank, dompet digital, dan sandi yang dikenali tidak ditampilkan. Untuk membaca layar, HP juga membuat gambar sementara di penyimpanannya sendiri, lalu Cik Hermes menghapusnya setelah dipakai. Kalau bagian bawah layar tidak terbaca lewat adb, potongan gambar bagian itu dibaca dengan OCR Windows di laptop, dan hanya tulisan hasilnya yang diperlakukan seperti isi layar.

**Daftar chat WhatsApp di HP**, misalnya saat kamu bertanya siapa saja yang mengirim pesan, dibaca setelah kamu menyetujui kartunya dan tanpa model. Hasilnya tetap di laptop.

**Chat di aplikasi laptop**, misalnya WhatsApp, hanya dibaca setelah kamu menyetujui kartu untuk tugas itu. Nama dan isi pesan yang terlihat di jendela dikirim ke model yang disebut di kartu. Dengan otak lokal, isinya tetap di laptop. Membuka satu chat dan mengirim pesan ditanyakan lagi.

**Tugas terjadwal** dan riwayat hasilnya disimpan terenkripsi di laptop saja, dan setiap hasil disimpan sebagai chat di laptop. Saat dijalankan, perintahnya dan hasil terakhir tugas itu diproses oleh model yang kamu pilih, seperti chat biasa.

Kalau model online mau mencari di chat lamamu, Cik Hermes meminta izin dulu setiap kali, karena cuplikan yang cocok diproses oleh model itu.

Pengingat, alarm, dan timer juga disimpan terenkripsi di laptop saja. Kalimat pengingat yang dikenali aplikasi tidak dikirim ke model. Kalimat yang tidak dikenali diperlakukan seperti chat biasa. Setelah pengingat tersimpan, isinya hanya ikut ke model kalau kamu menanyakannya lewat kalimat yang dijawab model.

## Model AI yang kamu pilih

Permintaan, potongan percakapan yang terkait, ingatan proyek, dan catatan yang cocok dikirim ke penyedia model yang kamu pilih. Saat mengerjakan proyek, bagian file dan hasil tool yang dibutuhkan ikut dikirim ke penyedia itu. Penyedianya misalnya ChatGPT, GitHub Copilot, Claude, Gemini, DeepSeek, Mistral, Grok, Groq, atau OpenRouter. Penyedia itu punya kebijakannya sendiri. Model lokal lewat Ollama berjalan di laptopmu.

**Riwayat chat**, sampai 1.000 chat terakhir, disimpan terenkripsi di laptop. Saat menjawab, beberapa obrolan terakhir dan obrolan lebih lama yang berkaitan dari chat yang sama ikut dikirim ke penyedia model yang menjawab.

**Cadangan file proyek.** Sebelum Codex, GitHub Copilot, atau Hermes bekerja di mode Agent atau Akses penuh, Cik Hermes menyalin file proyek ke folder aplikasi di laptopmu, supaya perubahannya bisa dikembalikan dengan perintah “balikin perubahan terakhir”. Salinan ini tidak dienkripsi dan tidak dikirim ke mana pun. File yang namanya menandakan kunci atau sandi (misalnya .env), file di atas 50 MB, file di luar proyek, dan folder yang bisa dibuat ulang seperti node_modules tidak ikut disalin. Setiap kali cadangan baru dibuat, cadangan yang lebih tua dari 7 hari dihapus dan paling banyak 5 cadangan terbaru per proyek yang disimpan.

**Menghapus file.** File yang dihapus lewat alat hapus bawaan Cik Hermes dipindahkan ke Recycle Bin setelah kamu menyetujui kartunya. File yang dihapus lewat perintah terminal atau oleh Codex, Copilot, dan Hermes tidak masuk Recycle Bin.

Model bawaan **Cik Hermes** bukan model terpisah. Untuk tiap permintaan, Cik Hermes memilih salah satu penyedia yang sudah kamu sambungkan di laptop itu sesuai jenis tugas, dan jawabannya selalu menyebut penyedia yang menjawab. Kalau penyedia itu kehabisan kuota atau belum login, aplikasi bertanya sekali sebelum mengirim permintaan yang sama ke penyedia lain. Setelah kamu setuju, perpindahan berikutnya berjalan otomatis, hanya ke penyedia yang sudah kamu sambungkan. Kamu bisa mematikannya di Pengaturan, bagian Akun & model. Permintaan tidak dikirim ke server Cik Hermes.

**Bekerja di aplikasi.** Kalau kamu menyuruh Cik Hermes menyelesaikan tugas di sebuah aplikasi atau halaman Chrome, ia membaca tulisan, tombol, dan isi kolom di jendela itu setelah kamu mengizinkannya. Isi itu dikirim ke penyedia model yang namanya tertulis di kartu izin, atau tetap di laptop kalau yang dipakai otak lokal. Kalau jatah satu penyedia habis di tengah tugas, pekerjaan dilanjutkan oleh otak lokal, atau oleh penyedia lain yang sudah kamu sambungkan setelah kamu mengizinkannya lagi. Kalau tulisan di jendela tidak bisa dibaca langsung oleh Windows, Cik Hermes mengambil gambar jendela itu saja dan membacanya dengan OCR Windows di laptop. Gambar itu hanya ada di memori selama dibaca, tidak disimpan dan tidak dikirim ke mana pun. Hanya tulisan hasil bacaannya yang diperlakukan seperti isi jendela di atas. Jendela yang menampilkan sandi tidak dibaca, dan teks yang diketik tidak ikut ditulis di daftar langkah. Selama tugas berjalan, kamu bisa melihat pratinjau gambar jendela itu di Cik Hermes. Pratinjau ini tidak disimpan dan tidak dikirim ke mana pun.

**Mode Akses penuh.** Kalau kamu memilih mode ini, tugas rutin di aplikasi atau HP yang dikerjakan otak lokal bisa berjalan tanpa kartu izin, dan isinya tetap di laptop. Chat pribadi, halaman Chrome, dan tugas yang isinya dikirim ke penyedia model tetap ditanyakan dulu.

**Bekerja di situs lewat Browser kerja.** Kalau kamu minta Cik Hermes mengerjakan sesuatu di sebuah situs, misalnya mencari dan memutar video di YouTube, ia membaca tulisan, tombol, dan isi kolom di halaman itu. Isinya dikirim ke penyedia model yang mengerjakan tugas, atau tetap di laptop kalau yang dipakai otak lokal. Permintaanmu sendiri yang memulai tugas ini, jadi tidak ada kartu izin sebelum halaman dibaca. Isi kolom sandi tidak dibaca atau diisi. Halaman bank dan dompet digital yang dikenali tidak dikerjakan. Tombol yang dikenali untuk masuk, membayar, mengirim, atau menghapus ditanyakan dulu. Di YouTube, tombol Lewati iklan ditekan otomatis.

**Editor kode.** File dibuka dan disimpan di laptopmu, dan teks yang belum disimpan dijaga terenkripsi di laptop. Saat kamu memakai Ubah dengan AI, bagian yang kamu pilih, nama filenya, dan sedikit kode di sekitarnya dikirim ke penyedia model yang menjawab. Kalau bagian itu terlihat memuat kunci atau sandi, permintaannya hanya dikerjakan otak lokal.

**Membuat gambar.** Permintaan gambar dikirim ke ChatGPT lewat Codex CLI di laptopmu. Hasilnya disimpan di laptop, di folder gambar-cik-hermes, dan tidak dikirim ke server Cik Hermes.

Kalau kamu memilih **cik-base-v1**, permintaan hanya dijawab otak lokal dan tidak dialihkan ke penyedia model lain. Pertanyaan soal hal terbaru tetap dicari di web seperti dijelaskan di bawah.

**Otak lokal** adalah model kecil yang hanya diunduh kalau kamu memintanya. Mesinnya diunduh dari GitHub dan modelnya dari Hugging Face, dan keduanya menerima alamat IP seperti unduhan biasa. Setelah itu model berjalan di laptopmu dan permintaannya tidak dikirim ke mana pun. Pencarian web tetap berjalan seperti dijelaskan di bawah.

Pertanyaan sederhana seperti jam, hitungan, kondisi laptop, dan proyek yang sedang dibuka dijawab di laptop tanpa model. Untuk proyek yang dibuka, aplikasi membaca judul jendela editor kode saja, dan hanya saat kamu bertanya.

Login ChatGPT dan GitHub Copilot ditangani aplikasi resmi mereka (Codex CLI dan Copilot CLI) di laptopmu. API key yang kamu tempel disimpan terenkripsi di laptop itu saja dan hanya diteruskan ke penyedianya sendiri.

Aksi cepat Windows (volume, kecerahan, Wi-Fi, musik, buka aplikasi, kunci, tidur dan screenshot) berjalan di laptopmu dan tidak dikirim ke model atau server. Screenshot hanya disimpan di folder Pictures\Screenshots. Pertanyaan biasa dari bar tanya cepat diperlakukan sama seperti chat di jendela utama.

Suara yang kamu ucapkan ke Cik Hermes dikenali di laptopmu dengan model Whisper dan tidak dikirim ke server. Teks hasilnya diperlakukan sama seperti chat yang kamu ketik. Fitur “Hai Cik” memakai pengenal suara offline Windows yang hanya mencari kata itu, tanpa menyimpan rekaman. Model suara diunduh sekali dari Hugging Face, yang menerima alamat IP seperti unduhan biasa. Model kedua yang lebih akurat hanya diunduh kalau kamu memintanya di Pengaturan, juga dari Hugging Face.

## Google Calendar dan Gmail

Bagian ini mati sampai kamu menyambungkan akun Google sendiri di Pengaturan. Ini terpisah dari login akun Cik Hermes.

- Aplikasi membaca jadwal, serta pengirim, subjek, waktu, dan cuplikan email yang belum dibaca, hanya saat kamu memintanya atau saat ringkasan pagi dibuat.
- Data itu diambil langsung dari Google ke laptopmu. Isinya tidak dikirim ke server Cik Hermes atau ke model AI, dan tidak dipakai untuk iklan atau melatih model. Mulai versi setelah 0.49.0, kalau kamu menyambungkan Telegram atau Discord, isi itu bisa ikut terkirim lewat sana (lihat [Telegram dan Discord](#sambungan)).
- Jawabannya tersimpan di riwayat chat terenkripsi di laptop, dan tidak ikut dikirim sebagai konteks ke model.
- Menambah jadwal dan mengirim email selalu menampilkan isi lengkapnya dan menunggu persetujuanmu.
- Izin dari Google disimpan terenkripsi di laptop. Tombol Putuskan menghapusnya dan mencabut izin di Google.

## Telegram dan Discord

**Berlaku mulai versi setelah 0.49.0.** Kamu bisa menyambungkan bot Telegram atau Discord milikmu sendiri. Bagian ini mati sampai kamu menyambungkannya.

- **Token bot** disimpan terenkripsi di laptopmu dan hanya dikirim ke Telegram atau Discord.
- **Yang lewat Telegram atau Discord.** Pemberitahuan tugas, hasil tugas terjadwal, pengingat, dan ringkasan pagi, serta status tugas, permintaan izin, dan jawaban yang kamu minta dari HP. Kebijakan privasi mereka juga berlaku. Kunci dan kata sandi yang dikenali disamarkan dulu, tetapi penyamaran ini bisa keliru. Tiap jenis pemberitahuan menyala sejak HP dipasangkan dan bisa dimatikan.
- **Isi Google.** Kalau Google Calendar atau Gmail juga tersambung, ringkasan pagi dan jawaban yang kamu minta dari HP bisa memuat jadwal serta pengirim, subjek, dan cuplikan emailmu. Matikan pemberitahuan pengingat kalau kamu tidak mau ringkasan pagi dikirim ke sana.
- **Perintah dari HP** mati sampai kamu menyalakannya. Hanya satu akun yang kamu pasangkan dengan kode yang bisa memberi perintah. Tugas dari HP diproses seperti chat biasa dan disimpan sebagai chat terenkripsi di laptop.

**Balasan pelanggan otomatis.** Fitur ini mati sampai kamu menyalakannya. Saat menyala, pesan orang lain ke bot, beberapa pesan sebelumnya, dan informasi usaha yang kamu tulis dikirim ke penyedia model yang kamu pakai, atau tetap di laptop kalau yang menjawab otak lokal. Pesan yang butuh orang diteruskan ke HP-mu. Nama, nomor akun, dan beberapa pesan terakhir pelanggan disimpan terenkripsi di laptop, dibuang setelah 30 hari tanpa pesan saat ada pelanggan baru, dan tidak dikirim ke server Cik Hermes. Kamu yang bertanggung jawab memberi tahu pelangganmu dan mengikuti aturan yang berlaku untuk usahamu.

Tombol Hapus token menghapus token, informasi usaha, dan data pelanggan itu dari laptop. Chat dari HP tetap ada di riwayat chat sampai kamu menghapusnya, dan pesan yang sudah terkirim tetap ada di Telegram atau Discord.

## Website publik lewat Depup

Kalau kamu minta website ditayangkan dan menyetujui kartunya, file website yang disebut di kartu dikirim ke akun Depup milikmu di depup.cloud. Siapa pun yang punya link bisa membukanya sampai waktunya habis atau kamu matikan. Cik Hermes mencari kunci akses rahasia di file itu dan membatalkan pengiriman kalau menemukannya, tapi pemeriksaan ini tidak bisa menjamin semuanya terdeteksi. Izin masuk Depup disimpan terenkripsi di laptop dan hanya dikirim ke depup.cloud.

## Cuaca dan rutinitas

Isi mode kerja, jadwal ringkasan pagi, dan kotamu disimpan terenkripsi di laptop. Untuk cuaca, nama kota dan koordinat kota itu dikirim ke Open-Meteo, yang juga menerima alamat IP kamu. Lokasi laptop tidak dibaca.

## Pencarian web

Kalau kamu bertanya soal hal yang berubah, misalnya harga, berita, jadwal, atau versi terbaru, aplikasi mencari jawabannya di web dari laptopmu. Teks pertanyaan itu dikirim ke Bing dan Google News, dan beberapa halaman hasilnya dibuka tanpa cookie atau login. Mereka menerima alamat IP kamu seperti saat membuka situs lain. Ringkasan hasilnya disimpan di proyek di laptop dan diteruskan ke model yang menjawab.

Pertanyaan yang menyebut proyek, file, akun, atau data pribadi, atau yang memuat sandi, tautan, email, atau nomor panjang, tidak dicari di web secara otomatis. Penyaring ini bisa keliru. Sesi privat tidak memakai pencarian ini. Kamu bisa mematikan pencarian otomatis dengan mematikan Mode pintar di Pengaturan.

## Menghapus data

- **Hapus data cloud** di Pengaturan menghapus ingatan proyek, catatan, tool, skor, dan contoh latihan milik akunmu di semua proyek. Penyimpanan ke akun lalu berhenti sampai kamu menyalakannya lagi. Di versi 0.49.0 tombolnya ada di kartu Data proyek.
- Mulai versi berikutnya, tombol itu ada di Pengaturan, bagian Akun & model, di kartu Akun Cik Hermes paling atas, dan juga menghapus pelajaran dari Belajar sendiri serta hitungan Belajar bersama. Belajar bersama ikut dimatikan. Yang tersisa hanya pilihan mati itu dan waktunya, dengan identitas akun yang disamarkan. Kalau Simpan ke akun kamu nyalakan lagi, pelajaran yang masih ada di laptop disimpan lagi ke akun.
- Data di laptop tetap ada. Memori proyek dihapus lewat Lupakan memori di bagian Training, yang tampil di Mode lanjutan. Ingatan tentang kamu dan pengingat dihapus di bagian Ingatan. Mencopot aplikasi tidak menghapus data di laptop. Untuk menghapus semuanya, copot aplikasinya lalu hapus folder `%APPDATA%\cikharmes-agent`.
- Akun dan statistik penggunaan belum bisa dihapus dari aplikasi. Minta penghapusannya lewat email ke [depupdev@gmail.com](mailto:depupdev@gmail.com) dari alamat email akunmu.

## Perubahan

Tanggal di atas berubah setiap kali kebijakan ini diperbarui. Kalau kegunaan contoh latihan berubah, izin untuk melatih model ditanyakan lagi. Versi izin latihan model saat ini: 2026-12-14.

## Kontak

Pertanyaan terkait privasi: [depupdev@gmail.com](mailto:depupdev@gmail.com). Pengembang: Depup Studio, Bandung, Indonesia.

Kebijakan ini juga tersedia di [depupstudio.com/cikharmes/privacy-policy](https://depupstudio.com/cikharmes/privacy-policy).
