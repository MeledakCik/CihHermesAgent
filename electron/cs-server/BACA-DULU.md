# CS Cik Hermes di server sendiri

Program ini menjawab pelanggan lewat WhatsApp, Telegram, atau Discord, walaupun laptopmu mati. Isinya hanya CS. Tugas lain seperti membuka aplikasi tetap dikerjakan Cik Hermes di laptop.

## Yang dibutuhkan

- Server Linux yang selalu menyala, dengan Node.js 22 atau lebih baru. Vercel dan hosting serverless lain tidak bisa, karena program ini harus jalan terus.
- API key model AI.
- Bot Telegram atau Discord khusus untuk server. Jangan pakai bot yang sama dengan laptop, karena pesannya akan berebut.
- Khusus WhatsApp: sebuah domain yang mengarah ke server.

## Langkah

1. Salin folder ini ke server.
2. Isi `pengaturan.json`. Kosongkan sambungan yang tidak dipakai. Di file ini token tidak terenkripsi, jadi jangan dibagikan atau diunggah ke GitHub.
3. Jalankan `node cs-server.cjs`.
4. Kirim kode yang muncul ke bot Telegram atau Discord milikmu, lalu kirim `/cs on`.

Setelah mengubah `pengaturan.json`, jalankan ulang programnya. Dari HP, `/cs off` mematikan balasan otomatis dan `/status` menampilkan keadaannya.

## WhatsApp

Meta hanya mengirim pesan ke alamat HTTPS. Cara termudah memakai [Caddy](https://caddyserver.com), yang mengurus sertifikatnya sendiri. Isi `Caddyfile`:

```
cs.domainmu.com {
    reverse_proxy /whatsapp 127.0.0.1:8788
}
```

Di Meta App Dashboard, buka Configuration pada WhatsApp, lalu isi:

- Callback URL: `https://cs.domainmu.com/whatsapp`
- Verify token: kode yang ditampilkan program saat dijalankan

Klik Verify and save, lalu aktifkan field `messages`. Pasang aplikasi Meta ke mode Live supaya pesan pelanggan masuk.

## Supaya jalan terus

Simpan sebagai `/etc/systemd/system/cik-hermes-cs.service`, lalu sesuaikan nama user dan lokasi foldernya:

```
[Unit]
Description=CS Cik Hermes
After=network-online.target
Wants=network-online.target

[Service]
User=namauser
ExecStart=/usr/bin/node /home/namauser/cik-hermes-cs/cs-server.cjs
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

Nyalakan dengan `sudo systemctl enable --now cik-hermes-cs`. Kode pasangan dan verify token terlihat lewat `journalctl -u cik-hermes-cs`.

Data pelanggan disimpan di `data.json` dalam folder ini. Hapus file itu untuk mulai dari awal.
