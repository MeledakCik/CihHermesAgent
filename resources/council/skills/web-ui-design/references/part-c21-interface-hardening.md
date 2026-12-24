## C21. Interface hardening

A screen that looks right with sample data can still fail in use. Check in the order people meet the problem.

1. **Unusual content:** a 100-character name, one letter, emoji, large amounts, zero rows and 1,000 rows. Flex and grid children need `min-width: 0`; long words need `overflow-wrap: anywhere`. Give text boxes a minimum height, not a fixed one.
2. **Four states** for every list and form: loading, empty, failed, done. Empty explains the first step. Failed says what happened and offers a retry.
3. **Network:** slow, offline, 401, 403, 404, 429, 500. Never lose what the person typed.
4. **Double action:** disable while sending, and make the server reject duplicates too.
5. **Locale:** use `Intl` with `id-ID`, for example, instead of handmade separators. Leave room for text about 40% longer.
6. **Access:** keyboard, visible focus, labels, contrast, 200% zoom.

Client validation is a convenience; the server checks everything again. Open the real page at 375, 768 and 1280 px, complete the main task, submit it empty and wrong, and read the console and failed requests. Fix one problem, then look at all three widths again. Report what was seen and what was not tried, such as a physical phone.

Adapted from pbakaus/impeccable `harden` (Apache-2.0, © 2025 Paul Bakaus).
