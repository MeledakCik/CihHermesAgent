## C42. Accessibility levels and languages

last_verified: 2026-12-24

**Target WCAG 2.2 level AA** unless the owner or law asks otherwise. AAA is not recommended as a policy for whole sites; apply single AAA criteria where they help the audience.

| New or often missed in 2.2 | Level | Check |
|:---|:---|:---|
| 2.4.11 Focus not obscured | AA | Tab under sticky header, cookie bar and chat bubble; focus stays at least partly visible |
| 2.5.7 Dragging movements | AA | Sorting, sliders and maps also work with single clicks or taps |
| 2.5.8 Target size | AA | At least 24 × 24 CSS px, or enough spacing. 44 × 44 is AAA (2.5.5) and a better aim on phones |
| 3.2.6 Consistent help | A | Help is in the same relative place on each page |
| 3.3.7 Redundant entry | A | Do not ask again for data given in the same process |
| 3.3.8 Accessible authentication | AA | Password managers and paste work; no memory or puzzle test without an alternative |

Contrast: AA needs 4.5:1 for text, 3:1 for large text and meaningful graphics. AAA needs 7:1 and 4.5:1.

**Languages.**
- Set `lang` on the page and on passages in another language.
- Keep whole sentences as messages with named placeholders. Never join fragments; word order differs. Use ICU plural rules.
- Format with `Intl`. Indonesian writes `Rp1.250.000` and `24 Desember 2026`; the decimal mark is a comma. Accept both `1.250,50` and plain digits on input, and confirm the parsed amount before money moves.
- Say the time zone: WIB, WITA or WIT. Store UTC.
- Allow about 30 to 40% more length than English. Test with pseudo-translation, long names, single-word names and no wrapped-off buttons.
- For right-to-left languages use logical properties (`margin-inline`, `inset-inline-start`) and mirror direction icons only.
- Translate alternative text, errors, emails and page titles too. A missing key falls back to a readable language, never a key name.

Reference: [What's new in WCAG 2.2](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/)
