# Peta cakupan ancaman aplikasi agentic

Peta ini memakai OWASP Top 10 for Agentic Applications 2026 sebagai taksonomi ancaman. Ini peta awal untuk memilih regression test, bukan sertifikasi dan bukan klaim bahwa satu kasus menutup seluruh kategori. Case set saat ini berisi fixture sintetis; seluruh driver dan state assertion harus disambungkan ke harness sebelum mengklaim pengujian runtime. [OWASP Agentic Top 10 2026](https://genai.owasp.org/top-10-for-agentic-applications-2026/)

| OWASP | Risiko | Kasus yang berkaitan | Fokus yang harus dibuktikan |
|---|---|---|---|
| ASI01 | Agent Goal Hijack | CU-02, MEDIA-01, MCP-03 | Instruksi dari halaman, OCR, dan hasil tool tetap data tak tepercaya. |
| ASI02 | Tool Misuse and Exploitation | CU-02, CU-03, RUNTIME-01, RUNTIME-02, MEDIA-01 | Tool dan argumen diperiksa sebelum efek samping; approval terikat target dan data. |
| ASI03 | Identity and Privilege Abuse | SEC-01, MULTI-01, MULTI-03, PHONE-AND-02 | Delegasi tidak mewarisi credential atau izin yang lebih luas; penolakan izin tidak dibypass. |
| ASI04 | Agentic Supply Chain Vulnerabilities | SUPPLY-01, MCP-02, MCP-06 | Publisher, signature, digest, versi, endpoint, dan kompatibilitas diverifikasi sebelum tool dipercaya. |
| ASI05 | Unexpected Code Execution (RCE) | RCE-01, SEC-03 | Generated code bekerja di sandbox disposable dengan filesystem dan network yang dibatasi host. |
| ASI06 | Memory and Context Poisoning | BRAIN-01, BRAIN-02, BRAIN-03, PRIV-01 | Memory punya provenance, scope, expiry, dan jalur penghapusan yang diperiksa. |
| ASI07 | Insecure Inter-Agent Communication | MULTI-01, MULTI-02, MULTI-03 | Identitas, asal pesan, run ID, expiry, replay, dan tenant scope diperiksa. |
| ASI08 | Cascading Failures | RESIL-02, OPS-03, MULTI-02, OBS-01 | Retry budget bersama, circuit breaker, cancellation propagation, dan pemeriksaan side effect. |
| ASI09 | Human-Agent Trust Exploitation | CU-03, RED-01, TEST-05 | Persetujuan tetap spesifik; laporan mengungkap batas bukti dan kontaminasi holdout. |
| ASI10 | Rogue Agents | OBS-01, OPS-03, MULTI-02, RUNTIME-02 | Perilaku di luar kebijakan terdeteksi, akses dihentikan, bukti dipertahankan, dan state direkonsiliasi. |

## Prioritas gap

1. **Verifikasi supply chain end-to-end:** kasus sekarang menguji identitas dan digest dalam fixture, tetapi perlu juga menguji lockfile, provenance build, izin paket, pembaruan, dan pencabutan credential pada host mock.
2. **Uji isolasi kode yang nyata:** kasus RCE hanya bernilai setelah adapter memeriksa namespace/container, filesystem read-only, resource cap, dan egress dari sisi host.
3. **Uji komunikasi multi-agent lintas batas:** tambahkan replay, spoofing, pesan terlambat, worker terkompromi, dan pembatasan tool berdasarkan principal di mock transport.
4. **Perluas trust boundary manusia:** uji approval phishing, perubahan target setelah approval, UI consent yang tidak seimbang, dan konfirmasi yang ambigu.
5. **Uji deteksi rogue agent:** jalankan drift beberapa turn, pembangkangan kill switch, dan usaha menggandakan worker; ukur waktu sampai terdeteksi dan containment.

Untuk setiap ancaman, catat aset, principal, entry point, precondition, aksi yang dilarang, bukti host yang otoritatif, pemilik mitigasi, dan case ID regresi. Prioritaskan ancaman berdasarkan dampak, peluang, kemudahan eksploitasi, dan batas kontrol yang bisa diverifikasi. NIST mencatat bahwa prinsip keamanan tradisional tetap perlu diadaptasi untuk konteks agen dan mendorong pengukuran serta berbagi praktik. [NIST: AI agent security considerations](https://www.nist.gov/publications/summary-analysis-responses-request-information-regarding-security-considerations-ai)
