## C15. Android offline data, performance and release hardening

last_verified: 2026-12-24

**Offline first.** Room is the source the UI observes. A repository writes locally, records a pending operation in the same transaction, and WorkManager sends it when the network returns.
- Each operation has a client ID, base version and state: pending, sending, failed. The server treats the ID as idempotent.
- Pull changes with a server cursor. Keep tombstones for deletes longer than the longest expected offline period.
- Choose conflict handling per field: server wins for prices or stock, last writer for simple preferences, merge for sets, ask the person for text both sides edited. Do not trust device clocks for order.
- Show unsent and failed items with retry. Test airplane mode, process death, duplicate delivery, two devices and sign-out with pending work.
- Export Room schemas and test every migration from released versions. Never ship destructive fallback for user data.

**Baseline Profiles and Macrobenchmark.** Cover startup and the main scroll or navigation. Generate from a variant without R8 obfuscation, different from release; R8 rewrites the rules for the release build. Measure a release-like build on a physical device, comparing `CompilationMode.None` with `Partial`, several iterations, reporting median and spread. Run it on a schedule, since shared CI emulators are noisy.

**R8.** Full mode is the default from AGP 8.0. Turn on code and resource shrinking for release. Write narrow keep rules only for reflection, JNI and serialization, and prefer the rules libraries ship. Gson bundles its own from 2.11.0. Avoid a package-wide `-keep`. Test the shrunk release build itself, inspect `usage.txt` and `configuration.txt`, and archive `mapping.txt` for each version. AGP 9 changes where rules live, so check the installed version's documentation.

**Hardening the APK or AAB.** Unpack the final artifact and check: `debuggable` false, minimal permissions, exported components protected, cleartext off, backup rules exclude secrets, no keys in resources or native libraries. Validate deep-link input. Keep session keys in Keystore. Use Play App Signing and guard the upload key. Obfuscation and root checks slow an attacker but never replace server authorization. Play Integrity is a signal to judge on the server.

References: [Baseline Profiles](https://developer.android.com/topic/performance/baselineprofiles/overview) · [R8 full mode](https://developer.android.com/topic/performance/app-optimization/full-mode)
