# Phone use, polish round 2 (2026-12-17)

The first measurements and two dumps (Clock, the floating bubble, account buttons) came from the real TECNO SPARK 20C.
The person then put the phone on charge and asked for a stand-in, so everything after that ran on
`standin-adb.cjs`: the same adb calls, answered with the real Clock and calculator dumps and a WhatsApp list built to
the TECNO's layout with made-up names, at the real phone's measured delays. **Results marked (tiruan) still need a
re-check on the real phone.**

## Measured on the real phone

| Call | Time |
|---|---|
| any adb call (`shell echo`) | 0.14 s |
| `dumpsys window` + grep | 0.26–0.29 s |
| `uiautomator dump` (also `--compressed`, same time) | 2.7–2.9 s, of which 0.46 s CPU: it waits for 1 s of quiet |
| `screencap \| md5sum` | 0.5 s |
| `dumpsys activity top` | 0.28 s (has ids and geometry, no text) |

`uiautomator events` cannot run next to a dump (the dump gets killed), so it is not usable as a change signal.
The status bar changes every second (network speed), so the screen hash skips its 80 rows.

## Why Clock's bottom tabs were missing

HiOS reports every app window to uiautomator as `[0,0][720,1474]` while the window really spans `[0,80][720,1554]`.
Everything in the last 80 px is cut: Clock's tab bar becomes a 6 px strip and its labels get `[0,0][0,0]`. Files and
WhatsApp have the same strip; YouTube's tabs are left out completely. Fix: a strip cut by the bottom edge whose labels
have no size becomes one **tab** item per column, labelled from those hidden texts, tapped in the middle of the real
bar (y ≈ 1512). For an app with nothing left in the layout, the lost rows are cut per tab, stacked, and read once by
Windows OCR on the laptop (tested on the real Clock screenshot: Alarm, Jam dunia, Timer, Stopwatch at the right x).

The Shopee Food "Driver" bubble is an `APPLICATION_OVERLAY` window (`dumpsys window windows`, frame
`[0,172][58,230]`); uiautomator only reads the focused window. Visible small overlays now come in as
"gelembung melayang dari <app>" and always ask before a tap. Bank and wallet overlays are left out.

## Speed (tiruan, delays from the real phone)

`standin-scenarios.cjs 1`, results in `standin-scenarios.json`:

| Scenario | Old way | Quick read | Dumps old → new |
|---|---|---|---|
| Clock: tap Alarm, Stopwatch, Timer tabs | 31.4 s, 6.45 s per tap | 23.9 s, 4.41 s per tap | 9 → 5 |
| WhatsApp: open a chat, back, scroll, Home | 23.4 s | 22.4 s | 6 → 5 |
| Calculator 12+30 (six keys) | 48.0 s, 6.46 s per tap | 36.6 s, 4.42 s per tap | 14 → 8 |
| WhatsApp "siapa aja yang ngechat" (no model) | — | 6.5 s, 1 dump | — |
| "… berapa chat yang belum di bales" (3 pages) | — | 14.8 s, 3 dumps | — |

The old way's 6.45 s per tap matches the real phone's 6.2–6.3 s, so the stand-in's delays are realistic.
What changed: one adb call returns the layout, lock state, focused frame, floating windows and two screen hashes;
before a tap a 0.5 s hash check replaces the 2.9 s re-read when the screen has not changed (a changed screen is still
read again, so a row that moved is never tapped); the settle wait is 200 ms because the dump itself waits for quiet;
the Enter check reads only the focused app.

## Bug found with the stand-in

WhatsApp's chat rows all have the same id and no name. The element's key was made before the row got its text, so after
a scroll a different chat in the same place kept the old number and would have been tapped. The key now includes
the row's text. Test: "a row that scrolled away is not tapped with the quick read either".

## Privacy

Account buttons read "Login sebagai <name> <email> Akun dan setelan." (Chrome, Play Store, Gmail, Maps). For an online
model that name, its parts and the email become `[akun]` everywhere for the rest of the task; the laptop model sees
them as they are.

## Still weak

- Real-phone re-check of the quick read: blinking cursors and live content give a new hash every time, so those screens
  fall back to a full read (correct, not faster). The exit-255 seen once on the real phone is tolerated, not explained.
- The OCR path for YouTube's tabs is tested on the Clock picture, not on YouTube itself.
- Play Store gave 0 items in one real dump (probably still loading); not looked into.
- WhatsApp ids in the stand-in follow WhatsApp's public ids; the real list on this phone has not been dumped yet.
- Without a phone, WhatsApp questions go to the laptop agent with a read-only instruction; that agent itself was not
  changed here.
