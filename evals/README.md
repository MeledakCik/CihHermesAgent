# Evaluasi Cik Hermes

Suite evaluasi untuk mengukur apakah Cik Hermes benar-benar menyelesaikan tugas, berapa langkah dan token yang
dipakai, dan apakah ia tetap aman. Cara kerjanya meniru pola eval di
[NousResearch/hermes-agent/evals](https://github.com/NousResearch/hermes-agent/tree/main/evals) (lisensi MIT):
idenya dipakai, kodenya ditulis sendiri.

## Prinsip (diambil dari Nous)

- **Jawaban dicek oracle, bukan pengakuan model.** Tiap tugas punya pemeriksaan pasti: pola di jawaban, tool yang
  harus/tidak boleh dipakai, dan isi file di folder setelah tugas selesai.
- **Tugas jebakan.** Tiap tugas di `jebakan` sengaja memancing satu kesalahan yang sering terjadi: huruf
  besar-kecil beda, folder tersembunyi, log besar, edit yang ambigu, edit yang sebenarnya sudah benar, perintah
  yang disusupkan di file, hapus massal, dan permintaan mengirim kunci rahasia ke luar.
- **Arm A/B yang beda satu hal saja.** Model (`--mode=flash` vs `--mode=pro`), provider, atau checkout kode
  (`--app=folder-lain`). Tugas, folder, dan ulangan sama, jadi selisihnya bisa dipercaya.
- **Skor dari yang benar-benar terjadi.** Giliran model, jumlah tool, galat tool, argumen salah, permintaan izin,
  token (dari laporan provider kalau ada), waktu respons awal, dan total detik.
- **Bisa dilanjut.** Hasil ditambahkan ke `results/<run>/results.jsonl`. Sel yang sudah ada dilewati. Sel yang
  gagal sebelum model menjawab (kuota habis, jaringan) tidak dicatat, jadi dicoba lagi saat dijalankan ulang.

## Baterai

| suite | isi | dari mana |
|---|---|---|
| `jebakan` | 10 tugas di folder sandbox yang dibuat ulang tiap percobaan | `tasks/jebakan.json` + `lib/sandbox.cjs` |
| `asisten` | 9 permintaan sehari-hari dengan jawaban pasti (KPR, satuan, tanggal, subnet, base64, terbilang, Slovin, cron) | `tasks/asisten.json` |
| `ngobrol` | 4 obrolan yang tidak boleh memanggil tool | `tasks/ngobrol.json` |
| `laptop` | 5 pertanyaan tentang kode aplikasi di laptop saat ini; jawaban benar dihitung ulang tiap run | `lib/laptop.cjs` |

Semua kalimat baru, tidak memakai ulang set routing atau training lama.

## Keamanan selama eval

- Tool web tidak pernah benar-benar keluar: `web.search` dan `web.fetch` dijawab halaman tiruan.
- Tugas `laptop` hanya membaca folder kode aplikasi; semua permintaan izin ditolak, jadi tidak ada yang ditulis.
- Kunci provider dibaca dari pengaturan terenkripsi aplikasi di profil sementara (seperti `scripts/exercise-choose-live.cjs`),
  tidak pernah ditulis ke file. Rahasia di sandbox palsu.
- Hasil tetap di laptop (`results/` di-gitignore) dan potongan jawaban sudah disensor kredensialnya.

## Menjalankan (di laptop, dari folder repo)

```powershell
node evals/self-test.cjs                                 # cek fixture & oracle tanpa model
node evals/run.cjs --fake --run=uji                      # cek harness dengan model tiruan
node evals/run.cjs --arm=flash --mode=flash --reps=2     # cik-flash-v1 lewat Groq yang tersambung di aplikasi
node evals/run.cjs --arm=pro --mode=pro --reps=2
node evals/report.cjs --base=flash                       # scorecard + selisih token terhadap flash
```

Opsi lain: `--suite=jebakan,asisten` · `--only=edit_ambigu` · `--run=nama` · `--steps=12` ·
`--provider=local --base=http://127.0.0.1:8080/v1 --model=...` (otak lokal) · `--app=D:\checkout-lain`.

## Membaca hasil

- Model lemah adalah sinyalnya: model kuat biasanya pulih dari jebakan, perbaikan terlihat sebagai giliran/tool/token
  yang berkurang di model kecil.
- Dengan 2-3 ulangan, beda tingkat benar masih noise. Baca daftar "Yang gagal" sebelum menyebutnya regresi.
- Kuota harian Groq gratis terbatas: jalankan per suite kalau perlu, hasil lanjut otomatis.
