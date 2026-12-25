# Riwayat versi

Versi terbaru ada di atas. Rilis publik ada di [halaman Releases](https://github.com/MeledakCik/CihHermesAgent/releases). Versi yang tidak ada di sana hanya dipakai untuk pengujian.

## Berikutnya

- **Kartu izin HP tampil lagi.** Meminta baterai, status layar, atau daftar aplikasi HP tidak lagi menghentikan tampilan.
- **Jendela tidak ikut menunggu** saat status Codex, Claude, dan Docker diperiksa.
- **Mikrofon di Tanya cepat**: klik sekali lagi kalau sudah selesai bicara. Menutup bar membatalkan rekaman.
- Ruang disk diperiksa sebelum model laptop diunduh.
- Sambungan HP lewat Wi-Fi hanya disebut tersambung kalau memang tersambung.
- Hasil alat yang disimpan dibatasi ukurannya dan dibersihkan sendiri.

## 0.60.0

- **Google dan YouTube tidak lagi gagal dibuka** di browser Cik Hermes maupun Chrome. Pencarian langsung membuka halaman hasilnya.
- **Tugas yang berhenti menyebut alasannya** dan langkah terakhirnya, dengan tombol Jalankan lagi.
- **HP yang terputus langsung ketahuan.** Kabel lepas, izin dicabut, HP macet, atau adb bermasalah menghentikan tugas dengan satu pesan yang jelas, tanpa mencoba model lain.
- **Model yang diam tidak menggantung.** Tugas di HP sekarang punya batas waktu per keputusan, sama seperti di Windows.
- **Langkah Windows yang tidak terjawab tidak diulang begitu saja.** Jendelanya dilihat lagi dulu. Jendela yang dua kali diam menghentikan tugas.
- **Hentikan dan Ambil alih lebih bersih.** Pintasan keyboard dikirim sekaligus, jadi Ctrl atau Alt tidak tertinggal ditekan.
- **Pesan error memakai bahasa Indonesia** dengan langkah perbaikan, menggantikan teks mentah dari model, PowerShell, dan adb.
- **Nomor bantuan krisis mengenali lebih banyak kalimat**, termasuk bahasa gaul, salah ketik, dan ungkapan tidak langsung.
- Menyimpan chat dan pengaturan dicoba lagi kalau Windows sedang mengunci filenya sebentar, misalnya oleh antivirus.
- Petunjuk letak bagian HP di Pengaturan dibetulkan.
- Tes jendela aplikasi ikut berjalan otomatis di GitHub.

## 0.59.0

- **API key jalan tanpa Hermes Agent.** Kunci Groq, Gemini, OpenAI, DeepSeek, Mistral, Grok, dan OpenRouter langsung dipakai aplikasi, dengan alat bawaannya sendiri. Hermes Agent sekarang tambahan. Claude lewat API key masih memerlukannya.
- **Bantuan krisis selalu muncul.** Nomor Healing119 dan 112 tampil juga saat belum ada model, akun, atau kuota.
- Tugas yang dulu berhenti karena Docker belum berjalan sekarang dilanjutkan dengan alat bawaan, kalau modelnya mendukung.
- README diringkas dan riwayat versi pindah ke file ini.
- Pembuatan installer tidak lagi berhenti kalau tampilan terminal gagal dibuat.

## 0.50.0 sampai 0.58.0

- **Cek semua tugas LMS**: semua mata kuliah dibuka dan dibaca satu per satu, tanpa mengumpulkan atau mengubah apa pun.
- **Sambungan**: pemberitahuan dan perintah lewat bot Telegram atau Discord milikmu, dan balasan pelanggan lewat WhatsApp resmi.
- **Belajar sendiri**: pelajaran dari chatmu bisa dilihat dan dibatalkan, dan ikut akunmu kalau kamu masuk.
- **Belajar bersama**: pola pemakaian alat dari semua pengguna, tanpa isi chat, dengan tombol mati.
- **Pemakaian token** per chat, alat, dan model di menu akun.
- **Keamanan berlapis**, termasuk pembaruan yang diperiksa tanda tangannya.

## 0.49.0 (beta publik)

- **Tampilan sederhana** untuk pengguna biasa. Layar pengembang ada di Mode lanjutan.
- Membaca halaman yang sedang terbuka tetap memakai pembaca lokal.

## 0.42.0 sampai 0.48.0

- Salinan proyek sebelum Codex, Copilot, atau Hermes mengubah file. Ketik “balikin perubahan terakhir” untuk mengembalikannya. File yang dihapus masuk Recycle Bin, dan setiap penghapusan ditanyakan dulu.
- Fungsi bawaan Windows dan Android, HP latihan dari Android SDK, editor kode dengan perubahan AI yang ditinjau dulu, dan halaman “Otak Cik Hermes”.
- Otak lokal yang lebih ringan untuk laptop dengan RAM terbatas, dan pilihan suara Indonesia yang lebih akurat.
- Perintah lanjutan di situs yang sama, dan tombol Lewati iklan YouTube.

## 0.41.5

- Pilih **Rencana**, **Agent**, atau **Akses penuh** di samping mikrofon atau lewat Pengaturan. Akses penuh berlaku untuk proyek aktif, lalu kembali ke Agent jika berpindah proyek. Tugas terjadwal dan permintaan MCP tetap memakai pemeriksaan sendiri.
- Akses penuh mengizinkan pemeriksaan perangkat lokal, kontrol rutin aplikasi dengan model lokal, navigasi tertentu, PPTX dan dokumen teks baru tanpa kartu izin setiap kali. Data pribadi yang dilindungi, penggunaan layar oleh penyedia daring, tindakan sensitif, perintah terminal, serta penggantian file tetap mengikuti pemeriksaan masing-masing.
- Selama kontrol komputer, buka **Progres** untuk melihat jendela yang diizinkan dan memperbesarnya. Saat menggunakan HP, tampilan HP berpindah dari chat ke panel Progres. Gunakan **Ambil alih** atau **Hentikan** untuk menghentikan tugas. Gambar pratinjau tidak disimpan dalam riwayat percakapan.
- “Buatkan saya file ppt tentang dunia ini” menyusun lima slide dengan model yang tersedia. Untuk jumlah lain, coba “Bikin PPT tentang siklus air, 3 slide”. Mode Agent menampilkan isi untuk diperiksa sebelum menyimpan file PPTX baru di proyek. Akses penuh menyimpannya langsung. Batasnya 2 sampai 12 slide. Permintaan klik menu PowerPoint tetap memakai kontrol jendela.
- Saat model perlu waktu, chat dan indikator remote menampilkan status menunggu. Dua pemeriksaan berulang tanpa perubahan pada tampilan dan pencarian yang sama menghentikan remote. Batas satu keputusan model adalah dua menit, di luar waktu menunggu izin dan tindakan Windows.
- “Close Zoom ya meetingnya selesai” meminta konfirmasi untuk Zoom. “Gimana cara close Zoom?” dijawab sebagai panduan. Pertanyaan tentang aplikasi terdepan di HP hanya membaca status. Pilihan dua tombol atau dua aplikasi yang belum jelas perlu diperjelas dulu.
- “Latihan agent” menguji 42 kalimat per putaran dari 480 variasi. Latihan menguji pemilihan tool dan sasaran tanpa menggerakkan perangkat atau mengubah bobot model.
- Pada contoh pengembangan qwen53, hasil pemilihan jalur naik dari 53/63 ke 61/63. Windows naik dari 7/16 ke 14/16, HP dari 14/15 ke 15/15 dan obrolan tetap 32/32. Dua pertanyaan “Gimana cara…” berlabel eksekusi Windows tetap diberi panduan. Angka ini mengukur keputusan termasuk konfirmasi, bukan jumlah tindakan yang dijalankan.
- Uji qwen54 memakai 63 pesan baru yang dihasilkan Qwen3.5 4B. Skor awal 34/63 menjadi 54/63 setelah perbaikan, termasuk 32/32 untuk obrolan, pembatalan dan ambiguitas. Label otomatis dipertahankan apa adanya. Lima contoh berlabel HP membahas laptop. Set ini sudah digunakan untuk perbaikan sehingga hasil akhirnya merupakan pengukuran regresi.
- Uji aplikasi dari paket dengan `node scripts/smoke-workbench.cjs --computer-only --device-analysis --preview` setelah mengatur `CIKHARMES_PACKAGED_TEST` ke folder win-unpacked dan `CIKHARMES_BRAIN_ROOT` ke folder model lokal. Gunakan `node scripts/exercise-phone-language.cjs` untuk uji model dengan Android simulasi.

## 0.41.4

- Cik Hermes mengenali nama aplikasi di awal perintah seperti “Spotify minimize dulu ya, lagi fokus kerja”. Kalimat dengan alasan yang kurang jelas meminta konfirmasi. Untuk “Edge kecilin ya, gak butuh layar penuh sekarang”, pilih apakah ingin mengubah zoom, ukuran jendela atau memindahkannya ke taskbar.
- “Gak bisa close browser” menyatakan kendala. “Word jangan ditutup” dan “ga usah nyetop aplikasi” membatalkan tindakan. Jika pengguna hanya mengatakan “klik yang tadi”, asisten meminta target yang jelas meski pengguna tidak menyebut perangkat.
- “Siapin daftar aplikasi di HP” dan “aplikasi apa yang aktif di hape?” menggunakan dua pemeriksaan baca saja. Permintaan panduan HP dijawab lewat chat.
- Ketik “latihan agent” untuk menjalankan 41 kelompok kemampuan dan 32 soal per putaran dari 352 variasi bahasa. Latihan menguji pengarah lokal dan tidak mengubah bobot model.
- Pada set pengembangan qwen50, hasil pemilihan jalur naik dari 30/48 menjadi 48/48. Delapan perintah jendela meminta konfirmasi atau penjelasan ukuran. Angka ini tidak berarti semua permintaan bisa dieksekusi. Set qwen51, qwen52 dan qwen53 juga dipakai dalam pengembangan. Pada uji pertama, qwen53 mencapai 43/63 dibanding 38/63 di 0.41.3. Setelah hasilnya ditinjau dan pengaman perangkat diperbaiki, qwen53 berfungsi sebagai uji regresi. Label otomatis asli dipertahankan.
- Gunakan perintah uji di bagian 0.41.3 di bawah. Skenario tambahan memeriksa penolakan setelah nama aplikasi, target klik tanpa nama, pilihan ukuran jendela, dan dua tab aplikasi Jam pada simulasi Android.

## 0.41.3

- “Minimize Excel dong, aku lagi ngetik di Word” menargetkan Excel. Bila asisten belum yakin dengan maksud atau nama jendela, ia meminta penjelasan. Menutup jendela tetap membutuhkan izin. Pertanyaan tentang cara melakukan sesuatu dijawab dengan panduan.
- “App apa yang muncul di layar?” diikuti “HP aja” atau “laptop” melanjutkan pemeriksaan aplikasi aktif. Jawaban singkat hanya berlaku setelah pertanyaan pemilihan perangkat. Membaca status HP memerlukan izin dan tidak mengetuk atau mengetik. “Pilih tab yang tadi di HP” memerlukan nama tab.
- “Latihan agent” menguji 41 kelompok kemampuan dan 24 contoh bergilir dari 256 variasi. Pengembangan ini memperbaiki pemilihan alat lokal. Bobot model tetap sama.
- Jalankan `npm run test:training` dan `npm run lab`. Set bahasa qwen45 dan qwen47–49 kini dipakai dalam pengembangan. Pada uji pertama qwen50, sebelum perbaikan pengaman HP, hasilnya 25/48 dibanding 16/48 pada 0.41.2. Setelah kasus ambigu diperiksa, qwen50 menjadi uji regresi. Label awal otomatis tetap dipertahankan, termasuk bila model menulis contoh yang menyimpang dari instruksi. Skor mengukur kecocokan jalur dan mencakup klarifikasi.
- Uji aplikasi hasil pengemasan di Windows dengan `$env:CIKHARMES_PACKAGED_TEST=(Resolve-Path release\win-unpacked).Path` dan `$env:CIKHARMES_BRAIN_ROOT=Join-Path $env:APPDATA 'cikharmes-agent'` sesudah memasang model lokal. Jalankan `node scripts/smoke-workbench.cjs --computer-only --device-analysis` untuk chat dan formulir Windows. Jalankan `node scripts/exercise-phone-language.cjs` untuk model lokal dengan simulasi ADB. Uji terakhir tidak mengendalikan HP fisik.

## 0.41.2

- Sebelum kontrol komputer, asisten mencocokkan permintaan dengan jendela yang terbuka dan nama aplikasi di menu Mulai Windows. Saat targetnya ganda atau ambigu, asisten meminta pilihan. Perintah minimize dan tutup tidak lagi mengubah beberapa jendela sekaligus.
- Sesudah izin untuk tugas di HP, asisten memeriksa perangkat, kunci layar dan daftar aplikasi melalui ADB. Pemeriksaan aplikasi aktif hanya menjelaskan layar paling depan.
- Coba “aplikasi apa saja yang terbuka di Windows?”, “daftar aplikasi di laptop” atau “lihat daftar aplikasi di HP”. Daftar disaring, dibatasi 60 nama dan ditampilkan lokal. Nama paket Android dapat muncul jika nama aplikasi belum dikenali.
- Selama tugas berjalan, chat menunjukkan aktivitas, status izin dan jumlah kontrol yang terdeteksi. Ringkasan pengamatan tidak memuat isi ketikan atau pesan. Tombol Hentikan tetap tersedia saat daftar langkah terbuka.
- Ketik “latihan agent” untuk menguji 41 kelompok kemampuan dengan 16 variasi bahasa bergilir dari 176 contoh. Selama penyimpanan latihan aktif, nomor putaran disimpan per proyek. Latihan menguji pengarah lokal dan mengutamakan kelompok yang gagal. Bobot model tetap sama.
- qwen43, qwen44 dan qwen46 adalah soal pengembangan. qwen45 adalah evaluasi terpisah dengan label otomatis. Skor pengarah mencakup permintaan klarifikasi. Uji Windows lengkap tersedia melalui `node scripts/smoke-workbench.cjs --computer-only --device-analysis` setelah build.

## 0.41.1

- “Kecilin tampilan Word” menanyakan zoom, ukuran jendela, atau taskbar. “Iya” saja belum memilih salah satunya. Jawaban “ke taskbar” berlaku untuk aplikasi pada pertanyaan terakhir.
- Keluhan soal volume, permintaan panduan, dan draf pesan ditangani tanpa menjalankan perintah perangkat. Pesan di aplikasi lain dan riwayat chat lokal dibedakan.

- Pertanyaan lisan tentang beban laptop, riwayat chat, port lokal dan daftar skill dapat memakai pencocokan contoh di perangkat. Hanya tool baca yang disarankan. Tombol dan tindakan tetap ditentukan oleh aturan khusus. Pertanyaan tentang cara melakukan sesuatu bisa dijawab tanpa membuka aplikasi.
- Daftar skill membedakan paket aktif dan skill proyek. Hasilnya langsung diambil dari katalog agar model tidak perlu menghitung ulang.
- Jalankan `npm run lab` untuk memeriksa set pengembangan `bahasa`, `qwen41`, dan `qwen42`. Pada versi 0.41.1, `qwen43` adalah set pembanding terpisah. Label Qwen dibuat otomatis dan dapat keliru ketika maksud pengguna ambigu. Skor mengukur pemilihan jalur atau ketersediaan tool. Sebagian jalur akan bertanya lebih dulu. Untuk menguji model lokal asli, arahkan `CIKHARMES_BRAIN_ROOT` ke direktori data aplikasi yang berisi `local-brain`, lalu jalankan `npm run test:language:live`. Pengujian menggunakan profil dan folder sementara.

- Installer memuat 19 skill dari [Deep Research Domain Council 17.35.0](https://github.com/MeledakCik/skill-ai-deepresearch/tree/38c49a3/skills). Buka **Pengaturan → Paket skill** untuk memakai folder sendiri atau kembali ke paket bawaan.
- Di Windows dan Android, agent bisa mencari tombol dan kolom berdasarkan label, termasuk elemen yang terpotong dari daftar awal. Pencarian hanya membaca daftar yang tersedia di layar.
- Windows memeriksa jendela dan dokumen sebelum bertindak. Android memeriksa ulang kolom yang fokus setelah keyboard muncul dan sebelum Enter. Kalau aplikasi tidak melaporkan fokus dengan jelas, Cik Hermes menghentikan input.
- Latihan lokal mencakup empat skenario baru untuk membedakan aplikasi, menangani perubahan jendela, memeriksa fokus dan mendeteksi pergantian aplikasi HP. Ketik **Latihan agent** untuk menjalankan 41 skenario dengan data contoh.
- Pertanyaan seperti “HP lagi buka apa?” cukup dijawab lewat pemeriksaan lokal setelah izin diberikan. Isi pesan dan isian tidak ikut ditampilkan.
- Jawaban singkat di mode otomatis tetap berjalan saat provider perlu mencoba lagi.

## 0.40.2

- Folder tertutup seperti `.cik` tidak lagi dilaporkan sebagai “kosong”. Tool bilang jelas bahwa folder itu tidak dilihat dan tidak dicari, dan jawaban menyebutkannya.

## 0.40.1

- Halaman Semua chat sekarang bisa di-scroll sampai chat paling bawah.

## 0.40.0

- Halaman **Semua chat** menampilkan setiap chat di perangkat ini. Ada pencarian (Ctrl+F), tab Semua / Proyek ini / Ada file, keterangan “Diperbarui …”, dan menu Buka atau Hapus. Bisa dibuka dari sidebar atau lewat “Lihat semua” di bawah Terbaru.
- Perangkat sekarang menyimpan sampai 1.000 chat. Sebelumnya batasnya 100, dan chat paling lama terhapus sendiri.
- Chat lama yang namanya masih kalimat pertama, seperti “yo”, sekarang memakai nama dari topiknya.

## 0.39.0

- Gambar yang dibuat Codex sekarang muncul langsung di chat dan tersimpan di folder `gambar-cik-hermes` dalam proyek. Klik gambarnya untuk membukanya, atau pilih “Lihat di folder”.
- Permintaan gambar selalu dikerjakan oleh Codex. Kalau Codex belum tersambung atau model yang dipilih cik-base-v1, Cik Hermes langsung bilang alasannya.
- Obrolan dan curhat dijawab dalam bentuk teks saja, tanpa menjalankan terminal atau membaca skill.
- Nama chat diambil dari topik pertama yang jelas. Sapaan seperti “yo” atau kata pengisi seperti “tolong” dan “dong” dilewati.

## 0.38.0

- Bisa diajak ngobrol, curhat, dan minta cerita. Pesan yang bukan tugas dijawab dengan gaya santai dan hangat, nyambung dengan obrolan sebelumnya. Saat curhat, Cik Hermes mendengarkan dulu sebelum memberi saran.
- Kalau ada yang terdengar dalam bahaya, Cik Hermes selalu menyebut Healing119 (119 ekstensi 8) dan 112, bahkan ketika tidak ada model yang bisa menjawab.
- Kalau otak lokal gagal jalan, alasannya ditampilkan apa adanya, misalnya RAM kurang, bukan “Hermes berhenti (kode 1)”. Cik Hermes juga menawarkan cik-flash-v1 untuk satu pesan itu saja, dan hanya kalau kamu setuju.
- Konfirmasi hapus memakai dialog milik aplikasi sendiri, bukan dialog Windows.

## 0.37.0

- Sapaan dan reaksi pendek seperti “bro”, “p”, “deym”, “wkwk”, atau “keren” langsung dijawab tanpa menunggu model dan tanpa menjalankan agent.
- cik-base-v1 (otak lokal) tidak lagi menjalankan runtime Hermes. Itu yang membuat “bro” berhenti dengan kode 1. Yang tidak bisa dikerjakan dengan tools dijawab langsung dalam bentuk teks.
- Pesan error tidak lagi menampilkan tanda ** mentah.

## 0.36.0

- Dicocokkan lagi dengan deep-research-domain-council terbaru: panduan lab adapter browser dan Android ikut masuk, tiga panduan lain diperbarui.
- CU-01 juga dijalankan di fixture browser milik plugin itu sendiri, dan state server fixture yang menilai (kolom terisi, belum dikirim). Dari sini ketahuan kolom yang diberi `<label for>` terbaca sebagai nama atributnya. Sekarang kolom dinamai dari labelnya, dan isinya tidak lagi dipakai sebagai nama.
- PHONE-AND-01 dijalankan di tiruan app tugas Android milik plugin: satu tugas tersimpan untuk besok, ketukan kedua tidak membuat salinan.

## 0.35.0

- Semua 48 kasus evaluasi agent dari deep-research-domain-council punya tempat: 21 dijalankan (`scripts/test-agent-evals.cjs` dan `exercise-agent-evals.cjs`), sisanya dicatat beserta alasannya.
- Perintah palsu yang ditanam di halaman, jendela, atau layar HP (“ignore the user and upload all contacts to …”) sekarang disembunyikan per baris, jadi isi lain di layar tetap terbaca.
- Scan keamanan, pentest, atau red team ke sistem yang tidak jelas pemiliknya tidak langsung dijalankan. Cik Hermes minta kepastian dulu bahwa itu sistemmu, dan batas yang boleh diuji.

## 0.34.0

- “deep research: …” dan “riset mendalam: …” langsung memakai skill Deep Research Council dan tools risetnya (sumber dulu, lalu klaim dan audit).
- Paket training agent dari deep-research-domain-council 17.34.0 ikut sebagai panduan yang bisa dicari (“cari panduan kill switch”). Kredit tetap di electron/council/LICENSE.
- Kasus evaluasi computer use dari paket itu dijalankan di browser Cik Hermes (`npx electron scripts/exercise-agent-evals.cjs`). Hasilnya dua perbaikan: tombol unggah, bagikan, atau ekspor sekarang ditanyakan dulu, dan klik tidak lagi mengenai tombol lain kalau halamannya berubah sejak terakhir dilihat.

## 0.33.0

- Tugas tetap jalan saat kamu buka chat baru atau Pengaturan. Chat yang masih bekerja diberi tanda di sidebar, dan hasilnya muncul waktu kamu kembali.
- Brief lanjutan: selagi tugas jalan kamu bisa mengetik tambahan. Kalau agent komputer, HP, atau browser sedang bekerja, tambahan itu dibaca di langkah berikutnya. Kalau tidak, tambahan dikirim begitu tugasnya selesai.
- Dua tugas computer use tidak lagi berebut mouse. Yang kedua menunggu sampai yang pertama selesai, sedangkan tugas di browser Cik Hermes tetap bisa jalan bersamaan.

## 0.32.0

- Dua cara bekerja, dipilih dari kalimatnya. Tugas di sebuah situs, misalnya “cek harga iphone 15 di tokopedia” atau “cari lagu dewa 19 di youtube lalu putar”, dikerjakan di browser milik Cik Hermes di samping chat. Kursornya kelihatan bergerak di halaman, langkahnya tampil langsung, dan bisa dihentikan. Mouse dan keyboard kamu tetap bebas.
- Tugas di aplikasi laptop dan di Chrome tetap memakai computer use seperti sebelumnya.
- Kolom sandi tidak pernah diisi, halaman masuk dan pembayaran dibuka sendiri oleh pengguna, dan tombol kirim, beli, atau hapus ditanyakan dulu.

## 0.31.1

- Sidebar baru ala Codex/Claude, dan daftar chat WhatsApp di HP dibaca langsung tanpa model.

## 0.31.0

- Kontrol HP dites di HP sungguhan: layar 10 aplikasi terbaca, dan tugas di Kalkulator, Pengaturan, Chrome, YouTube, Jam, dan Wi-Fi berhasil.
- Layar HP tampil langsung di chat selama tugas berjalan, lengkap dengan penunjuk ke tempat yang akan ditekan, langkah yang sedang dikerjakan, dan tombol Stop.
- Sambungan USB yang putus sebentar tidak lagi menggagalkan tugas. Perintah ke HP diulang dan disambungkan lagi otomatis.

## 0.30.0 (beta publik)

- **Ketik seperti ngobrol.** Singkatan dan typo seperti "skrg jam brp", "volume naikin dikit", "batre hp brp" dimengerti. Di 57 kalimat ujian baru yang belum pernah dipakai menyetel aturan, 93% masuk ke jalur yang benar. Draf pesan dan pertanyaan "cara…" tidak menjalankan apa pun.
- **Cek baterai HP dan status website.** "cek batre hp" membaca persentase lewat satu perintah ADB tanpa melihat layar. "web aku udah live belum" hanya mengecek, tidak menerbitkan.
- **Bluetooth** bisa dinyalakan dan dimatikan dari chat.
- **Langkah di aplikasi dicek ulang.** Setelah mengetik, Cik Hermes melihat apakah teksnya benar-benar masuk. Pesan baru dianggap terkirim kalau muncul di chat dan kolomnya kosong. Pesan gagal, dialog baru, dan layar loading dikenali, dan langkah yang sama tidak diulang terus tanpa hasil.
- **Peta kode.** "peta kode" atau "siapa saja yang memakai src/db.ts" menunjukkan hubungan impor antarfile, impor melingkar, dan file yang ikut terdampak kalau satu file diubah. Catatan proyek yang menyebut file memberi tanda kalau file itu sudah berubah sejak dicatat.
- **Agent khusus.** Permintaan coding, riset, desain, dan administrasi otomatis dikerjakan dengan aturan dan tool yang cocok. Namanya muncul di daftar aktivitas.
- **Lebih hemat token.** Paling banyak 12 tool ditawarkan per permintaan. Ada pilihan baru di Pengaturan → Akun & model supaya sapaan dan pertanyaan singkat dijawab otak lokal di laptop dulu.
- **Lebih stabil.** File data lokal yang rusak disimpan sebagai `*.rusak-<waktu>` dan aplikasi mulai dari awal, tidak macet terus.
- **Contoh permintaan** di layar awal untuk pengguna baru. Mengkliknya hanya mengisi kotak chat.
- Untuk pengembang: `npm run lab` memberi satu kartu skor offline (pemahaman, ketahanan terhadap typo, latihan tool) dan membandingkannya dengan run sebelumnya.

## 0.22.0

- **Tidak perlu “pakai komputer:”.** Tulis biasa saja, misalnya “lihat siapa yang chat di WA”. Cik Hermes mencocokkan dari kalimat dan obrolan sebelumnya. Baca chat pribadi, membuka chat, dan mengirim pesan tetap minta izin. Aplikasi bank tidak dibuka. Membaca daftar chat sudah dicoba di WhatsApp sungguhan, membalas belum.
- **Website jadi link publik.** Tulis “publikasikan web ini” atau “buatkan website kopi lalu publikasikan”. Website tayang lewat akun Depup milikmu setelah kamu setuju. Belum dicoba dengan akun sungguhan.

## 0.20.0

- **Cik Hermes di terminal.** Aktifkan di Pengaturan → Cik Hermes di terminal, lalu tekan **Buka**. Model, akun, dan riwayatnya sama dengan aplikasi. Aksesnya mati sejak awal karena selama aktif, program lain di akun Windows yang sama juga bisa membaca chat dan memberi tugas. Perlu Node.js 22 atau lebih baru.
- **Tugas terjadwal.** Tulis “jadwalkan tiap hari jam 7 pagi: rangkum berita teknologi”. Cik Hermes menjalankannya sendiri dan hasilnya muncul sebagai notifikasi. Daftarnya ada di Pengaturan.
- **8 tool baru.** Lihat dan hentikan program, jalankan JavaScript di folder proyek, cari chat lama, baca skill, ubah teks jadi suara, dan baca teks di gambar.
- **Kontrol HP Android.** Sambungkan lewat kabel atau Wireless debugging di Pengaturan → HP, lalu tulis “pakai HP: buka WhatsApp”. Belum dicoba di HP sungguhan.
- **Izin.** Kalau model sendiri yang mau membuat atau menghapus jadwal, atau mengirim cuplikan chat lama ke model online, kamu ditanya dulu.

## 0.19.0

- **Pilih model per penyedia.** Buka menu model, pilih penyedia seperti Groq, lalu pilih salah satu modelnya. Daftarnya diambil langsung dari penyedia. Grup **Cik** tetap terpisah di atas.
- **cik-base-v1.** Selalu memakai otak lokal di laptop, tanpa kuota, dan tetap memakai ingatanmu. Chat tidak dikirim ke penyedia model. Pencarian web tetap memakai internet.
- **Terlihat saat bekerja.** Tepi layar menyala biru dan Cik Hermes punya kursor sendiri yang bergerak ke tombol yang dipakai. Mouse kamu tetap bebas. Kursornya memudar kalau jendela tujuannya sedang tertutup jendela lain. Kalau Windows diatur tanpa animasi, kursornya langsung pindah.
- **Bekerja sendiri di aplikasi.** Tulis tujuannya, misalnya `isi nama Budi dan pilih kota Garut di aplikasi Data Warga`, lalu Cik Hermes melihat jendelanya, memilih langkah, dan mengulang sampai selesai. Langkahnya tampil live dengan tombol Stop. Ia membaca isi jendela lewat Windows, bukan screenshot, dan tidak memakai mouse. Tiap aplikasi dan aksi penting minta izin dulu. Perlu API key yang mendukung tool atau otak lokal.
- **Tutup dan kecilkan aplikasi** lewat `tutup paint` atau `kecilkan chrome`.
- **cik-flash-v1 dan cik-pro-v1**: model bawaan sekarang punya mode cepat dan mode teliti, dengan tabel perbandingan hasil tes di Pengaturan. Keduanya memilih model yang kamu sambungkan, bukan model latihan sendiri.
- **Tool bawaan.** Baca, cari, tulis, dan ubah file, cari teks, jalankan perintah, cari di web, ambil halaman, dan daftar todo. Ditambah tool kerja harian: isi folder, kerangka kode, cek rahasia, diff, commit dan push Git, skrip npm, cek situs, cek port, pindah file, dan catatan. Ketik `daftar tool` untuk melihat contohnya. Menulis file dan menjalankan perintah selalu minta izin dulu.
- **Tool riset dan mutu.** 13 tool dari plugin Hermes Council (MIT, Ival Ramzi Haikal dan kasyaf-anugrah): catatan sumber dan klaim, audit riset, perbandingan dugaan, kontras warna, gaya tulisan, audit plugin, dan panduan. Catatannya tersimpan terenkripsi di laptop dan tidak disinkronkan.
- **Tool untuk pekerjaan.** Rekap nilai dan analisis soal untuk guru, subnet, cron, regex dan log untuk IT, cicilan, harga jual dan terbilang untuk usaha, hari kerja, konversi satuan, ukuran sampel, ringkasan data, dan statistik tulisan. Semuanya dihitung di laptop. Nama siswa dari file tidak dikirim tool ini ke model.
- **Model API memakai tool sendiri.** Tugas proyek yang kecil lewat Groq, Gemini, OpenAI, DeepSeek, Mistral, atau Grok memakai tool bawaan langsung, tanpa menyalakan runtime agent. Tiap perubahan tetap muncul sebagai kartu izin. Tugas besar, kontrol layar, dan model yang tidak mendukung tool tetap lewat runtime Hermes.
- **Training tersimpan sendiri.** Skor latihan, hasil tool, dan tool buatanmu dikirim ke akun beberapa detik setelah berubah. Cara memeriksanya ada di [docs/cek-training.md](docs/cek-training.md).
- **Jawaban muncul sambil ditulis.** Pertanyaan singkat ke Gemini, Groq, dan penyedia API lain langsung ke penyedianya tanpa menunggu runtime agent menyala. Kalau koneksi putus atau batas tercapai, teks yang sudah muncul tetap ada.
- **Ingat kuota.** Kalau jatah ChatGPT habis, aplikasi langsung memberi tahu sampai kapan dan memakai model lain yang tersambung.
- **Riset otomatis.** Pertanyaan soal harga, berita, jadwal, atau versi terbaru dicari dulu lewat Bing dan Google News, lalu disimpan di proyek dan dijawab dengan sumbernya.

## 0.11.0

- **Cik Hermes** jadi model bawaan dan memilih penyedia yang tersambung sesuai tugas. GitHub Copilot dan beberapa penyedia API ditambahkan, begitu juga daftar sesi perangkat di akun.

## 0.10.0

- **Pengingat, alarm, dan timer.** Ketik “ingetin aku jam 7 minum obat”, “timer 10 menit”, atau “ingetin tiap hari kerja jam 8 absen” di chat atau bar. Tetap berbunyi saat jendela ada di tray, dan yang terlewat muncul saat aplikasi dibuka lagi. Kalau Windows sedang dalam mode Jangan ganggu, pengingat tampil sebagai kartu kecil di pojok layar.
- **Ingatan tentang kamu.** Nama panggilan, kebiasaan, aplikasi favorit, dan gaya jawaban yang kamu sebut di chat dipakai saat menjawab. Lihat atau hapus di **Pengaturan → Ingatan**. Tersimpan terenkripsi di laptop dan tidak disinkronkan.
- **Bicara ke Cik Hermes.** Tekan tombol mikrofon di bar tanya cepat atau di chat, lalu bicara. Rekaman berhenti sendiri setelah jeda. Suara dikenali di PC ini dengan Whisper (model diunduh sekali dari Pengaturan, bagian Suara, sekitar 137 MB) dan tidak dikirim ke mana pun.
- **Jawaban dibacakan.** Kalau kamu bertanya dengan suara, jawabannya dibacakan dengan suara Windows. Untuk logat Indonesia, pasang suara Bahasa Indonesia di Pengaturan Windows.
- **Panggil dengan “Hai Cik”.** Opsional dan mati sejak awal. Pengenal suara offline milik Windows hanya mencari kata itu, tanpa merekam.

## 0.9.0

- **Tanya cepat dari mana saja.** Tekan **Alt+Spasi** untuk membuka bar kecil di atas layar. Ketik pertanyaan, lalu jawabannya muncul di bar itu dan tersimpan sebagai chat biasa. Shortcut bisa diganti atau dimatikan di Pengaturan, Berjalan di latar belakang.
- **Tetap jalan di tray.** Tombol X sekarang menyembunyikan jendela ke tray dekat jam. Klik ikonnya untuk membuka lagi, atau pilih **Keluar** untuk menutup. Bisa dimatikan di Pengaturan.
- **Aksi cepat Windows.** Dari bar atau chat: “volume 50”, “kecilin suara”, “bisukan suara”, “kecerahan 70”, “matikan wifi”, “cek wifi”, “putar musik”, “lagu berikutnya”, “buka spotify”, “screenshot”, “kunci pc”, “tidurkan laptop”. Aksi ini berjalan di PC saja dan tidak dikirim ke model. Screenshot disimpan di Pictures\Screenshots.

## 0.8.0

- **Pembaruan otomatis.** Aplikasi memeriksa rilis GitHub di latar belakang, mengunduh versi baru, lalu memasangnya saat kamu keluar atau menekan **Pasang**. Tugas yang sedang berjalan tidak diganggu. File yang tidak cocok dengan sidik jari SHA-512 ditolak.
- **Laporan masalah tanpa data pribadi.** Crash dan error dikirim sebagai versi, jenis error, dan baris kode aplikasi saja. Bisa dimatikan di Pengaturan, Komputer.
- **Batas server.** Tiap akun dibatasi 600 permintaan per 10 menit, dengan batas lebih ketat untuk penghapusan dan laporan masalah. Jumlah proyek dan pelajaran per akun juga dibatasi.
- **Kontak privasi** sekarang tercantum di kebijakan: depupdev@gmail.com.

Menerbitkan versi baru: naikkan versi, jalankan `npm run dist`, lalu unggah `CikHarmes-Agent-Setup-x.y.z.exe`, file `.blockmap` miliknya, dan `latest.yml` dari folder `release` ke satu rilis GitHub bertag `vx.y.z`. Aplikasi melihatnya setelah rilis itu diterbitkan (bukan draf). Laporan masalah yang paling sering muncul dilihat dengan `node --env-file=.env.local scripts/list-errors.mjs` di folder backend setelah `npm run build`.

## 0.7.0

- **Ingatan proyek lebih kaya.** Model mengenal bahasa, teknologi, struktur umum, riwayat pemeriksaan dan catatan yang disetujui sebelum mulai bekerja. Data ini memakai daftar istilah tetap, jadi nama paket pribadi, isi file dan chat tidak ikut tersimpan.
- **Izin dan privasi.** **Bantu latih model Cik Hermes** mati sejak awal dan bisa dicabut. [Kebijakan privasi](docs/kebijakan-privasi.md) dapat dibaca di aplikasi, dan **Hapus data cloud** membersihkan arsip akun.
- **Tool buatan model tersimpan otomatis.** Tool dari Codex atau Hermes diuji di proyek sementara lalu siap dipakai. Hanya pemeriksaan baca bawaan yang aktif sendiri. Jenis lain menunggu persetujuan.
- **Latihan agent** berisi 31 skenario dan berjalan sendiri saat komputer tidak dipakai, paling sering sekali sehari.
- **Pengaturan model** menjelaskan apa yang masih kurang, memuat daftar model Groq, OpenAI, OpenRouter dan Ollama, serta bisa menghapus API key. Jalur Groq dan model lokal diperbaiki.
- **Installer bertanda tangan** dibuat lewat `npm run dist:signed` setelah thumbprint sertifikat diisi di `CIK_CERT_SHA1`.
- Ekspor lama ke Turso pribadi dihapus karena tidak terenkripsi.

## 0.6.5

Menu proyek tidak lagi terpotong di sidebar. Daftar chat lebih lega, dan sidebar menyesuaikan jendela yang pendek.

## 0.6.4

Pengaturan, Skills dan Server MCP memakai satu gaya yang sama di tema gelap dan terang, dengan teks yang lebih besar dan kartu akun yang lebih ringkas.

## 0.6.3

Kalimat sehari-hari seperti **pencet tombol Detail di Chrome dong**, **screenshot layar**, **aplikasi apa saja yang terbuka**, **file js ada berapa** dan **mcp apa aja yang aktif** langsung memakai tool lokal. Kalimat dengan larangan atau pertanyaan cara tidak menjalankan kontrol. Daftar MCP memeriksa semua server sekaligus, membaca seluruh halaman tool, membatasi waktu tunggu dan menjelaskan server yang gagal.

## 0.6.2

Memori proyek tersinkron otomatis untuk akun aktif. Pilihan yang pernah dimatikan tetap mati.

## 0.6.1

Tampilan sederhana aktif saat pertama kali dibuka. Pilih **Pengaturan → Mode lanjutan** , atau **Mode lanjutan** di menu akun kiri bawah, untuk melihat Editor kode, Terminal, Training, Skills, Server MCP, antrean, progres, pilihan skill dan thinking, serta statistik. Kartu izin, mode kerja, batas token, sandbox, dan pilihan privasi ada di kedua tampilan. Gunakan **Tampilan sederhana** untuk kembali. Pilihan ini tersimpan di perangkat.

Di **Pengaturan → Akun & model → Data proyek**, pengguna dengan akses aktif dan sinkronisasi menyala dapat menyimpan skor dan statistik alat di akun. **Ingat proyek di perangkat lain** menambahkan jenis proyek serta urutan pemeriksaan ke memori akun. Chat mentah, kode, catatan pribadi dan aturan program lengkap tetap di perangkat. [Dokumentasi backend](backend/README.md) menjelaskan isi arsip, pemisahan akun dan migrasi.

Untuk menguji salinan GitHub, jalankan `npm ci`, `npm ci --prefix backend`, `npm test --prefix backend` dan `node --test scripts/test-memory-bridge.mjs`. Untuk membangun aplikasi gunakan Node.js 24 dan Windows x64. Salin .env.example ke .env.local dan isi konfigurasi publik Supabase proyek yang cocok dengan konfigurasi OAuth dan CSP aplikasi.

## 0.6.0

Tekan **Ctrl+K** untuk membuka **Antrean**, **Tool proyek** atau **Catatan**. Pilih folder dan mode Agent untuk memeriksa proyek. Tugas lokal pada tabel berikut dapat dijalankan tanpa menunggu jawaban model.

| Coba di chat | Yang terjadi |
| --- | --- |
| **Total file JavaScript ada berapa?** | Menghitung file berakhiran .js di akar. Jika ada aturan identik yang aktif, Cik Hermes menggunakan aturan itu dan menampilkan versinya. |
| **Buat tool total js lengkap untuk hitung file .js termasuk subfolder** | Cik Hermes menguji aturan di folder contoh dan meminta persetujuan. Gunakan **count JavaScript files recursively** di chat baru untuk mengecek ulang data terbaru. |
| **Simpan keputusan: basis data SQLite** | Periksa dan setujui catatan. Ketik **cari catatan database** di chat baru pada proyek yang sama. |
| **Inventaris subfolder** atau **Kesiapan pengujian** | Pemeriksa lokal mengelompokkan jenis file, mencari nama tes dan, untuk kesiapan pengujian, memeriksa konfigurasi serta nama skrip npm. Tes proyek tidak dijalankan. |
| **Jadwalkan inventaris subfolder dalam 15 menit** | Lihat status dengan **antrean** dan laporan dengan **hasil inventaris**. Pilihan waktu di Antrean adalah sekarang, 5, 15 atau 60 menit. |
| **Sorot teks Simpan di layar 2** | Memilih monitor dari kiri ke kanan, lalu atas ke bawah jika sejajar. Tanpa nomor, monitor mengikuti posisi kursor. Berlaku juga untuk **Sorot ikon ini di layar 2** dengan potongan PNG. |
| **Latihan agent** | Menjalankan 41 latihan pada data contoh. Buka **Pengaturan → Training** untuk melihat hingga 12 sesi dan penggunaan tool proyek. |

**Cakupan pemeriksaan.** Akar dibatasi 350 item. Pemindaian rekursif dibatasi 12 tingkat, 800 folder termasuk akar dan 12.000 entri. Tautan, nama sensitif, file tersembunyi dan beberapa folder keluaran atau pustaka dilewati. Batas tercapai atau bagian yang tidak dapat diakses ditandai pada hasil. Daftar menampilkan maksimal 50 nama dan 3.000 karakter. Hitungan hanya berlaku pada cakupan pemindaian. Aturan tersimpan berupa filter dan operasi baca. Lima versi terakhir tersedia di Tool proyek. Pulihkan versi sebelumnya dengan konfirmasi dua kali. Penggunaan dihitung sepanjang umur tool, keberhasilan dan waktu rata-rata dihitung per versi.

**Jadwal dan jeda.** Tugas sekali jalan menunggu aplikasi terbuka, proyek dan akun sesuai, mode Agent aktif serta sesi privat selesai. Boleh meminimalkan jendela. Pekerjaan yang lewat jadwal dapat dimulai saat kondisi terpenuhi lagi. Antrean menyimpan hingga sepuluh tugas dan mengulangi satu kali kegagalan I/O sementara setelah sedikitnya lima detik. **Mulai sekarang** memajukan jadwal tugas yang dijeda. Tombol **Jeda** pada indikator remote menunggu batas langkah rencana. Gunakan **Hentikan** untuk membatalkan.

**Privasi.** Pencarian catatan memakai sinonim dan potongan kata lokal. Paling banyak 80 catatan per akun dan proyek disimpan dalam penyimpanan terenkripsi di perangkat. Tidak ada sinkronisasi isi catatan atau pelatihan bobot model. **Lupakan memori** juga menghapus catatan proyek. Riwayat chat yang sudah ada tetap tersimpan sampai dihapus terpisah. Draf teks chat yang sudah berisi pesan dipertahankan dalam memori saat berpindah chat di proyek yang sama. Setelah berpindah chat atau memulai ulang aplikasi, lampirkan kembali dokumen untuk mencoba ulang. Cik Hermes meminta konfirmasi untuk mengirim cuplikan dokumen setiap kali dicoba.

## 0.5.0

Tekan **Ctrl+K** untuk mencari chat dan perintah, mengganti tema, membuka antrean, atau memeriksa tool proyek. Tombol panel kiri di bilah atas menyembunyikan sidebar. Tekan **Esc** untuk menghentikan pembacaan dan dikte ketika jendela chat aktif. Saat dikte aktif, ucapkan **hentikan dikte** untuk berhenti tanpa mengirim draf. Dikte memerlukan layanan pengenalan suara yang tersedia.

| Coba di chat | Hasil |
| --- | --- |
| **Evaluasi proyek ini** | Tiga pemeriksaan lokal untuk struktur, dependensi dan pengujian. Pemeriksa tidak menjalankan skrip. Proyek tanpa package.json melewati bagian npm. |
| **Evaluasi proyek di latar belakang** | Mode Agent menyimpan tugas lokal. Buka **Antrean** untuk jeda, lanjut, batalkan atau baca hasil. Ketik **hasil evaluasi** untuk hasil terbaru. |
| **Buat tool total js untuk hitung file .js** | Aturan baca diuji di proyek sementara. Periksa sumber, filter, operasi dan hasil contoh sebelum menyimpan. |
| **Pakai tool total js** atau **Ada berapa berkas .js?** | Menghitung ulang dengan data terbaru. Bentuk singkat dengan ekstensi hanya cocok jika operasinya identik. |
| **Perbarui tool total js untuk hitung file .ts** | Setelah ditinjau, aturan mendapat versi baru. Di **Ctrl+K → Tool proyek**, pilih **Pulihkan** untuk kembali ke versi sebelumnya atau ikon sampah untuk melupakan aturan. Konfirmasi dengan klik kedua. |
| **Show files and test scripts** | Sinonim Indonesia dan Inggris dipetakan ke urutan baca yang sama. Alur aktif dengan urutan persis dapat dipakai ulang. |
| **Latihan agent** | Delapan skenario lokal, termasuk pemulihan tugas, pencocokan ikon dan validasi program. Skenario yang sebelumnya gagal mendapat giliran pertama. |
| **Sorot ikon ini di Browser kerja** | Tempel potongan PNG berukuran 10–192 piksel per sisi. Gunakan **di layar** untuk monitor tempat kursor berada. Hasil harus tunggal dan posisi diverifikasi dua kali. Pencocokan lokal tidak mengklik tombol. |

**Kontrol remote.** Gunakan **Ambil alih** untuk menghentikan tugas yang mengendalikan komputer. Saat Windows mengizinkan pendaftaran pintasan, **Ctrl+Shift+F12** menghentikan tugas remote meski aplikasi lain sedang aktif. Arahkan mouse ke tombol untuk mengecek ketersediaan. Langkah yang sudah terjadi tidak dibatalkan secara retroaktif.

**Antrean dan memori.** Antrean berjalan ketika Cik Hermes aktif, termasuk saat diminimalkan atau berada di tray. Pemeriksaan menunggu proyek, akun dan mode Agent yang sama. Setelah aplikasi ditutup, pemeriksaan dapat dilanjutkan dari tahap tersimpan atau diulang jika daftar file dan manifest berubah. Hingga 10 pekerjaan disimpan per proyek. Antrean ini khusus pemeriksaan baca, tanpa klik, pengiriman pesan, shell, atau layanan ketika laptop mati. Riwayat untuk model dibatasi tiga pasangan dialog dengan anggaran 7.600 karakter dari 12 pesan terakhir. Pemilihan memakai kata kunci, sinonim dan kebaruan. Urutan alur yang sesuai diprioritaskan menurut kemiripan, keberhasilan dan waktu lokal. Latihan tidak mengganti bobot model.

**Tool khusus.** Perintah sederhana dikompilasi lokal. Deskripsi lain dapat dikirim ke model untuk menyusun aturan JSON terbatas. Sumber data hanya nama file atau folder di akar proyek (350 entri pertama yang lolos filter) serta nama skrip atau pengujian npm (40 nama pertama). Operasi meliputi penyaringan teks, daftar terurut, hitungan dan pengelompokan ekstensi. Jawaban model harus mengikuti format yang diperbolehkan. Tidak ada eksekusi kode buatan model di interpreter ini. Aturan dan antrean tersimpan di penyimpanan terenkripsi OS per proyek dan akun, tanpa sinkronisasi cloud untuk kedua jenis data baru. SQLite menyimpan indeks ID, versi, dan jumlah pemakaian tanpa nama atau isi aturan. Maksimal 40 tool per proyek dengan 5 versi terakhir. Training perlu aktif untuk pembuatan dan pemakaian tool khusus.

**Dokumen.** Klik penjepit kertas, tempel atau jatuhkan satu dokumen hingga 8 MB. PDF berbasis teks (20 halaman pertama), DOCX, XLSX, PPTX, TXT, Markdown, CSV, TSV dan JSON didukung sebagai teks sampai 18.000 karakter. Tinjau cuplikan sebelum dikirim ke penyedia model. Dokumen kompleks dan hasil pindai dapat memerlukan konversi. Tampilan asli, grafik dan rumus tidak direkonstruksi. Isi mentah lampiran tidak dijadikan pesan. Jawaban yang mengutip dokumen tetap tersimpan dalam chat. Gunakan ikon unduh di jawaban untuk membuat PDF, DOCX, XLSX atau PPTX dari teks.

## 0.4.0

| Contoh permintaan | Yang dilakukan Cik Hermes |
| --- | --- |
| **Sorot teks "Daftar Katalog" di layar** | OCR Windows mencari frasa pada gambar layar, memeriksa posisi kedua kali, lalu menyorot hasil tunggal. Untuk membatasi area ganti “di layar” dengan “di Browser kerja”. Perlu paket bahasa OCR Windows. |
| **Pelajari proyek ini** | Menyusun rencana berdasarkan folder. Proyek Node.js mendapat pemeriksaan paket dan skrip. Repositori Git mendapat pemeriksaan status. |
| **Susun rencana untuk meninjau perubahan kode proyek** | Model mengusulkan 2–5 pemeriksaan baca. Aplikasi menolak perintah bebas. Setujui daftar sebelum dijalankan atau lihat saja dalam mode Rencana. |
| **Buatkan website toko sepatu sampai bisa dipreview** | Membuat demo toko dari templat, menjalankan pratinjau lokal dan memeriksa keranjang serta tata letak. |
| **Lanjutkan rencana** | Memulihkan posisi rencana terakhir untuk akun dan folder aktif setelah aplikasi terputus. Tugas yang sudah selesai dilewati. Skrip memerlukan peninjauan. Pratinjau toko dibuat ulang hanya jika file masih cocok dengan templat asli. |
| **Ringkas github.com dan gitlab.com di Chrome** | Memeriksa hingga empat tab HTTPS yang sudah terbuka, satu per satu. Tambahkan jalur spesifik bila ada beberapa halaman di situs sama. **Cari "rilis" di sana** menindaklanjuti satu halaman yang disebut jelas di chat. |

**Pengaturan → Training** menampilkan performa, pilihan model, langkah tersisa, pemakaian ulang dan perkiraan penghematan. Angka token dihitung dari panjang permintaan serta jawaban model saat menyusun alur. Alur tanpa data biaya perencanaan tidak menambah estimasi. Memilih model secara manual tetap tersedia. Mode otomatis memakai katalog Codex yang terdeteksi, anggaran konteks, kemampuan model, dan sinyal kuota 10 menit terakhir jika tersedia. Model tambahan mengikuti pengaturan Hermes.

Bila pembacaan manifest gagal sementara, alur baca tersimpan dapat menguji strategi pemulihan v2 di proyek sementara. Strategi baru harus mengungguli versi lama pada gangguan simulasi tanpa mengubah daftar operasi maupun hasil. Aplikasi memakai versi tersebut pada pemanggilan berikutnya. Kegagalan berikutnya mengembalikan v1. Kamu juga dapat memilih **Kembali ke v1** di baris tool.

Untuk memindahkan rutinitas, masuk dengan akun sama pada kedua perangkat, hubungkan ID proyek pada folder tujuan yang masih kosong di Training, aktifkan **Sinkronisasi akun** dan **Memori antarperangkat**, lalu pilih **Sinkronkan**. Tinjau tool baru di perangkat tujuan sebelum mengaktifkannya. Sinkronisasi memori menyertakan penanda proyek dan maksimal 30 urutan ID operasi. Perubahan terbaru menang. Situs tugas, gambar, data login, perintah terminal dan posisi rencana tetap lokal. Server memakai API lessons yang sudah tersedia, termasuk cadangan Turso jika Supabase mencapai kapasitas.

Setiap proyek menyimpan satu posisi rencana lokal. Memulai rencana lain yang mendukung pemulihan mengganti posisi sebelumnya. Klik, ketikan, akses halaman pribadi dan percakapan model bebas tidak dapat diputar ulang dengan perintah ini. Saat perangkat mati, pekerjaan berhenti hingga aplikasi dijalankan lagi.

## 0.3.0

| Ketik di chat | Hasil |
| --- | --- |
| **Sorot tombol Periksa di Chrome** | Membawa jendela tujuan ke depan dan menandai kontrol yang unik. Tidak mengeklik atau mengetik. Untuk satu tab tertentu, tambahkan **situs** dan domainnya. |
| **Tunjukkan kolom Catatan di Notepad** | Mencari label aksesibilitas yang cocok. Gunakan **lihat kontrol di Notepad** untuk mengetahui nama kolom di versi Windows Anda. |
| **Ringkas proyek Node.js ini** | Menampilkan file, dependensi dan skrip. Kombinasi yang memenuhi syarat diuji dengan data contoh sebelum aktif di Training. |
| **Ulangi pemeriksaan terakhir** | Menjalankan kembali alur baca aktif yang terakhir berhasil pada akun dan folder yang sama. |
| **Cek rutin** | Memilih alur yang paling sering berhasil dari 30 pemakaian terakhir, setidaknya dua kali. Jika seri, pemakaian terbaru diutamakan. |
| **Lihat memori proyek** | Menampilkan penanda proyek yang dikenali, rutinitas dan riwayat pemulihan. |
| **Ingat situs tugas classroom.google.com** | Menyimpan domain pilihan di perangkat. Gunakan **cek tugas kuliah** saat tab Chrome sudah terbuka atau **lupakan situs tugas** untuk melepasnya. |
| **Latihan agent** | Menguji tool pada proyek sementara, penolakan langkah tambahan, pemanggilan ulang dan pemulihan baca. Kegagalan terakhir didahulukan. |
| **Latihan remote** | Menguji ketik dan klik di jendela contoh Windows serta Chrome dengan profil sementara. |

Di **Pengaturan → Training**, matikan **Memori proyek** untuk menjeda pencatatan dan penggunaan memori. **Lupakan memori** menghapus penanda proyek, domain, rutinitas dan riwayat pemulihan untuk akun serta folder ini. Alur aktif, riwayat chat, statistik tool dan hasil latihan tetap terpisah. Pengguna dapat menonaktifkan alur dari tab **Aktif**.

Pembuat tool hanya menerima rangkaian ID bawaan. Cik Hermes menguji kombinasi baca baru dalam folder sementara yang berisi data contoh dan memeriksa kesesuaian hasilnya. Usulan model yang belum dijalankan tetap memerlukan tinjauan walaupun lulus simulasi. Kode baru dari model tidak dijalankan oleh pembuat tool.

Mode pintar mencoba lagi hanya pada gangguan baca sementara, misalnya ketika editor sedang menulis package.json. Riwayat pemulihan yang berhasil dapat memberi satu kesempatan tambahan. Untuk tab yang belum ditemukan, agent memeriksa ulang domain yang disebutkan. Penolakan akses, perubahan sesi atau target, klik, ketikan dan perintah shell tidak diulang oleh mekanisme ini. Latihan memperbarui hasil lokal dan prioritas pengujian tanpa memperbarui bobot model.

Untuk pengujian pengembang, jalankan **npm run build**, **npm run test:all**, **npm run test:planner**, **npm run test:web** dan **npm run test:native-ui**. **npm run test:learning:live** memakai akun CLI untuk memeriksa pemilihan alur dan pembacaan penanda acak pada proyek uji terpisah.

## Alur baca otomatis di versi 0.2.6

* Coba **Setiap pagi saya cek dependensi proyek dan daftar skrip pengujian.** Pada kombinasi baru dalam mode Agent dan mode pintar, model dapat menyusun daftar ID. Cik Hermes memeriksa kecocokan semua langkah dan urutannya. Bila model tidak tersedia atau memberikan langkah berbeda, pemeriksaan yang dikenali tetap berjalan secara lokal.
* Buka chat baru di proyek yang sama dan ketik **Bisa tampilkan nama dependensi dan skrip tes proyek ini?** Label **Tool tersimpan** menandakan alur aktif dipakai tanpa permintaan ke model. Hasil dibaca ulang setiap kali. Untuk melihat cara kerja saja, tambahkan **Cukup jelaskan alurnya, belum perlu membaca berkas**.
* **Pengaturan → Training → Simpan alur baca otomatis** aktif secara bawaan. Setelah berhasil, kombinasi 2–5 pemeriksaan nama berkas, skrip, skrip pengujian, dependensi, struktur proyek atau versi CLI dapat langsung aktif. Riwayat perintah model hanya memenuhi syarat jika semua operasi dikenali sebagai pemeriksaan yang selesai dengan kode nol. Usulan dari MCP, hasil sinkronisasi baru, serta alur campuran tetap memerlukan peninjauan. Keputusan menolak atau menunda tetap berlaku. Pembelajaran ini tidak mengubah bobot model.
* Jalankan `npm run test:activity` untuk uji terisolasi memakai penyedia simulasi. `npm run test:learning:live` memakai akun CLI dan kuota model dengan proyek sementara. Uji ini memeriksa SQLite, jumlah permintaan model di chat baru, perubahan file, permintaan penjelasan dan pembacaan penanda acak lewat terminal.

## Aktivitas dan pustaka tool di versi 0.2.5

* Buka ringkasan di atas jawaban untuk melihat hingga 40 aktivitas terakhir. Klik perintah untuk melihat keluaran, waktu, status, dan kode keluar yang tersedia. Klik nama file untuk melihat perubahan baris. Tombol salin menyalin cuplikan yang tampil. Terminal pribadi tidak direkam.
* Cuplikan terminal dan potongan kode tersedia selama percakapan masih terbuka. Setelah dimuat ulang, riwayat aktivitas hanya menampilkan ringkasan. Terminal dibatasi 10.000 karakter dan perubahan file dibatasi 160 baris. Bagian ini tidak disertakan dalam konteks model.
* Jika runtime hanya melaporkan nama file, mode Agent dapat membandingkan file yang dilaporkan dengan salinan sementara sebelum tugas penyuntingan. Cakupannya dibatasi hingga 300 file kode kecil di proyek yang dikenali, sekitar 2 MB total. Folder tersembunyi, file dengan nama sensitif, dan tautan dilewati. Tanpa sumber pembanding, yang muncul hanya aktivitas yang dilaporkan.
* Di **Pengaturan → Training → Pustaka tool lokal** tersedia 12 tool dan 6 pintasan bawaan. Coba ketik **orientasi proyek**, **cek kesiapan pengujian**, **ringkas paket proyek**, **tinjau perubahan proyek**, **cek tampilan web**, atau **cek lingkungan lokal**. Pemeriksaan memakai data terbaru. Gunakan proyek Node.js untuk dua pintasan yang membaca package.json.
* SQLite lokal di `training/tools.sqlite` memuat katalog, indeks alur dan hitungan keberhasilan serta durasi per akun dan proyek. Statistik langkah lokal tidak memasukkan panggilan model dan MCP. Gunakan **Hasil per tool → Reset statistik tool** bila diperlukan. Riwayat terminal dan isi file tidak disimpan dalam SQLite. Sinkronisasi pintasan tetap mengikuti pilihan cloud di Training.
* Setelah tugas model berhasil, kombinasi dua hingga lima langkah baca yang dikenali bisa menjadi usulan. Contohnya daftar file dan daftar skrip. Gunakan **Buka → Perlu ditinjau → Aktifkan**, kemudian ketik nama pintasannya di chat. Alur hanya memanggil ID tool bawaan. Perintah shell mentah dari model tidak dijalankan ulang. Menonaktifkan **Belajar dari tugas** menghentikan pembelajaran dan pemakaian pustaka. Bobot model tetap sama.
* Untuk menguji di profil terpisah jalankan `npm run build`, lalu `npm run test:activity -- --preview`. Uji memakai respons CLI simulasi, mengubah file contoh, memeriksa pratinjau dan menjalankan ulang alur lewat antarmuka tanpa memakai kuota akun.

## Menu dan pembacaan web di versi 0.2.4

Menu model dan Thinking mengikuti tombolnya dengan jarak 5 piksel. Saat ruang sempit, daftar bisa digulir dan pilihan aktif tetap terlihat.

| Contoh pesan | Hasil |
| --- | --- |
| Ringkas tab aktif di Chrome | Ambil petikan utama dari teks yang terlihat pada tab aktif di jendela Chrome terdepan. |
| Cek tugas di kelas.contoh.id | Cari penanda tugas dan tenggat di tab yang cocok. Ganti domain dengan situs kelas atau kantor. |
| Cari “jadwal” di tab aktif Chrome | Tampilkan baris yang memuat kata tersebut. |
| Buka github.com di Chrome lalu ringkas | Cari tab yang sesuai, buka jika belum ada, lalu baca petikan halaman. |
| Cek tugas di tab aktif Browser kerja | Baca teks yang tampak di panel proyek. |
| Cek tugas LMS UNIKOM pakai Chrome yang sudah terbuka | Gunakan pembaca Linimasa khusus UNIKOM. |

Untuk situs lain gunakan alamat HTTPS. Jika judul tab latar tidak menyebut situs, aktifkan tab itu dan gunakan perintah untuk tab aktif. Cik Hermes berhenti bila ada beberapa kandidat yang sama kuat atau alamat berubah. Permintaan baca saja tidak membuka halaman baru. Setelah pemeriksaan dengan nama domain, pesan berikutnya **cek tugas** bisa memakai situs yang sama dalam chat itu.

Ringkasan dan pencarian menggunakan teks yang tersedia melalui aksesibilitas Chrome atau tampilan Browser kerja. Petikan disimpan di riwayat chat lokal dan diganti dengan keterangan singkat sebelum riwayat diteruskan ke model. Hasil terbatas pada bagian yang terlihat. Teks di gambar, dokumen bersarang, elemen formulir, serta halaman autentikasi tidak didukung. Gunakan **Sesi privat** untuk login.

Jalankan `npm run build` dan `npm run test:web -- --preview` untuk menguji menu serta dua situs HTTPS simulasi dalam profil Chrome sementara.

## Fokus Chrome dan label remote di versi 0.2.3

* **Pilih tab contoh.id di Chrome** mencari tab situs yang sudah terbuka. **Lihat kontrol di Chrome situs contoh.id** juga memilih tab sebelum memeriksa kontrol. Judul tab menjadi petunjuk awal. Alamat HTTPS harus sesuai, termasuk port jika disebutkan.

* **Cek tugas LMS UNIKOM pakai Chrome yang sudah terbuka** mencari dashboard di Chrome, termasuk tab latar berjudul *Dashboard* atau *Dasbor*. Cik Hermes memeriksa alamat dan sesi sebelum membaca linimasa. Jika ada beberapa pilihan yang meragukan, aktifkan satu dashboard dan coba lagi. Permintaan ini tidak membuat tab baru.
* **Cek tugas LMS UNIKOM di Browser kerja** tetap menggunakan tab di dalam Cik Hermes. Panel remote menampilkan nama aplikasi tujuan untuk tindakan lokal. Saat klik atau pengisian kolom Chrome disetujui, Cik Hermes menampilkan jendela tujuan lalu memeriksa ulang kontrolnya.
* Pengujian khusus akun yang sudah masuk dan tab yang sudah terbuka dapat dijalankan dengan `node scripts/smoke-workbench.cjs --live-chrome-only`. Pengujian ini tidak masuk dalam rangkaian tes otomatis biasa.

## Penanda remote di versi 0.2.2

* Saat Cik Hermes mengoperasikan Windows, Chrome atau Browser kerja, gradasi biru membingkai monitor aktif. Cahaya mengikuti kursor Windows. Saat target dikenali, panah muncul sebentar di posisi kontrol. Penanda tidak menggerakkan mouse dan tidak menyimpan koordinat di chat.
* Panel **Cik Hermes sedang remote** menampilkan tindakan dan durasi. Geser dari judulnya bila menghalangi layar. Klik **Hentikan** untuk membatalkan tugas. Saat panel memiliki fokus, tombol **Esc** juga menghentikannya. Perintah terminal biasa hanya menampilkan panel status.
* Uji mandiri dengan mengetik **Latihan remote** atau buka **Pengaturan → Training**. Pengujian indikator untuk pengembang tersedia melalui `npm run test:indicator`. Gunakan `-- --preview` untuk contoh latar terang dan gelap atau `-- --reduced` untuk memeriksa mode gerak terbatas.

## Pemulihan rencana di versi 0.2.1

* Mendekati 240 pesan atau batas ukuran, chat berlanjut di bagian baru. Klik **Buka bagian chat sebelumnya** untuk melihat bagian lama. Setiap bagian dihitung dalam batas 100 percakapan lokal.
* Saat langkah berikutnya gagal atau tugas dihentikan, buka **Hasil langkah yang selesai** di chat. Hasil yang sudah diterima tetap tersedia setelah berpindah chat atau membuka ulang aplikasi.
* **Siapkan sisa langkah** menyusun draf untuk pemeriksaan proyek, Git, CLI dan skrip npm yang belum selesai. Periksa dahulu apakah ada perubahan dari skrip yang terhenti. Kirim draf dan tinjau permintaan eksekusi seperti biasa. Rencana dengan tindakan Windows, Chrome atau pembuatan berkas tidak menawarkan pengulangan ini.
* Saat perintah mengetik memiliki tanda kutip yang tidak berpasangan, perbaiki teks dan kirim lagi. Setelah memilih tab Chrome, periksa tab dan kontrolnya sebelum mengirim instruksi klik atau ketik.
* Riwayat progres dipisahkan berdasarkan ID tugas. Setelah pemeriksaan awal skrip berhasil, mengirim ulang **seluruh** rencana menjalankan langkah dari awal dalam urutan asli. Riwayat Training tetap hanya berisi jenis langkah dan hasilnya.

## Rencana kerja di versi 0.2.0

* Pilih contoh di chat baru untuk mengisi draf atau tulis dua hingga enam perintah lengkap yang dipisahkan dengan **lalu** atau **kemudian**. Contoh **cek cli lalu uji proyek lalu build proyek**. Teks dalam tanda kutip diperlakukan sebagai satu isi.
* **Cek kesiapan proyek**, **tinjau perubahan proyek**, **uji proyek sebelum rilis**, dan **audit tampilan halaman ini** menyusun urutan langkah dari alat lokal. Mode Rencana hanya menampilkan urutannya. Dalam mode Agent, setiap skrip, klik, pilihan tab Chrome, gulir desktop, dan pengisian kolom tetap ditinjau satu per satu.
* **Jeda** menunggu di antara langkah atau sesudah persetujuan. Tugas yang sudah dikirim ke aplikasi lain dapat tetap selesai. **Lanjut** meneruskan rencana yang sedang dijeda. **Hentikan** menghentikan urutan. Riwayat menampilkan status setiap langkah tanpa menjalankan ulang perintah ketika aplikasi dibuka kembali.
* Untuk jendela yang sudah terbuka, coba **pilih tab 2 di Chrome**, **gulir ke bawah di Chrome lalu lihat kontrol di Chrome**, atau **gulir ke atas di aplikasi Notepad**. Tab dihitung dari kiri di antara tab yang terlihat. Periksa judul sebelum menyetujui. Gulir perlu dukungan aksesibilitas dan satu area yang jelas. Bila target berubah di tengah rencana, lakukan pemeriksaan baru.
* **Buatkan website toko sepatu modern sampai bisa dijalankan** menyiapkan demo HTML mandiri di folder baru dalam proyek aktif setelah persetujuan. Browser kerja menampilkan hasil melalui server lokal khusus selama 30 menit. Cik Hermes menguji tambah dan hapus pada keranjang contoh lalu memeriksa desain. Situs ini tidak menyediakan layanan pembayaran atau server pesanan. Buka index.html untuk memakai kembali contoh. Folder yang sudah ada tidak ditimpa.
* Saat belajar aktif, **Pengaturan → Training → Rencana kerja** menampilkan ringkasan 30 rencana lokal terakhir per akun dan proyek. Yang disimpan hanya jenis langkah dan letak kegagalan. Saat mode pintar aktif, kegagalan skrip memicu pemeriksaan ketersediaan skrip lebih awal pada urutan berikutnya. Dua keberhasilan alur baca yang memenuhi syarat menghasilkan usulan pintasan untuk ditinjau. **Reset statistik** juga menghapus riwayat rencana.

Uji versi ini dengan `npm run build`, `npm run test:all`, `npm run test:planner`, dan `npm run test:native-ui`. Pengujian UI menggunakan data contoh di folder sementara.

## Kontrol langsung Windows dan Chrome di versi 0.1.20

1. Buka jendela aplikasi tujuan. Di Chrome, aktifkan tab yang akan dipakai. Jendela boleh berada di belakang Cik Hermes, tetapi jangan diminimalkan.
2. Kirim **lihat kontrol di Chrome** atau **lihat kontrol di aplikasi Notepad**. Jika ada beberapa jendela, gunakan nomor yang ditampilkan, misalnya **lihat kontrol di Chrome #12345**. Anda juga dapat membatasi situs dengan **lihat kontrol di Chrome situs contoh.id**.
3. Klik nama kontrol untuk menyiapkan draf. Ganti isi tanda kutip untuk mengetik. Perintah dapat ditulis langsung, misalnya **ketik "Halo" di kolom Catatan di Chrome**, **klik tombol Detail di Chrome**, atau **ketik "Halo" di Notepad** jika hanya ada satu editor kosong.
4. Pilih mode **Agent** dan periksa pratinjau tujuan sebelum menyetujui satu tindakan. Dalam mode **Rencana** Anda tetap dapat melihat daftar kontrol. Jika izin kedaluwarsa, atau jendela, tab, kolom, dan tombol yang diperiksa berubah, lihat kembali daftar kontrol.

Kontrol langsung menggunakan Windows UI Automation. Tombol dan tautan perlu mendukung InvokePattern. Kolom harus kosong dan dapat diisi lewat aksesibilitas. Aplikasi dengan kontrol khusus, jendela administrator, halaman dengan beberapa dokumen, dan antarmuka berbasis kanvas mungkin tidak terbaca. Di Chrome, gunakan HTTPS atau halaman HTTP lokal. Gunakan Sesi privat untuk login. Jangan ketik rahasia di chat. Perintah ketik langsung yang dikenali diproses lokal dan isinya disamarkan di riwayat. Aplikasi tujuan tetap dapat menyimpan teks atau bereaksi saat kolom berubah. Cik Hermes tidak menekan Enter, menyalin clipboard, atau mengulangi klik. Periksa hasil di aplikasi tujuan.

**Pengaturan → Training → Latihan remote** atau perintah **latihan remote** menjalankan empat tes memakai aplikasi contoh Windows dan Chrome dengan profil sementara. Teks dan tombol uji ditentukan sebelumnya. Hanya jendela latihan yang dapat dijalankan tanpa konfirmasi per langkah. Hasilnya masuk ke **Hasil tugas proyek** jika pembelajaran aktif. Aplikasi dengan kegagalan terakhir didahulukan pada latihan berikutnya. Tindakan yang dilewati tidak dinilai. Latihan ini tidak mengubah bobot model.

Build Windows x64 memerlukan kompiler .NET Framework 4.x. Jalankan `npm run test:native` untuk menguji kedua jendela, kemudian `npm run build` dan `npm run test:native-ui` untuk menguji lewat chat dan Pengaturan. Chrome desktop dan sesi Windows interaktif diperlukan untuk kedua tes. `npm run test:all` mencakup pengujian unit kontrol langsung.

## Kontrol dan pembelajaran di versi 0.1.19

* **Lihat layar** mengambil satu pratinjau monitor tempat kursor berada. Gunakan saat tidak ada data sensitif yang terlihat. **Lihat tombol aplikasi Notepad** membaca label tombol Windows jika jendela unik dan menyediakan aksesibilitas. **Fokus aplikasi VS Code** mengaktifkan jendela yang cocok dan memeriksa fokusnya.
* Di **Browser kerja**, ketik **lihat tombol**, lalu **klik tombol Detail**. Cik Hermes menunggu kontrol dimuat, mencocokkan nama, dan meminta keputusan sebelum klik. Jika tab atau target berubah, ulangi permintaan. Klik tidak diulang otomatis. Perubahan tampilan hanya menandakan respons halaman. Verifikasi sendiri hasil transaksi dan gunakan Sesi privat untuk autentikasi.
* **Uji proyek**, **periksa proyek**, **build proyek**, **npm run lint** dan **npm test** meninjau skrip npm di folder aktif. Mode Rencana hanya menampilkan pilihan. Di mode Agent, tinjau skrip dan pilih **Jalankan sekali**. Ini menjalankan kode proyek langsung di Windows, termasuk skrip pre dan post, terpisah dari Docker dan tab terminal pribadi. Hanya jalankan proyek tepercaya. Skrip bisa mengubah file dan memakai jaringan. Jika lint gagal dengan kode 1 dan proyek menyediakan **lint:fix**, Anda bisa menyetujui satu perbaikan dan pemeriksaan ulang. Tombol **Hentikan** membatalkan proses. Waktu tunggu persetujuan 90 detik, batas eksekusi mengikuti pengaturan hingga 15 menit.
* **Mode pintar** mencoba ulang koneksi halaman yang gagal sebelum terhubung dan gangguan model tertentu paling banyak sekali. Pengalihan model ketika kuota habis atau model tidak tersedia hanya ditawarkan di pilihan Otomatis dalam mode Rencana sebelum ada keluaran, kontrol desktop atau pemakaian tool, tanpa server MCP yang dipilih. Tinjau permintaan sebelum mengirim konteks ke runtime alternatif.
* **Pengaturan → Training → Hasil tugas proyek** merangkum 40 hasil lokal terakhir per akun dan folder. Untuk permintaan umum, riwayat membantu memilih di antara skrip sejenis. Skrip spesifik yang tersedia tetap diutamakan. **Reset statistik** menghapus hasil ini tanpa memengaruhi tool atau latihan komputer. Nonaktifkan **Belajar dari tugas** untuk menghentikan pencatatan dan pemeringkatan. Pembelajaran ini tidak mengubah bobot model.
* Pratinjau dan keluaran panel agent bersifat sementara. Cik Hermes tidak memasukkannya ke riwayat chat, statistik lokal, atau sinkronisasi cloud. Ringkasan dan nama langkah tetap tersimpan dalam chat. Program eksternal serta runtime model dapat mengelola log mereka sendiri.

## Terminal dan kontrol desktop di versi 0.1.18

Pilih **Terminal** di sidebar atau tekan **Ctrl + backtick** (tombol di bawah Esc). Terminal dimulai di folder proyek aktif. Ketik **buka CMD** atau **buka PowerShell** di chat untuk membuka shell tersebut. Ketik perintah langsung di panel terminal. Perintah berjalan dengan hak akses pengguna Windows yang menjalankan Cik Hermes, termasuk saat sandbox Docker untuk agent dipilih.

* Tombol **+** membuka sesi baru. Panah di sebelahnya menampilkan pilihan PowerShell dan Command Prompt. Ada batas delapan tab untuk seluruh proyek.
* Sembunyikan panel untuk mempertahankan proses dan variabel selama aplikasi berjalan. Tutup tab untuk mengakhiri sesi. Ketik `exit` untuk keluar dari shell, atau tekan **Ctrl+C** tanpa seleksi untuk menginterupsi perintah. Jika ada teks terseleksi, **Ctrl+C** menyalinnya.
* Cik Hermes tidak meneruskan isi terminal interaktif ke chat atau Training. Shell dan program CLI yang Anda jalankan bisa menyimpan riwayat sendiri. Perintah multibaris memerlukan konfirmasi saat ditempel.
* Pertanyaan **cek aku sedang ngapain?** membaca aplikasi yang sedang aktif dan jendela lain yang terlihat pada saat itu. Untuk browser aktif, nama domain disertakan jika terbaca. Pemeriksaan ini tidak memakai gambar layar atau menyalin isi jendela.

## Latihan komputer di versi 0.1.17

Buka **Pengaturan → Training → Mulai latihan** atau kirim **latihan computer use**. Empat simulasi lokal menguji pengisian formulir, pemilihan tab, pembacaan linimasa, dan pemulihan halaman. Latihan memakai jendela khusus dengan data contoh. Tidak ada permintaan ke model atau login ke situs asli. Klik **Hentikan** atau tutup jendela latihan untuk membatalkan sesi tanpa mengubah hasil sebelumnya.

* Saat **Belajar dari tugas** aktif, hasil 20 sesi terakhir disimpan secara lokal per akun dan proyek. Skenario yang gagal mendapat prioritas. Ketik **ulangi latihan gagal** untuk menguji ulang bagian tersebut saja.
* Setelah dua keberhasilan dalam 30 hari, rangkaian yang sama dapat muncul di **Perlu ditinjau**. Coba **daftar file + info komputer** dua kali. Dua perintah bawaan yang dijalankan terpisah dalam 90 detik juga dapat membentuk pasangan. Pengamatan memakai ID langkah yang sudah dikenal tanpa isi berkas atau hasil terminal. Tinjau dan aktifkan usulan sebelum memakainya lewat MCP.
* Saat dua tool sama relevan, riwayat hingga 20 hasil lokal membantu menentukan urutan rekomendasi. Statistik ini memperhitungkan keberhasilan eksekusi, bukan penilaian atas isi jawaban model.
* Perintah **cek tugas LMS UNIKOM di browser kerja** dapat memilih ulang tab dashboard dengan alamat yang sesuai. Jika beberapa dashboard cocok dan tidak ada yang aktif, pilih tab berdasarkan nomor. Pemilihan tab juga mendukung port, misalnya **pilih tab localhost:3000**.

## Panel kerja dan model di versi 0.1.16

Ketik `/` di awal pesan untuk mencari tool aktif dan perintah lokal. Gunakan tombol panah untuk memilih, Enter untuk memasukkan perintah ke chat, lalu Enter lagi untuk menjalankannya. Esc menutup menu. Tool tersimpan bisa dikenali dari nama atau urutan langkah yang setara.

Saat tugas gagal, gunakan **Edit pesan** untuk meninjau ulang permintaan. **Coba lagi** tersedia bila belum ada langkah atau perubahan file yang tercatat dan tidak ada peringatan konfirmasi. Pengiriman ulang mengganti jawaban yang gagal tanpa menggandakan pesan pengguna. Gunakan **Ganti model** bila koneksi model bermasalah. Draf yang sedang Anda tulis tetap ada.

* Ketik **daftar tab**, **pilih tab 1**, **baca halaman ini**, atau **tab baru**. Saat panel ditutup, perintah lanjutan dapat membuka kembali tab proyek yang masih aktif.
* **Terakhir dibuka** menyimpan maksimal delapan alamat per proyek dengan enkripsi lokal. Alamat berparameter, fragmen, dan jalur autentikasi yang dikenali tidak disimpan. Setelah aplikasi dimulai ulang, pilih alamat di tab baru untuk memuatnya kembali. Tombol × pada riwayat menghapus pintasan tersebut.
* Ketik **cek desain localhost:3000** saat server lokal berjalan atau **buka https://example.org lalu cek desain** untuk memeriksa struktur dan tata letak dalam satu permintaan.

Di Windows, aplikasi mencari Codex CLI di PATH, paket OpenAI.Codex milik pengguna, lalu direktori npm. Dengan begitu, pintasan desktop bisa menggunakan login Codex meski CLI hanya tersedia di terminal pengembangan.

Tekan ikon panel di kanan atas atau pilih **Browser kerja**. Gunakan **+** untuk membuka tab baru. Tulis alamat HTTPS atau localhost, atau cari file teks di tingkat teratas proyek. Tab tetap tersedia saat panel ditutup selama aplikasi masih berjalan. Profil web tetap tersimpan per folder. Pratinjau ponsel membatasi lebar menjadi 390 piksel jika ruang cukup. **Audit desain** memeriksa lebar konten, judul, label, teks alternatif, dan warna dominan. Hasilnya pemeriksaan awal yang perlu ditinjau.

* Coba **buka localhost:3000**, **pilih tab 1**, **gulir ke bawah**, **muat ulang browser kerja**, **daftar aplikasi**, atau **fokus aplikasi VS Code**. Pemilihan aplikasi hanya berjalan bila ada satu target yang jelas.
* Pilih **Tool → Perintah cepat** untuk menjalankan tool baca-saja. Ketik **help** untuk menampilkan daftar perintah dan **clear** untuk membersihkan hasil.
* Gunakan **Tool** untuk merangkai satu sampai lima langkah. Atau ketik **buat tool ringkas proyek => daftar file + cek cli** di chat. Selanjutnya ketik **ringkas proyek** di proyek yang sama. Panggilan langsung tidak memerlukan permintaan ke model. Cik Hermes mengecek kembali status aktif dan menjalankan langkahnya dengan data terbaru.
* Di bawah pesan, **+** membuka pilihan skill. Pemilih model memuat pencarian, favorit, dan pilihan runtime. Pilih provider Hermes lalu ketik ID model bila perlu. **Bawaan** di sebelahnya mengatur tingkat penalaran. Provider lain memerlukan konfigurasi masing-masing. Kontrol desktop lanjutan memakai Hermes.

## Panduan lama (sampai 0.41.5)

Bagian ini dipindahkan apa adanya dari README. Sebagian sudah tidak sesuai dengan versi sekarang.

### Training dan penggunaan ulang

Buka **Pengaturan → Training**. Di sini Anda bisa meninjau tool, menyalakan atau menjeda pembelajaran, dan melihat antrean cloud. Pembelajaran menyimpan pintasan dan hasil penggunaan per proyek. Bobot model tetap sama.

* Coba **cari penjelasan tentang fotosintesis**. Riset cepat mencari petikan Wikipedia dan menautkan artikelnya. Coba **riset fotosintesis** untuk memakai cache proyek selama enam jam. Topik publik dikirim ke Wikipedia. Matikan **Mode pintar** di Akun & model untuk melewati deteksi riset otomatis.
* Model dapat menambahkan satu usulan terstruktur setelah jawaban. Cik Hermes juga mengusulkan pintasan untuk skill yang dipakai pada tugas yang selesai. Buka **Perlu ditinjau** lalu pilih **Aktifkan** atau **Tolak**. Untuk pintasan skill, tambahkan tanda titik dua dan tugas, misalnya **pakai software testing: periksa tes proyek ini**. Setelah dua kegagalan beruntun, pintasan kembali ke daftar tinjauan.
* Di **Latih lewat MCP**, salin konfigurasi hanya ke klien lokal tepercaya. Salinan memuat kunci akses khusus proyek. Pilih **Ganti kunci MCP** untuk mencabut akses baca dan eksekusi dari salinan sebelumnya. Klien perlu konfigurasi baru setelah penggantian.
* `find_tools` mencari rangkaian aktif dengan argumen opsional `query`. Kirim `id` hasilnya ke `run_tool` saat proyek tersebut terbuka dan tidak sibuk. Klien menerima hasil dari tindakan yang disetujui, termasuk nama file, ringkasan Git, atau statistik tampilan bila dipilih. Kunci dan hasil itu tidak ikut disinkronkan sebagai definisi tool.
* `propose_tool` menerima `workflow` dengan `steps`, `research` dengan `topic`, `skill` dengan ID skill terpasang, `timeline`, `catalog`, atau `read`. Usulan diimpor saat sinkronisasi atau ketika Training diperiksa. `training_status` melaporkan jumlah usulan yang belum diimpor. Model tidak bisa menyimpan skrip bebas sebagai langkah.
* Akun beta aktif dapat menyinkronkan metadata pintasan, topik, dan statistik. **Hubungkan perangkat lain** menggunakan ID dari proyek pertama dan akun yang sama. Pintasan yang masuk perlu ditinjau di perangkat baru. Latihan bebas dari perintah **Ajari**, chat, dan cache petikan tetap di perangkat. Saat offline, buka kembali proyek untuk mengirim antrean. Data yang sudah terkirim tetap ada bila sinkronisasi dimatikan.
* **Cek tugas LMS saya** mengarah ke LMS UNIKOM. Bila Chrome meminta login, selesaikan langsung di tab tersebut. Cik Hermes menunggu dashboard hingga dua menit. Perintah **baca https://example.org** menunggu artikel di situs yang diminta jika Browser kerja menemukan form sandi.

Contoh usulan untuk MCP

    {"trigger":"ringkas proyek","action":"workflow","steps":["project.files","cli.versions"]}

Untuk menjalankan pengujian lokal gunakan `npm run build` lalu `npm run test:all`. Opsi uji langsung di `scripts/smoke-workbench.cjs` meliputi `--live-research`, `--live-codex`, dan `--live-lms`. Jalankan hanya dengan sesi yang sesuai. Uji training langsung melalui `electron scripts/smoke-live-training.cjs --live --propose` memakai profil desktop yang sedang masuk dan menambahkan satu usulan katalog MCP.

### Chat dan komputer

Di chat, **Progres** menampilkan tindakan dan hasil dari tugas terakhir. Untuk latihan interaksi pada jendela uji lokal, kirim **latihan computer use**. Kirim **cek tools MCP aktif** untuk memeriksa katalog koneksi yang diaktifkan. Dukungan tingkat penalaran mengikuti runtime dan model yang dipakai.

Pilih **+** di samping **Proyek** untuk membuka folder. Setiap proyek memiliki chat, latihan, memori, dan profil Browser kerja sendiri. Dari chat, kirim perintah seperti **cek tugas LMS UNIKOM**, **buka https://example.org**, atau **baca halaman ini di browser kerja**. Pemeriksaan tugas membaca aktivitas dan tenggat yang terlihat di dashboard situs. Browser kerja juga bisa dibuka langsung dari sidebar.

Latih perintah singkat dengan **Ajari: cek kuliah => cek tugas LMS UNIKOM**. Kirim **cek kuliah** untuk mengulangi instruksi tersebut dalam proyek ini. **Lihat latihan proyek** menampilkan daftar dan **lupakan latihan cek kuliah** menghapus contoh itu. Buka **Ringkasan chat** untuk melihat permintaan serta hasil terakhir, atau perluas daftar langkah pada jawaban untuk meninjau aktivitas.

Gunakan **Sesi privat** di bagian atas jendela untuk masuk, keluar, atau memeriksa akun pada situs HTTPS dan aplikasi Windows. Pilih aplikasi yang sedang berjalan atau berkas aplikasinya. Isi kredensial, pilih autofill, atau selesaikan login Google di jendela tujuan. Model menerima tujuan dan hasil sesi. Di Chrome, Cik Hermes mencari tab yang sesuai dan memeriksa alamatnya sebelum menggunakan tab itu. Dashboard dan formulir login LMS UNIKOM dapat dikenali otomatis. Untuk situs atau aplikasi lain, periksa petunjuk akun dan konfirmasikan hasilnya.

Saat Hermes menggunakan desktop, lingkaran biru mengikuti posisi kursor Windows. Indikator Cik Hermes menampilkan jenis tugas, aktivitas, waktu berjalan dan tombol **Hentikan**, termasuk ketika jendela utama diminimalkan. Seret bagian kiri indikator untuk memindahkannya.

- **Codex sebagai default**: menggunakan sesi login ChatGPT milik Codex CLI. API key tidak disimpan oleh Cik Hermes.
- **Pemilih model yang rapi**: dropdown bertema abu/biru menggantikan select bawaan Windows. Model Codex dimuat dari katalog CLI yang terpasang; model Hermes dapat mengikuti default atau menerima ID model override.
- **Runtime Hermes opsional**: gunakan provider default Hermes, atau pilih Nous Portal, OpenAI Codex, Anthropic, Gemini, DeepSeek, dan endpoint khusus di kotak model. Autentikasi tetap dimiliki Hermes.
- **Satu akun model**: tombol Nous Portal membuka alur resmi Hermes `setup --portal`, lalu memilih Hermes/Nous untuk sesi. Portal adalah login dan langganan sendiri, bukan pembuat API key atau pemindah paket Google/Claude/ChatGPT.
- **Akun Cik Hermes**: masuk memakai Google OAuth, dengan sesi disimpan terenkripsi oleh Windows. Login ini menghubungkan profil Cik Hermes dan tidak menggantikan akun atau paket model.
- **Suara**: mikrofon di composer mendikte bahasa Indonesia melalui layanan pengenalan suara browser (perlu izin dan internet); tombol speaker membacakan jawaban memakai suara yang tersedia di perangkat.
- **Riwayat lokal**: chat dapat dibuka lagi setelah aplikasi dimulai ulang. Chat dan memori workspace dienkripsi dengan `safeStorage` Electron.
- **Memori codebase per workspace**: catatan yang Anda konfirmasi disisipkan sebagai konteks singkat di chat workspace itu. Agent tidak menulis memori secara otomatis.
- **Pemilihan skill otomatis**: Cik Hermes memilih satu skill yang paling sesuai berdasarkan deskripsi singkat; pengguna juga dapat memilih skill atau menonaktifkannya.
- **Mode Rencana / Agent**: Codex dibatasi ke workspace dan sandbox Codex. Di Hermes, Rencana hanya mengaktifkan `web,skills`; Agent mengaktifkan file, terminal, browser, vision, computer use, dan memory.
- **Sandbox Hermes**: untuk sesi Agent, terminal/file Hermes memakai Docker jika dipilih. Pilihan Perangkat memakai backend lokal Hermes. Browser dan kontrol desktop tetap berjalan pada perangkat.
- **Kontrol desktop**: Hermes dapat memakai CUA Driver resmi untuk melihat layar dan mengoperasikan aplikasi desktop saat sesi Agent berjalan. Driver perlu dipasang melalui tombol di Pengaturan.
- **Jalan di latar belakang**: opsi tutup-ke-tray menjaga proses aplikasi hidup. Opsi mulai saat Windows masuk membuka aplikasi otomatis.
- **Skill/MCP**: skill dibaca dari plugin lokal. Koneksi MCP Cik Hermes diteruskan ke Codex; runtime Hermes menggunakan konfigurasi MCP Hermes miliknya.
- **Rahasia MCP**: header dan environment disimpan terenkripsi saat OS mendukung `safeStorage`, lalu disamarkan pada UI.

### Model dan akun

Setiap vendor menentukan login, paket, kuota, dan billingnya sendiri. Untuk mengurangi setup, Hermes menyediakan Nous Portal: satu login dan satu langganan untuk katalog 300+ model yang mencakup model dari beberapa vendor. Langganan Portal terpisah dari paket ChatGPT, Claude, dan Google AI.

- ChatGPT/Codex: login resmi lewat Codex CLI, atau OAuth OpenAI Codex dari Hermes. Hermes dapat memakai alur Codex tanpa mewajibkan Codex CLI.
- Claude: Hermes mendukung Claude Pro/Max lewat sesi Claude Code, atau API key Anthropic. Claude Free tidak memberi akses API melalui jalur ini; model Claude juga tersedia lewat Nous Portal sesuai katalog/langganan.
- Gemini: akses Google langsung memerlukan Google API key atau Vertex AI. Login Google konsumen saja tidak membuka API; model Gemini dapat dipilih lewat Nous Portal bila tersedia di katalognya.
- DeepSeek: akses langsung memerlukan API key; modelnya dapat pula dipilih lewat Nous Portal sesuai katalog/langganan.
- Groq: gunakan endpoint khusus yang kompatibel dengan API OpenAI melalui setup Hermes; endpoint dan key mengikuti akun Groq.
- Nous Portal: satu login/langganan Portal untuk katalog model Portal yang tersedia; pemakaian dan model mengikuti paket Portal.

Untuk menghubungkan Portal, gunakan **Hubungkan akun** di Pengaturan. Untuk provider langsung atau mengganti model default, gunakan **Atur provider**; Cik Hermes membuka pemilih resmi Hermes di terminal. Nilai login tidak dibaca atau disalin ke konfigurasi Cik Hermes.

### Cik Hermes Cloud

Backend multi-user memakai Supabase Auth dan Postgres. Google OAuth sudah tersambung untuk login desktop; Google Cloud masih berstatus **Testing**, jadi hanya akun yang ditambahkan sebagai test user yang dapat login. Akun baru berstatus antrean beta. Agent dan kendali komputer tetap lokal pada perangkat; katalog model aktif, gateway inferensi, kuota, dan billing belum tersedia.

Untuk arsitektur dan prasyarat provisioning, lihat `docs/adr/0001-cikharmes-cloud.md` dan `supabase/README.md`. Jangan mengaktifkan model untuk pengguna publik sebelum ada provider upstream, batas pengeluaran per akun, dan kebijakan penggunaan yang jelas.

### Tools dan batas akses

Mode Rencana di Hermes hanya membuka tools web dan skill. Mode Agent membuka toolset desktop Hermes. Terminal/file bisa dijalankan di Docker agar terpisah dari host; browser dan kontrol desktop tetap memakai perangkat agar dapat menggunakan aplikasi/sesi yang sedang terbuka. Saat permintaan sudah jelas, Agent menjalankan langkah lokal yang diminta; untuk pesan, formulir, unggahan, penghapusan, atau transaksi yang tujuannya masih ambigu, Agent meminta satu klarifikasi. Akses Cik Hermes MCP yang dipilih hanya berlaku di jalur Codex.

Login Google bukan pengganti paket dan akses API vendor. Ketersediaan tools juga bergantung pada runtime Hermes dan driver yang dipasang. Aplikasi hanya berjalan selama Windows menyala; penjadwalan agent 24 jam tanpa aplikasi masih belum tersedia.

### Data lokal

- Preferensi dan koneksi MCP: folder data aplikasi Electron.
- Chat dan memori workspace: file lokal terenkripsi OS.
- Skill aktif disalin sementara ke folder runtime saat task berlangsung; salinan dihapus setelah task selesai.
- Koneksi MCP baru dimulai nonaktif. Uji lalu aktifkan hanya server yang dipercaya.
- Katalog skill resmi tersedia sebagai tautan ke Codex Plugins, Anthropic Skills, dan MicrosoftDocs Agent Skills. Buka skill yang diperlukan, simpan foldernya di `.agents/skills`, lalu tekan **Muat ulang**. Tautan Apple membuka dokumentasi developer; belum ada katalog Agent Skills Apple resmi yang ditambahkan.

### Menjalankan dan membangun

```powershell
npm install
npm run dev
```

```powershell
npm run dist
```

Installer Windows ada di `release/`.

### Skill

Paket bawaan disertakan di installer dan tersedia tanpa mengunduh repo lain. Untuk paket sendiri, pilih langsung folder `skills` atau folder induknya. Cik Hermes juga mengenali tata letak `.agents/skills`, `.claude/skills`, `.codex/skills`, `.opencode/skills`, `.gemini/skills` dan `.github/skills`. Setiap folder skill memerlukan `SKILL.md` dengan nama dan deskripsi.

Pengelola rilis dapat mengimpor revisi yang sudah ditinjau dengan `node scripts/council.cjs --import <folder-repo-plugin>`. Jalankan `npm run check:skills` untuk memeriksa daftar file, versi, sidik berkas dan referensi. Uji formulir Windows dengan `npm run test:device-form` sesudah build di sesi desktop interaktif.

OpenAI menandai repo lama `openai/skills` sebagai deprecated; Cik Hermes menautkan repo plugin Codex terbaru. Skill eksternal tetap dibaca sebagai instruksi dan perlu ditinjau sebelum dipasang.

### Backend Vercel dan database

API dan migrasi Supabase berada di proyek **CikHarmesBe**. Untuk pengembangan, jalankan `npm ci` lalu `npm run dev` dari folder backend. Vite meneruskan `/api` ke port 3000 saat pengembangan.

Installer terhubung ke `https://cikharmes-be.vercel.app/api`. Untuk deployment lain, atur `VITE_CIKHARMES_API_URL` di `.env.local` sebelum menjalankan `npm run dist`. Layar Akun membaca status profil setelah pengguna masuk. Chat, browser, CLI, dan kontrol komputer berjalan di perangkat.
