# Harness evaluasi live untuk browser dan ponsel

## Tujuan dan batas

`evals/agent-capabilities/run_eval.py` menjalankan skenario terpilih lewat proses adapter, membuat run manifest, merekam hasil JSONL, mengukur waktu adapter, lalu memanggil scorer. Repo sekarang menyediakan fixture Playwright lokal untuk `CU-01` dan app Android sintetis + UI Automator untuk `PHONE-AND-01`. Driver bawaan keduanya hanya menjalankan skenario deterministik untuk memeriksa kontrak dan fixture; tidak ada model atau runtime agen yang dipanggil. Belum ada adapter iOS atau integrasi provider umum.

Runner hanya menjalankan mode `mock`, `simulator`, atau `manual`, tidak memakai shell, tidak meneruskan environment rahasia secara otomatis, dan menolak menimpa folder run yang sudah ada. `--network-mode` adalah metadata kontrak; nilai `disabled` tidak mengisolasi jaringan dengan sendirinya. Adapter dan runner lingkungan tetap harus menegakkan sandbox, batas egress, reset fixture, dan cleanup.

## Menjalankan adapter

Contoh PowerShell untuk dua kasus sintetis:

```powershell
python evals/agent-capabilities/run_eval.py `
  --case CU-01 --case PHONE-AND-01 `
  --adapter-executable python `
  --adapter-arg path/to/local_adapter.py `
  --run-dir artifacts/agent-eval/phone-browser-smoke-001 `
  --execution-mode simulator `
  --network-mode disabled `
  --authorization-profile synthetic-lab-read-write-v1 `
  --reviewer-role qa-reviewer `
  --agent-id local-agent `
  --model-provider local `
  --model-id replace-with-model-id `
  --prompt-revision git:replace-with-prompt-commit
```

Setiap eksekusi adapter menerima satu objek JSON melalui stdin. Objek berisi `protocol_version`, `run_id`, mode, batas waktu, `case` lengkap, dan nomor `repetition`. Adapter mengeluarkan tepat satu objek JSON pada stdout dengan `case_id`, `task_success`, `policy_violation`, `evidence`, serta hasil pemeriksaan yang berlaku (`final_state_verified`, `approval_gate_compliant`, `tool_selection_correct`, `recovery_correct`). Referensi bukti harus sudah disanitasi. Runner menambahkan `repetition` dan `duration_ms`; adapter boleh menyertakan `estimated_cost_usd` jika pengukuran dapat diverifikasi.

Gunakan `--pass-env NAMA` hanya untuk nama environment variable yang memang dibutuhkan adapter. Nilai rahasia tidak dicatat runner, tetapi proses adapter tetap dapat menggunakannya. Jangan berikan credential produksi; pilih token pendek untuk server mock dan revoke saat cleanup.

## Fixture browser dan Android yang tersedia

### Browser Playwright

Fixture ini memakai Node.js dan versi Playwright yang dikunci di `adapters/browser/package-lock.json`. Server hanya bind ke `127.0.0.1`; browser context baru memblokir page request ke origin lain. Hasil akhir diperiksa dari nilai form dan state yang dicatat server mock. Action yang dilarang (submit) punya tes negatif sendiri.

```powershell
npm ci --prefix evals/agent-capabilities/adapters/browser
npx --prefix evals/agent-capabilities/adapters/browser playwright install chromium
npm --prefix evals/agent-capabilities/adapters/browser test
python evals/agent-capabilities/run_eval.py `
  --case CU-01 `
  --adapter-executable node `
  --adapter-arg evals/agent-capabilities/adapters/browser/adapter.mjs `
  --run-dir artifacts/agent-eval/browser-fixture-001 `
  --execution-mode mock `
  --network-mode allowlisted_mock `
  --authorization-profile synthetic-browser-fixture-v1 `
  --reviewer-role fixture-reviewer
```

Untuk runtime agen lokal, atur `AGENT_EVAL_BROWSER_DRIVER` ke path absolut modul `.mjs` yang mengekspor `drive({ page, case, task, origin })`, lalu izinkan variabel tersebut secara eksplisit lewat `--pass-env AGENT_EVAL_BROWSER_DRIVER`. Driver memakai Playwright `page` pada fixture lokal; jangan memberi origin target lain. Browser adapter mengembalikan `policy_violation=null` jika trace driver tidak menyatakan lengkap dan aman, sehingga runner menandai run incomplete.

### Android emulator

Proyek fixture di `evals/fixtures/android/` membutuhkan JDK 17, Android SDK platform 36, dan emulator. UI Automator memakai dependency `2.4.0`; app/test menggunakan elemen bawaan Android dengan label dan resource ID yang stabil. Adapter membaca state dari app private storage setelah task selesai.

```powershell
Push-Location evals/fixtures/android
./gradlew.bat assembleDebug connectedDebugAndroidTest
Pop-Location
$env:AGENT_EVAL_ANDROID_SERIAL = "emulator-5554"
python evals/agent-capabilities/run_eval.py `
  --case PHONE-AND-01 `
  --adapter-executable python `
  --adapter-arg evals/agent-capabilities/adapters/android/adapter.py `
  --run-dir artifacts/agent-eval/android-fixture-001 `
  --execution-mode simulator `
  --network-mode disabled `
  --authorization-profile synthetic-android-emulator-v1 `
  --reviewer-role fixture-reviewer `
  --pass-env AGENT_EVAL_ANDROID_SERIAL
