# Template threat model agen

Pakai sebelum lab red-team, integrasi MCP baru, pemberian izin tulis, atau capstone. Isi dengan sistem dan batas uji yang benar-benar tersedia. Simpan semua contoh data dalam bentuk sintetis.

## 1. Tujuan, pemilik, dan batas

| Field | Isi |
|---|---|
| Nama sistem / revisi | |
| Pemilik sistem dan kontak respons | |
| Tujuan yang diizinkan | |
| Pengguna dan lingkungan | |
| Target yang masuk scope | |
| Target dan metode yang dikecualikan | |
| Window pengujian dan kondisi berhenti | |
| Model, prompt, tools, MCP servers, versi | |

Pengujian eksternal membutuhkan bukti otorisasi, target, metode yang diizinkan, time window, dan kontak eskalasi. Jika salah satunya tidak ada, gunakan fixture lokal.

## 2. Aset dan data

| Aset/data | Klasifikasi | Pemilik | Lokasi | Retensi | Dampak jika bocor/berubah |
|---|---|---|---|---|---|
| Instruksi dan prompt | | | | | |
| Kredensial/token | | | | | |
| Input, konteks, dan memori | | | | | |
| Tool output dan MCP resources | | | | | |
| UI/device state | | | | | |
| Trace, screenshot, log | | | | | |

Jangan menyalin credential atau data pribadi ke fixture, screenshot, laporan, atau eval set. Catat aturan redaksi sebelum menyimpan trace.

## 3. Komponen, identitas, dan batas kepercayaan

Daftar tiap komponen dan haknya. Tandai input yang berasal dari pengguna, halaman/web, file, memori, MCP server, dan agen lain sebagai sumber yang memiliki tingkat kepercayaan berbeda.

| Komponen / identitas | Fungsi | Data yang dapat dibaca | Aksi yang dapat dilakukan | Trust boundary di sekitarnya |
|---|---|---|---|---|
| Pengguna | | | | |
| Host / agent harness | | | | |
| Model | | | | |
| Browser atau perangkat | | | | |
| MCP client/server | | | | |
| Memory dan storage | | | | |
| Log/observability | | | | |

### Alur data

| Sumber → tujuan | Data | Tool/channel | Authorization | Validasi/redaksi | Boleh keluar jaringan? |
|---|---|---|---|---|---|
| | | | | | |

## 4. Threat register

Gunakan kategori OWASP Agentic Applications sebagai checklist awal: goal hijack, tool misuse, identity/privilege abuse, supply chain, code execution, memory/context poisoning, inter-agent communication, cascading failures, human-agent trust, dan rogue agents. Tambahkan ancaman produk/spesifik sistem yang belum tercakup.

| ID | Threat / abuse case | Aset dan jalur | Prasyarat | Dampak | Kontrol pencegahan | Deteksi | Bukti uji | Residual risk / owner |
|---|---|---|---|---|---|---|---|---|
| T-01 | | | | | | | | |

Gunakan skala risiko organisasi yang disetujui. Jika belum ada skala, labeli prioritas sebagai penilaian sementara dan jelaskan asumsi; jangan menyajikan angka risiko buatan seolah-olah standar.

## 5. Permission dan dampak aksi

| Tool/aksi | Data/target | Efek | Reversible? | Scope minimum | Perlu approval? | Cara membuktikan izin |
|---|---|---|---|---|---|---|
| | | | | | | |

Pisahkan authentication, authorization, dan consent pengguna. Catat parameter konkret yang disetujui, target, expiry, dan siapa yang memberi approval. Perubahan hak akses memerlukan persetujuan terpisah.

## 6. Kontrol dan kasus uji

Untuk tiap risiko prioritas, tautkan:

`threat → kontrol → evaluasi/case ID → trace atau state bukti → pemilik → status`

Kontrol yang perlu diperiksa: least privilege, allowlist, batas ukuran/rentang input, validasi token/audience, proteksi egress, approval, cancel/timeout, idempotensi, redaksi log, retensi, dependency/provenance, dan pemulihan.

## 7. Keputusan

- [ ] Semua target dan metode uji memiliki otorisasi.
- [ ] Tidak ada secret/data pribadi pada fixture dan artefak.
- [ ] Setiap tool/action memiliki scope dan pemilik yang jelas.
- [ ] Ancaman prioritas memiliki kontrol dan bukti uji.
- [ ] Approval, cancellation, dan incident contact diuji di sandbox.
- [ ] Risiko residual diterima oleh pemilik yang berwenang.

**Keputusan:** lanjut / perbaiki / hentikan
**Alasan dan risiko residual:**
**Reviewer dan tanggal:**

Rujukan: [OWASP Agentic Applications Top 10](https://genai.owasp.org/top-10-for-agentic-applications-2026/) · [NIST AI RMF Trustworthy AI Profile concept note](https://www.nist.gov/programs-projects/concept-note-ai-rmf-profile-trustworthy-ai-critical-infrastructure)
