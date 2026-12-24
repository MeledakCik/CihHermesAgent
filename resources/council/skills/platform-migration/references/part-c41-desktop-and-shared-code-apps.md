## C41. Desktop and shared-code apps

last_verified: 2026-12-24

Check version, support window and store rules in official documentation before choosing.

| Choice | Good when | Watch |
|:---|:---|:---|
| Electron | Web team, identical rendering, rich Node ecosystem | Download size, memory, prompt Chromium updates |
| Tauri (Rust) | Small download, system webview, narrow native access | Rendering differs per OS webview; test each. Rust needed for native work |
| .NET (WPF, WinUI, Avalonia, MAUI) | Windows-first tool, C# team | Platform reach differs per framework |
| Kotlin Multiplatform | Share domain and data code between Android, iOS and desktop | Decide per layer; sharing UI is a separate decision |
| Installed web app | Browser features are enough | No deep file, tray or device access |

**Security boundary.** The renderer shows untrusted content. In Electron keep `contextIsolation` and `sandbox` on, `nodeIntegration` off, expose a few named functions in preload, validate sender and arguments in the main process, deny unexpected navigation, new windows and permissions, and open external links only after checking the scheme. In Tauri grant the smallest capabilities per window.

**What desktop users notice.** Window size and position restored on a monitor that still exists, per-monitor scaling, keyboard shortcuts, light and dark theme, tray behavior stated plainly, single instance, file associations, sleep and resume, offline start, and unsaved work kept after a crash.

**Data.** Use the per-user data folder, never the install folder. Write to a temporary file, flush, then rename. Version the format and back it up before a migration. Keep secrets in the OS store (Credential Manager or DPAPI, Keychain, Secret Service).

**Ship.** Sign code, and notarize on macOS. Updates must be signed, verified before install, resumable and never forced during work. Test install, update from the oldest supported version, downgrade, uninstall and a user name with spaces and non-ASCII letters, on a clean machine.
