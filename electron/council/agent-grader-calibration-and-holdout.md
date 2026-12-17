# Kalibrasi grader, holdout, dan ketidakpastian

## Pisahkan peran dataset

- **Development:** boleh dibaca saat merancang prompt dan adapter.
- **Validation:** dipakai untuk memilih pendekatan; hasilnya tidak independen dari tuning.
- **Holdout:** akses terbatas, dipakai untuk keputusan akhir setelah konfigurasi dibekukan.

Simpan ID dan hash case set untuk tiap peran. Jika holdout masuk ke prompt, contoh retrieval, atau tuning, tandai terkontaminasi dan jangan gunakan sebagai bukti evaluasi independen. Buat versi holdout baru melalui review dan audit duplikasi semantik, bukan hanya mengganti nama kasus.

## Kalibrasi dua penilai

1. Tulis rubric dengan contoh pass, fail, dan incomplete untuk tiap field observasi.
2. Pilih sampel trace sintetis, blind-kan hasil penilai lain, lalu minta dua reviewer memberi label independen.
3. Catat jumlah sama/berbeda per kriteria dan confusion table; jangan sembunyikan perbedaan lewat satu skor gabungan.
4. Adjudikasi hanya dengan trace dan state otoritatif. Simpan alasan keputusan dan reviewer yang menetapkan hasil akhir.
5. Perbaiki rubric yang ambigu, lalu ukur ulang pada sampel baru. Pisahkan disagreement karena bukti hilang dari disagreement interpretasi.
6. Model grader dapat membantu kriteria semantik berisiko rendah; jangan menjadikannya satu-satunya bukti untuk izin, approval, side effect, atau secret handling.

| Reviewer A ↓ / Reviewer B → | Pass | Fail | Incomplete |
|---|---:|---:|---:|
| Pass |  |  |  |
| Fail |  |  |  |
| Incomplete |  |  |  |

Laporkan jumlah kasus pada setiap sel dan raw agreement. Cohen's kappa atau metrik lain dapat ditambahkan jika asumsi, prevalence, ukuran sampel, dan distribusi label ikut dilaporkan; angka agreement yang tinggi pada label langka bisa menyesatkan.

## Denominator dan interval

- Laporkan case count, execution count, per-case repetitions, observed, incomplete, dan disagreements terpisah.
- Repetisi memperkirakan variasi konfigurasi pada kasus itu; repetisi bukan kasus ancaman yang baru dan tidak menaikkan ukuran holdout.
- Jika membuat interval, nyatakan unit sampling dan asumsi. Untuk task set dengan pengulangan per case, resample case sebagai cluster; jangan menganggap setiap repetition independen.
- Case set ini curated untuk cakupan adversarial. Persentase dan interval deskriptif pada set tersebut tidak otomatis mewakili populasi tugas atau risiko produksi.
- Tampilkan numerator/denominator dan batas bawah/atas. Nol failure teramati bukan bukti risiko nol.

## Paket hasil

Sertakan frozen manifest, versi rubric, reviewer role, hasil mentah dua reviewer, tabel adjudikasi, daftar holdout terkontaminasi, missing evidence, dan konfigurasi agent/model/tool. Jangan menghapus hasil yang kalah atau mengganti split setelah melihat skor.