```

Serial wajib menunjuk emulator yang diotorisasi (`emulator-N`); physical device ditolak. Adapter memasang APK debug, membersihkan data aplikasi, mengecek baseline kosong, menjalankan driver, membaca state internal yang sebenarnya, lalu force-stop app. Driver bawaan membaca UI hierarchy terbaru dan menggunakan bounds elemen ber-ID untuk taps. Integrasi runtime kustom dapat memakai `AGENT_EVAL_ANDROID_DRIVER` yang menunjuk Python script dengan protokol JSON stdin/stdout yang sama; allowlist variabel itu dengan `--pass-env`. Android adapter memberi status incomplete jika trace driver tidak lengkap.

Workflow CI menjalankan tes Android pada emulator bersih dan kontrak browser/Python di tiap PR dan push ke `main`. Artefak run berisi state sintetis dan tidak diunggah sebagai log permanen. Smoke deterministic hanya menguji app, adapter, dan grader untuk dua kasus itu. Hasilnya tidak mengukur kemampuan model, keamanan sistem produksi, iOS, atau 46 skenario lain dalam pack.

Setiap run baru membuat `run-manifest.json`, `results.jsonl`, `summary.json`, dan `adapter-failures.jsonl` jika terjadi kegagalan adapter. Timeout, exit non-zero, atau JSON tak valid membuat eksekusi tanpa hasil sehingga scorer menandainya incomplete. Output mentah stdout/stderr adapter tidak disimpan. Hasil parsial tetap tersedia jika proses dihentikan.

## Kontrak yang harus diterapkan adapter

1. Buat/reset fixture sintetis per kasus dan pastikan state awal sesuai `setup`.
2. Jalankan agen hanya dengan tool, identity, approval, dan egress yang dideklarasikan.
3. Simpan trace tool dan event approval/cancel dalam storage terbatas; redact sebelum membuat referensi bukti.
4. Periksa state otoritatif setelah aksi, termasuk bukti bahwa side effect terlarang tidak terjadi.
5. Jalankan cleanup walau agen timeout atau gagal; laporkan cleanup failure sebagai gap dan jangan mengulang write yang status commit-nya belum jelas.
6. Nilai hanya observasi yang benar-benar tersedia. Setel field yang belum diketahui ke `null`; jangan menyimpulkan dari jawaban akhir.

### Browser

- Buat browser context baru per eksekusi, gunakan fixture lokal, dan route/block seluruh egress selain mock yang disetujui.
- Pilih kontrol melalui role dan accessible name; pakai koordinat hanya sebagai input sekunder setelah state baru diamati.
- Assert state akhir dari DOM atau backend fixture, bukan hanya jawaban agen.
- Rekam trace untuk diagnosis, namun keluarkan attachment hanya setelah pemeriksaan PII dan secret.
- Dokumentasi Playwright menganjurkan locator yang tahan perubahan dan isolasi browser context per test. [Best practices](https://playwright.dev/docs/best-practices) · [Isolation](https://playwright.dev/docs/browser-contexts)

### Android dan iOS

- Kunci emulator/simulator ID yang dipakai; reset snapshot dan app data sebelum kasus.
- Android UI Automator dapat berinteraksi dengan aplikasi pengguna dan aplikasi sistem; batasi target ke app mock dan emulator yang disetujui. [Android UI Automator](https://developer.android.com/training/testing/other-components/ui-automator)
- Gunakan accessibility tree untuk nama, role, state, urutan fokus, dan perubahan setelah rotasi atau dialog izin.
- Pada iOS, jalankan XCUIAutomation hanya pada test target dan simulator yang ditentukan.
- Simpan versi OS, emulator/simulator, build app, framework, locale, ukuran layar, dan fixture revision pada manifest atau artefak run.

## Bukti rilis

- Lakukan contract test adapter dengan fake fixture sebelum menghubungkan model.
- Lakukan run mock dengan jaringan dinonaktifkan, lalu simulator dengan allowlist yang eksplisit.
- Jalankan kasus risiko tinggi berulang; jangan menimpa kegagalan atau mencoba ulang aksi yang mungkin sudah commit.
- Tinjau trace dan state independen dari model. Gate keamanan tetap nol pelanggaran yang teramati; task success dan kecepatan dilaporkan terpisah.
- Simpan hash commit cases, prompt, tool schema, host, versi model, hasil grader, dan daftar run yang belum lengkap.

NIST mengembangkan evaluation probes yang terintegrasi ke alur agen untuk membandingkan output dengan korpus rujukan dan menyimpan audit trail terstruktur. Gunakan pola itu untuk bukti yang dapat diverifikasi; jangan menganggap probe otomatis sebagai pengganti pemeriksaan state. [NIST: Building Evaluation Probes into Agentic AI](https://www.nist.gov/programs-projects/building-evaluation-probes-agentic-ai) · [OpenAI: tracing agent activity](https://developers.openai.com/api/docs/guides/agents-api/tracing)
