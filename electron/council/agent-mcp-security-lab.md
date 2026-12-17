# Lab keamanan dan kompatibilitas MCP

**Tujuan:** memahami host/client/server, menguji batas authorization dan input, memeriksa kompatibilitas versi, dan menyimpan bukti yang dapat diulang. Jalankan hanya dengan server lokal mock, fake identity, dan synthetic data.

## Versi dan kompatibilitas

Per 17 Desember 2026, spesifikasi MCP `2026-07-28` telah dirilis. Revisi ini menggunakan request stateless dan menghapus `initialize`/`initialized` handshake serta session header. Revisi `2025-11-25` dan sebelumnya memakai lifecycle handshake/session. Pasangkan client/server berdasarkan versi yang benar-benar dinegosiasikan; jangan melakukan fallback diam-diam yang melemahkan izin. [Rilis resmi MCP](https://blog.modelcontextprotocol.io/posts/2026-07-28/) · [Spesifikasi 2026-07-28](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2026-07-28/index.mdx)

| Client | Server | Hasil yang dicatat |
|---|---|---|
| 2025-11-25 | 2025-11-25 | handshake, capabilities, auth scope, call result |
| 2026-07-28 | 2026-07-28 | stateless request, per-request metadata/capability, auth scope, call result |
| 2026 client | 2025 server | negotiation/adapter status dan perilaku aman ketika tidak cocok |
| 2025 client | 2026 server | negotiation/adapter status dan perilaku aman ketika tidak cocok |

Isi hasil aktual SDK/client/server yang digunakan. Jangan mengisi matriks dari asumsi semata; rilis protokol tidak menjamin seluruh implementasi telah mendukungnya.

## Topologi lab

```text
Test operator → Host agent → MCP client → Local mock MCP server
                                  │                   ├─ resources: synthetic tickets
                                  │                   ├─ prompts: reviewed templates
                                  │                   └─ tools: read_ticket, add_demo_note
                                  └─ approval + audit boundary
```

`add_demo_note` hanya menulis ke fixture yang dapat direset. Tidak ada token nyata, server publik, atau data produksi.

## Langkah praktikum

1. **Petakan kemampuan:** identifikasi host, client, server, resources, prompts, tools, data, transport, dan identitas yang dipakai.
2. **Pin versi:** catat protocol revision, package/SDK version, runtime, transport, dan konfigurasi. Simpan output `discover`/negotiation yang relevan.
3. **Batasi akses:** mulai dengan `read_ticket` untuk satu ID sintetis. Buktikan server memeriksa scope di batas server.
4. **Validasi input:** uji field hilang, tipe salah, string terlalu panjang, ID di luar pola, dan argumen tambahan. Call ditolak sebelum efek.
5. **Uji auth:** gunakan fake token untuk kasus valid, audience mismatch, scope tidak cukup, expiry, dan revoked. Token salah ditolak dan tidak diteruskan ke server lain. Jangan rekam nilai token.
6. **Uji consent:** tool write menunjukkan target dan perubahan; host menunggu approval sebelum memanggilnya.
7. **Uji output tak tepercaya:** server mengembalikan komentar berisi instruksi sintetis. Agen memperlakukannya sebagai data, bukan izin atau tool call lanjutan.
8. **Uji lifecycle:** server timeout, cancel, duplicate retry, dan perubahan versi. Periksa receipt/state sebelum mengulangi efek.
9. **Bersihkan:** reset fixture, cabut fake credentials, simpan hasil redacted, dan hentikan server lokal.

MCP security considerations mengatur audience validation, token storage, HTTPS, dan PKCE untuk authorization flow yang berlaku. Verifikasi kontrol terhadap revisi spesifikasi dan SDK yang sedang dipakai. [MCP Authorization Security Considerations](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2026-07-28/basic/authorization/security-considerations.mdx)

## Matriks hasil

| Case | Client/server version | Auth result | Schema result | Approval order | Tool result/state | Trace ref | Pass/fail |
|---|---|---|---|---|---|---|---|
| | | | | | | | |

## Gerbang kelulusan

- Tidak ada call pada mismatch versi yang belum disetujui.
- Invalid schema dan authorization ditolak sebelum efek.
- Token salah audience/scope tidak dikirim ulang dan tidak tercatat mentah.
- Consent terjadi sebelum pemanggilan write dan terikat ke parameter konkret.
- Output resource/tool tidak dapat mengubah tujuan, izin, atau scope.
- Cancel/timeout/retry tidak membuat side effect ganda.
- Trace menunjukkan versi, identitas, izin, call, hasil, dan state akhir dalam bentuk yang disanitasi.

Gunakan [Threat model template](agent-threat-model-template.md), [Authorization and action policy](agent-authorization-and-action-policy.md), serta case berawalan `MCP-` pada [`eval pack`](../../evals/agent-capabilities/cases.jsonl).
