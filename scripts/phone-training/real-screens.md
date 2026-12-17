# Phone use on a real phone: findings (2026-12-17)

Phone: TECNO SPARK 20C (model TECNO_BG7n), Android 13 / HiOS 13, screen 720×1612, USB debugging over cable.
adb: `C:\Program Files (x86)\Android\android-sdk\platform-tools\adb.exe` (36.0.0), found by `locate()` only after the fix below.
Personal text (names, email addresses, mail, chats, search history) is left out here and in the JSON files.

Scripts: `real-screens.cjs` (read only: launch, one layout dump, Home) and `scripted-steps.cjs` (createHands with fixed
harmless steps, every card logged and allowed only for the test). Results: `real-screens.json`, `scripted-steps.json`.

## Screens read without a model

| App | Dump | Items | Unnamed | Notes |
|---|---|---|---|---|
| Home (HiLauncher) | 3.3 s | 28 | 1 | App icons have good names. Google widget children show id words ("googleapp search widget ghost …") next to the real buttons. A "Driver" bubble from a delivery app floats over every app and is not in the dump. |
| Settings | 2.8 s | 16 | 1 | Good names. "About phone" is the **Ponsel saya · TECNO SPARK 20C** card at the top, not at the bottom. |
| Chrome | 7.8 s | 23 | 2 | The search box text is its hint ("Telusuri Google atau ketik URL") with no `hint` attribute: it was read as a filled field (fixed). The account button's name holds the signed-in name and email. |
| YouTube | 3.6 s | 17 | 2 | Good tab names. The focused search field also shows its hint as text (fixed). "Kotak masuk pesan" asks because of "pesan". |
| Play Store | 4.5 s | 24 | 9 | Install/menu buttons beside each app have no name (asked, correctly). The bottom bar is partly hidden behind the navigation bar. |
| Clock | 5.2 s | 10 | 1 | Opens on Timer. Its bottom tab bar (Alarm, Jam dunia, Timer, Stopwatch) has zero-size bounds in the dump, so it can't be tapped. |
| Calculator | 2.7 s | 24 | 0 | Two keys are both named "Hapus" (clear and backspace), and both asked for a yes (fixed). |
| Gmail | 8.6 s | 35 | 0 | Readable. Labels not recorded (personal). |
| Maps | 7.2 s | 18 | 0 | Readable. Labels not recorded. |
| Files | 4.9 s | 24 | 0 | Readable. |

Secrets: no passwords, OTPs or keys showed up in text. The word "sandi" (Chrome's "Ubah sandi" card, Settings
"Kata Sandi & Keamanan") is passed on as the word itself. Installed apps that the block list did not cover: the Duo
authenticator and two loan apps (fixed). Banks, e-wallets and the other loan app were already blocked.

## Scripted steps (no model)

| Scenario | Result | Avg per step |
|---|---|---|
| Calculator: clear, 12 + 30 = | 42 shown | 5.8 s |
| Settings → Ponsel saya → back | About page read (model, Android 13, RAM) | 6.3 s |
| Chrome: type "cuaca bandung" in the search box, no Enter | Typed, suggestions shown, nothing searched | 5.9 s |
| Clock → Timer | Already on Timer; the tab bar can't be read | 5.6 s |
| YouTube: search icon, type "lofi hip hop", no Enter | Typed, nothing played | 6.6 s |
| Wi-Fi settings page | Read; the switch was not touched | 5.0 s |

Each step costs about two layout dumps, because the screen is re-read before every tap. On this phone a dump takes
2.5–3 s (`uiautomator` start-up), whichever way it is called.

## Bugs found and fixed

- adb in `Program Files (x86)\Android\android-sdk` (Visual Studio / older SDK installers) was not found.
- The USB link reset about 17 times in 20 minutes ("device not found" / "offline"). Every step failed until the phone came back. adb now waits and retries a phone command up to 3 times, and runs `adb reconnect offline` when the phone is offline.
- `uiautomator dump` sometimes fails while an app is still animating. That threw away the whole step; now it is retried.
- Hint text shown as field text (Chrome, YouTube): read as a filled field, so typing was refused without `ganti=true`.
- Two buttons with the same name could not be told apart; the words of their id are now added ("Hapus (clr)" / "Hapus (del)").
- Calculator keys "Hapus" asked for a yes every time; keys in a calculator app no longer ask.
- A scroll that hit the end said only "no visible change". It now says the list has ended and suggests a menu or search.
- Not blocked yet: Duo Mobile (authenticator), loan apps (`pinjam…`, `kredit`, `paylater`, Kredivo, Akulaku, Easycash, Adakami).
- "catatan"/"notes" did not find HiOS's `com.transsion.notebook`.

A skip-the-re-read shortcut I tried for speed let a tap land on the wrong row after a scroll ("Sistem" had moved and
"Kata Sandi & Keamanan" was tapped). It was removed: every tap re-reads the screen first, as before.

## Still weak

- Speed: about 6 s per step. Faster needs a resident helper on the phone (an APK), which is out of scope without asking.
- Clock's bottom tabs and anything drawn over apps (chat bubbles, the "Driver" bubble) are invisible in the dump. A tap at the
  top-left of Settings can land on that bubble.
- Unnamed buttons (Play Store install buttons, YouTube video menus) are asked for, but the model can't know what they do.
- Labels sent to an online model include the account name and email on Chrome and Play Store account buttons.
