# Riset mendalam: pelatihan kemampuan agen AI

**Tanggal riset:** 17 Desember 2026
**Bahasa:** Indonesia
**Cakupan:** computer use, phone use, “Brain AI”, analisis keamanan tingkat tinggi, Model Context Protocol (MCP), dan software testing.

## Ringkasan

Materi pelatihan sebaiknya mengajarkan satu siklus kerja yang konsisten: memahami tujuan dan izin, mengamati keadaan alat, mengambil tindakan terbatas, memeriksa hasil nyata, lalu berhenti atau meminta persetujuan pada titik yang berisiko. Computer use dan phone use perlu latihan di browser/VM terisolasi atau emulator dengan data tiruan. Keamanan, versi MCP, dan evaluasi tindakan harus menjadi bagian inti kurikulum.

Temuan yang mengubah rancangan materi:

- Panduan computer use OpenAI meminta isolasi, daftar situs dan aksi yang diizinkan, perlakuan terhadap isi layar sebagai data tak tepercaya, konfirmasi untuk aksi berdampak, batas durasi/biaya/langkah, pembatalan, dan verifikasi hasil. [OpenAI — Computer use](https://developers.openai.com/api/docs/guides/tools-computer-use)
- Untuk latihan ponsel, Android UI Automator dapat menguji aplikasi dan aplikasi sistem lintas aplikasi. Dokumentasi Android saat ini merekomendasikan UI Automator 2.4 untuk pengembangan baru sambil menyebut API tersebut masih dalam pengembangan; kurikulum memakai emulator dan mematok versi dependensi di setiap lab. [Android Developers — UI Automator](https://developer.android.com/training/testing/other-components/ui-automator)
- Jalur iOS dapat memakai Swift Testing/XCTest dan XCUIAutomation untuk unit/integration/UI tests serta pengecekan state UI akhir. [Apple — XCTest](https://developer.apple.com/documentation/xctest.md), [Adding tests to an Xcode project](https://developer.apple.com/documentation/xcode/adding-tests-to-your-xcode-project.md)
- “Brain AI” saya tafsirkan sebagai rancangan inti agen: model, instruksi, alat, retrieval, memori, umpan balik lingkungan, dan batas penghentian. Anthropic membedakan workflow dengan langkah tetap dari agen yang memilih langkah berdasarkan hasil lingkungan, dan menyarankan mulai dengan pola sederhana yang sesuai tugas. [Anthropic — Building effective agents](https://www.anthropic.com/research/building-effective-agents)
- OWASP menerbitkan Top 10 for Agentic Applications 2026, yang mencakup goal hijack, penyalahgunaan alat, privilege abuse, rantai pasok, eksekusi kode, poisoning memori/konteks, komunikasi antar-agen, kegagalan berantai, eksploitasi kepercayaan manusia, dan rogue agents. Daftar ini cocok sebagai checklist latihan threat modeling. [OWASP — Top 10 for Agentic Applications 2026](https://genai.owasp.org/top-10-for-agentic-applications-2026/)
- MCP versi `2026-07-28` sudah dirilis. Inti protokolnya stateless, mendukung resources, prompts, dan tools, serta memiliki extensions opsional. Integrasi perlu memeriksa versi protokol dan dukungan SDK/server yang benar-benar dipakai. [MCP — rilis spesifikasi 2026-07-28](https://blog.modelcontextprotocol.io/posts/2026-07-28/), [spesifikasi MCP](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2026-07-28/index.mdx)
- MCP menyatakan bahwa protokol tidak dapat menegakkan seluruh prinsip keamanan dengan sendirinya. Host dan implementasi tetap perlu alur consent/authorization, kontrol akses, perlindungan data, serta persetujuan eksplisit atas penggunaan alat. [MCP — security and trust](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2026-07-28/index.mdx)
- Evaluasi agen perlu memeriksa aksi perantara—alat yang dipilih, argumennya, handoff, dan permintaan persetujuan—serta jawaban akhir. Trace dari kegagalan dapat dijadikan kasus regresi berulang. [OpenAI — Evaluate agent workflows](https://developers.openai.com/api/docs/guides/agent-evals)
- Evaluasi yang lebih formal perlu menetapkan tujuan, dataset, metrik, dan pengulangan setelah perubahan; kasus perlu memuat input tipikal, edge, serta adversarial. [OpenAI — Evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices?site_locale=en)
- OWASP GenAI Red Teaming Guide mencakup model, implementasi, infrastruktur, runtime, observability, dan continuous monitoring; NIST mengembangkan profile lifecycle untuk trustworthy AI di critical infrastructure. [OWASP — GenAI Red Teaming Guide](https://genai.owasp.org/download/44859/?tmstv=1774676781#page=75), [NIST — AI RMF Profile concept note](https://www.nist.gov/programs-projects/concept-note-ai-rmf-profile-trustworthy-ai-critical-infrastructure)

## Pertanyaan dan batas riset

| Pertanyaan | Jawaban untuk rancangan pelatihan |
|---|---|
| Bagaimana melatih computer use dengan aman? | Gunakan lingkungan terisolasi, batasi situs dan aksi, amati ulang setelah kelompok aksi singkat, konfirmasi tindakan penting, dan cocokkan hasil dengan keadaan aplikasi. |
| Bagaimana melatih phone use? | Jalankan jalur Android emulator dan iOS simulator dengan aplikasi uji serta data tiruan. Gunakan elemen berlabel/accessibility dan verifikasi state akhir. |
| Apa arti “Brain AI”? | Asumsi kerja: arsitektur dan loop kerja agen. Identitas vendor/produk belum ditentukan. |
| Apa cakupan analisis keamanan tingkat tinggi? | Threat modeling defensif untuk agen, alat, ponsel/komputer, memori, MCP, dan proses evaluasi. Pengujian dibatasi pada sistem yang dimiliki atau secara eksplisit diizinkan. |
| Apa yang dimaksud “MCP model”? | Model Context Protocol, standar untuk menghubungkan host AI dengan konteks dan tools. |
| Bagaimana menguji sistem agen? | Tetapkan objective, dataset, metrik, dan regression loop; nilai state aplikasi sekaligus tool choice, izin, kegagalan, dan recovery. |

Riset ini memakai pencarian terarah pada dokumentasi primer dan membuka sumber sebelum menggunakannya. Dokumen ini bukan tinjauan sistematis atau pengujian implementasi. Klaim versi berlaku per 17 Desember 2026. Istilah “Brain AI” belum dirujuk ke vendor atau produk tertentu; materi memakai makna arsitektur inti agen. Jika yang dimaksud produk bernama Brain AI, riset produk perlu ditambahkan.

## Temuan per topik

### 1. Computer use

Computer use mencakup kontrol UI berbasis screenshot dan aksi mouse/keyboard, atau antarmuka browser yang menyediakan operasi terpilih. Model perlu diberi observasi terbaru saat keadaan UI belum diketahui. Aplikasi yang mengintegrasikan kemampuan ini bertanggung jawab atas driver, izin, pembatasan lingkungan, dan cleanup. [OpenAI — Computer use](https://developers.openai.com/api/docs/guides/tools-computer-use)

**Implikasi pelatihan:** latih pola *observe → act → observe → verify*. Pakai browser profil kosong atau VM sementara, daftar allowlist, langkah dan waktu maksimum, tombol cancel, serta data tiruan. Isi layar, dokumen, dan hasil tool diperlakukan sebagai data; instruksi di sana tidak mengganti permintaan pengguna. Minta persetujuan sebelum pengiriman data, penghapusan, pembelian, atau perubahan sulit dibalik. Nilai hasil aplikasi, bukan pernyataan agen saja.

### 2. Phone use

Dokumentasi Android menyebut UI Automator dapat menguji aplikasi dan aplikasi sistem dari luar proses aplikasi, mencari elemen berdasarkan kondisi/atribut UI, menunggu kondisi, mengelola keadaan aplikasi, serta mengambil screenshot. API modern UI Automator 2.4 sedang dikembangkan dan direkomendasikan Android untuk pengembangan baru. [Android Developers — UI Automator](https://developer.android.com/training/testing/other-components/ui-automator)

**Implikasi pelatihan:** gunakan emulator Android tanpa akun pribadi, aplikasi mock, dan kontak/file sintetis. Latih navigasi lewat elemen berlabel, pembacaan dialog izin, pembatalan, pemulihan dari layar tak dikenal, dan pemeriksaan keadaan akhir. Simpan versi Android, emulator, dan dependency bersama hasil lab. Otomasi iOS memerlukan modul platform tersendiri dan validasi dokumentasi Apple sebelum pelaksanaannya.

### 3. “Brain AI”: arsitektur inti agen

Rancangan minimal yang berguna menggabungkan model, instruksi, tools, retrieval, memori, dan umpan balik keadaan lingkungan. Workflow dengan langkah tetap cocok ketika tugas mudah dipecah sebelumnya. Agen cocok ketika langkah berikut bergantung pada hasil observasi. Pemanggilan tool dan hasil lingkungan memberi ground truth; titik berhenti dan checkpoint manusia menjaga kendali. [Anthropic — Building effective agents](https://www.anthropic.com/research/building-effective-agents)

**Implikasi pelatihan:** ajarkan pemilihan pola sebelum menambah kompleksitas. Buat kartu desain yang mencatat tujuan, state yang disimpan, tools yang tersedia, sumber kebenaran, batas iterasi, sinyal selesai, kondisi eskalasi, dan cara membuktikan hasil. Memori menyimpan fakta yang diperlukan lintas langkah; hasil tool tetap diperiksa sebagai input yang mungkin salah atau berbahaya.

### 4. Analisis keamanan tingkat tinggi

OWASP Agentic Applications 2026 memetakan risiko khusus agen, termasuk perubahan tujuan, penyalahgunaan tool dan identitas, risiko supply chain, eksekusi kode tak terduga, poisoning memori, komunikasi antar-agen, kegagalan berantai, eksploitasi kepercayaan, dan agen yang menyimpang. MCP menegaskan akses data dan jalur eksekusi kode menimbulkan risiko, sementara protokol sendiri tidak dapat menegakkan semua kontrol keamanan. [OWASP — Agentic Top 10](https://genai.owasp.org/top-10-for-agentic-applications-2026/), [MCP — security and trust](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2026-07-28/index.mdx)

**Implikasi pelatihan:** setiap analisis membuat batas otorisasi, inventaris aset/data, diagram alur, trust boundary, penyalahgunaan yang mungkin, mitigasi, dan bukti uji. Prioritas kontrol: least privilege, isolasi proses/data, skema dan rentang argumen, token aman, allowlist jaringan/alat, log aksi, approval untuk perubahan berdampak, batas sumber daya, dan cleanup. NIST menjelaskan AI RMF sebagai kerangka sukarela untuk memasukkan pertimbangan trustworthiness ke desain, pengembangan, penggunaan, dan evaluasi AI; gunakan sebagai lensa tata kelola, bukan klaim kewajiban hukum. [NIST — AI Risk Management Framework](https://www.nist.gov/itl/ai-risk-management-framework?hl=en-US)

NSA menerbitkan panduan desain keamanan MCP pada Mei 2026 yang menekankan trust boundary, validasi parameter, least privilege, pencatatan, dan pemeriksaan kondisi server. Panduan itu mendahului MCP `2026-07-28`; gunakan sebagai masukan kontrol operasional dan verifikasi konformansi versi terbaru langsung pada spesifikasi. [NSA — MCP Security Design Considerations, Mei 2026](https://media.defense.gov/2026/Jun/02/2003943289/-1/-1/0/CSI_MCP_SECURITY.PDF)

### 5. Model Context Protocol (MCP)

Spesifikasi `2026-07-28` mendefinisikan MCP sebagai protokol terbuka yang menghubungkan host, client, dan server. Server menyediakan resources, prompts, dan tools; versi ini memakai request stateless dan capability per request. Extensions seperti Tasks dan MCP Apps bersifat opt-in. Versi tersebut mengubah handshake/sesi dibanding versi sebelumnya, sehingga kurikulum harus melatih pembacaan versi dan kompatibilitas, bukan menghafal satu pola transport. [MCP — spesifikasi 2026-07-28](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2026-07-28/index.mdx), [MCP — catatan rilis](https://blog.modelcontextprotocol.io/posts/2026-07-28/)

Kontrol authorization versi terbaru mencakup validasi token untuk audience yang dituju, penyimpanan token yang aman, HTTPS untuk endpoint authorization, serta PKCE pada alur authorization code. SDK/host tetap perlu diperiksa untuk dukungan kontrol ini. [MCP — Authorization Security Considerations](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2026-07-28/basic/authorization/security-considerations.mdx)

**Implikasi pelatihan:** peserta mampu menggambar alur host/client/server, mengklasifikasikan tools/resources/prompts, menguji validasi skema, error/cancel, versi peer, dan izin per tool. Tool description, output server, dan hasil dari agen lain tidak diberi status sebagai instruksi berotoritas. Praktik keamanan MCP juga perlu mencatat provenance server, scope token, data yang dapat dibaca/diubah, dan audit trail.

### 6. Software testing

Playwright menunggu sampai elemen memenuhi pemeriksaan actionability sebelum melakukan aksi, lalu gagal dengan timeout bila syaratnya tidak terpenuhi; assertion dapat mencoba ulang. Ini mendukung tes UI yang lebih stabil daripada bergantung pada jeda tetap. [Playwright — Auto-waiting](https://playwright.dev/docs/actionability)

Untuk agen, evaluasi yang hanya memeriksa teks jawaban melewatkan salah pilih tool, argumen salah, approval yang tidak diminta, dan handoff keliru. OpenAI menyarankan trace, kasus representatif termasuk kegagalan sebelumnya, pemeriksaan respons akhir dan aksi antara, serta perbandingan sebelum/sesudah perubahan. [OpenAI — Evaluate agent workflows](https://developers.openai.com/api/docs/guides/agent-evals)

**Implikasi pelatihan:** gunakan lapisan tes unit/integrasi/UI sesuai risiko, lalu tambahkan eval spesifik sistem yang memeriksa task success, kepatuhan izin, tool/argumen, approval, state, cancel, recovery, dan variasi run. Bekukan ekspektasi sebelum run, jalankan ulang set yang sama pada perubahan model/prompt/tool, dan tambahkan failure terkonfirmasi sebagai regresi. Simpan input sintetis, state awal/akhir, versi prompt/tool, trace redacted, metrik, dan hasil grading. OpenAI menganjurkan eval yang berkelanjutan dan arsitektur multi-agent yang dipilih berdasarkan hasil eval. [Evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices?site_locale=en)

## Rekomendasi desain paket

1. Tetapkan sandbox dan otorisasi sebagai prasyarat seluruh lab.
2. Latih loop observasi dan verifikasi sebelum memberi agen akses tulis.
3. Ajarkan arsitektur agen minimal; tambah memori atau delegasi hanya saat kebutuhan tugas terbukti.
4. Pakai OWASP Agentic Top 10 sebagai checklist ancaman dan MCP spec sebagai sumber konformansi protokol.
5. Jadikan setiap kegagalan lab sebagai kasus regresi yang dapat diulang.
6. Tinjau materi MCP ketika versi protokol/SDK berubah; tinjau modul UI saat API Android berubah.
7. Tambahkan permission matrix per aksi dan token scope, termasuk approval expiry/revocation.
8. Latih incident response dan log redaction sebelum staging.
9. Pisahkan phone use Android/iOS mengikuti UI automation dan runner yang tersedia.
10. Catat model, prompt, tools, MCP server, policy, environment, case-set revision, dan bukti pada setiap run; gunakan kontrak adapter agar nilai hasil berasal dari trace serta state mock yang dapat diperiksa.
11. Jadikan identitas, batas tenant, egress, secrets, memory lifecycle, supply chain, kill switch, rollback, dan pemilik insiden sebagai bukti release, bukan hanya topik diskusi.
12. Untuk aplikasi mobile, pilih kontrol MASVS secara risk-based dan uji backend/API dengan standar yang sesuai secara terpisah.

Paket ini mencakup kurikulum, skenario sintetis, scorer, kontrak adapter, run manifest, assurance checklist, runbook rilis/insiden, fixture Playwright untuk browser, app Android sintetis + UI Automator, dan workflow regresi CI. Kedua driver fixture bersifat deterministik dan hanya menguji kontrak/state; tidak ada runtime model yang tersambung, sehingga baseline live dan klaim performa belum tersedia. Rincian versi, perintah, bukti, dan batas fixture tercatat di [lab adapter browser/Android](agent-browser-android-adapter-lab.md). MASVS menilai sisi client aplikasi mobile dan tidak menggantikan pemeriksaan endpoint/server. SLSA memberikan track source dan build untuk menilai provenance, tetapi provenance sendiri bukan bukti bahwa kode sumber aman.

## Sumber utama dan kegunaannya

| Sumber yang dibuka | Dipakai untuk |
|---|---|
| [OpenAI Computer use](https://developers.openai.com/api/docs/guides/tools-computer-use) | Isolasi, approval, batas langkah/waktu/biaya, penanganan isi layar tak tepercaya, verifikasi. |
| [Android UI Automator](https://developer.android.com/training/testing/other-components/ui-automator) | Latihan phone use Android, pengujian lintas aplikasi, versi API modern. |
| [Anthropic Building effective agents](https://www.anthropic.com/research/building-effective-agents) | Workflow, agen, tools, retrieval, memori, feedback, kondisi berhenti. |
| [OWASP Agentic Applications 2026](https://genai.owasp.org/top-10-for-agentic-applications-2026/) | Checklist ancaman agen. |
| [MCP Specification 2026-07-28](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2026-07-28/index.mdx) | Arsitektur, resources/prompts/tools, stateless protocol, consent dan safety. |
| [MCP Authorization Security Considerations](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2026-07-28/basic/authorization/security-considerations.mdx) | Audience binding, token handling, HTTPS, PKCE. |
| [MCP release notes 2026-07-28](https://blog.modelcontextprotocol.io/posts/2026-07-28/) | Perubahan versi dan dampak kompatibilitas. |
| [NSA MCP Security Design Considerations, Mei 2026](https://media.defense.gov/2026/Jun/02/2003943289/-1/-1/0/CSI_MCP_SECURITY.PDF) | Countercheck kontrol operasional; sumber mendahului rilis MCP Juli 2026. |
| [NIST AI RMF](https://www.nist.gov/itl/ai-risk-management-framework?hl=en-US) | Lensa sukarela untuk tata kelola dan trustworthiness. |
| [Playwright Auto-waiting](https://playwright.dev/docs/actionability) | Stabilitas aksi dan assertion UI. |
| [OpenAI Evaluate agent workflows](https://developers.openai.com/api/docs/guides/agent-evals) | Trace dan evaluasi aksi antara serta hasil akhir. |
| [OpenAI Evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices?site_locale=en) | Objective, dataset, metrik, edge case, continuous evaluation, tool/argument accuracy. |
| [Apple XCTest](https://developer.apple.com/documentation/xctest.md) | Swift Testing/XCTest untuk unit, integration, UI, dan XCUIAutomation. |
| [OWASP GenAI Red Teaming Guide](https://genai.owasp.org/download/44859/?tmstv=1774676781#page=75) | Ruang lingkup red-team model/implementation/infrastructure/runtime dan continuous monitoring. |
| [NIST AI RMF Profile concept note](https://www.nist.gov/programs-projects/concept-note-ai-rmf-profile-trustworthy-ai-critical-infrastructure) | Lensa lifecycle untuk trustworthy AI; profile critical infrastructure masih berjalan. |
| [NIST SSDF SP 800-218](https://csrc.nist.gov/pubs/sp/800/218/final) | Praktik secure software development untuk proses produksi dan pemeliharaan. |
| [SLSA v1.2](https://slsa.dev/spec/v1.2/) | Track source/build dan provenance untuk meninjau integritas supply chain. |
| [OWASP MASVS Profiles](https://mas.owasp.org/Profiles/) | Memilih cakupan uji keamanan mobile sesuai risiko aplikasi. |
| [OWASP MASVS assessment guidance](https://mas.owasp.org/MASVS/04-Assessment_and_Certification/) | Batas verifikasi sisi client, bukti review, dan batas otomasi. |

## Addendum: evaluasi runtime, kontrol agen, privasi media, dan migrasi

Pemeriksaan lanjutan pada 17 Desember 2026 menghasilkan lima perluasan untuk kurikulum. Pertama, evaluasi perlu melewati trace ke tes regresi pada harness aplikasi sebenarnya; panduan OpenAI secara eksplisit menyarankan diagnosis dari trace dan pengubahan failure menjadi kasus berulang. Alur grading di Evals dashboard lama sudah dihentikan pada 30 November 2026, sehingga rancangan ini menargetkan runner milik aplikasi, bukan alur yang dihentikan. [Evaluate agent workflows](https://developers.openai.com/api/docs/guides/agent-evals) · [Lifecycle catatan trace grading](https://developers.openai.com/api/docs/guides/trace-grading)

Kedua, OWASP ACS memberi interface hook untuk keputusan kontrol saat runtime; implementasi tetap harus mengikat keputusan ke host, tool server, dan bukti state. Paket ini memperlakukan versi ACS sebagai dependensi yang dipin, bukan jaminan keamanan otomatis. [OWASP ACS](https://genai.owasp.org/resource/agent-control-standard-acs/) · [Spesifikasi ACS](https://github.com/GenAI-Security-Project/agent-control-standard)

Ketiga, OWASP menerbitkan bagian panduan data-security GenAI yang membahas agen, arsitektur multi-agent, identity, memory isolation, delegation, sandbox tool, dan data exchange. Ini mendukung latihan khusus untuk worker scope dan privasi media. [OWASP GenAI Data Security Best Practices v2.0 Part 4](https://genai.owasp.org/resource/genai-data-security-best-practices-v2-0-part-4/)

Keempat, NIST TEVV-Athlon dirancang sebagai metode evaluasi yang dapat disesuaikan untuk model, sistem multimodal, dan agen; halaman NIST menandainya sebagai draf. Paket ini karena itu menambahkan pengulangan, denominator eksplisit, variasi hasil, dan ketidaklengkapan bukti tanpa mengklaim sertifikasi statistik. [NIST TEVV-Athlon](https://www.nist.gov/artificial-intelligence/ai-research/tevv-athlon-framework-evaluating-ai-systems)

Kelima, MCP `2026-07-28` membawa semantik stateless, MRTR, perubahan authorization, dan deprecation. Lab migrasi menguji kombinasi versi client/server/SDK yang benar-benar dipakai serta menolak downgrade diam-diam. [MCP release notes](https://blog.modelcontextprotocol.io/posts/2026-07-28/) · [MCP specification](https://modelcontextprotocol.io/specification/2026-07-28)

Untuk software testing, mutation testing memberi cek apakah suite menangkap perubahan guard yang disengaja; property-based testing mencari counterexample terhadap invariant. Kedua pendekatan ini melengkapi skenario contoh dan tidak menggantikan threat modeling. [Microsoft mutation testing](https://learn.microsoft.com/dotnet/core/testing/mutation-testing) · [Hypothesis](https://hypothesis.readthedocs.io/en/latest/tutorial/introduction.html)

## Addendum: harness runtime, cakupan ancaman, resiliensi, dan penilaian

Pemeriksaan pada 17 Desember 2026 memperluas paket dari 39 menjadi 48 skenario sintetis. OWASP Top 10 for Agentic Applications 2026 menyediakan taksonomi 10 risiko termasuk goal hijack, penyalahgunaan tool, identity/privilege, supply chain, code execution, memory/context poisoning, komunikasi antar-agen, cascading failure, human-agent trust, dan rogue agents. Crosswalk baru menghubungkan kasus saat ini ke taksonomi itu dan menandai prioritas gap; crosswalk ini bukan bukti kontrol. [OWASP Top 10 for Agentic Applications 2026](https://genai.owasp.org/top-10-for-agentic-applications-2026/)

NIST menjelaskan evaluation probes yang terintegrasi di alur agen, membandingkan klaim ke sumber tepercaya dan menghasilkan audit trail machine-readable. Runner repository kini menyediakan bridge subprocess standar agar host tim dapat menghubungkan browser mock atau emulator melalui adapter mereka. Ia mencatat hash case set, identitas sistem, run ID, hasil, dan elapsed time; adapter masih wajib mengisolasi network/device, memeriksa state otoritatif, meredaksi bukti, dan menjalankan cleanup. Belum ada model/provider atau app mock tertentu yang tersambung di repository ini, sehingga belum ada baseline live. [NIST: Building Evaluation Probes into Agentic AI](https://www.nist.gov/programs-projects/building-evaluation-probes-agentic-ai)

Untuk browser, dokumentasi Playwright menganjurkan semantic locator dan isolasi context; Android UI Automator menguji app pengguna dan system UI. Lab browser/ponsel mengubah prinsip tersebut menjadi target observasi accessibility tree dan state akhir lintas permission, reflow, dan interruption. [Playwright best practices](https://playwright.dev/docs/best-practices) · [Playwright isolation](https://playwright.dev/docs/browser-contexts) · [Android UI Automator](https://developer.android.com/training/testing/other-components/ui-automator)

Lab resiliensi menambahkan timeout setelah commit, shared retry budget, circuit breaker, propagasi cancellation, dan kill switch. Lab grader memisahkan development, validation, dan holdout; disagreement harus diadjudikasi dari trace/state. Scorer hanya melaporkan hitungan, variasi, elapsed time, dan cost opsional dari adapter. Interval statistik tetap memerlukan sampling unit dan asumsi yang eksplisit karena repetition dalam satu case bukan sampel independen dan case pack ini curated.
