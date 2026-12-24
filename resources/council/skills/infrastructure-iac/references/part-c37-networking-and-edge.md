## C37. Networking and edge

last_verified: 2026-12-24

Follow the request in order and test each hop: DNS, TCP or QUIC, TLS, CDN or WAF, proxy, application. Do not change two hops at once.

**DNS.** Compare the authoritative answer with a public resolver. Lower the TTL a full old-TTL before a planned move. Check IPv6, CAA and dangling records that point at released resources.

**TLS.** Automate issue and renewal, and alert on days remaining as seen from outside. The CA/Browser Forum caps public certificates at 200 days since 15 March 2026, 100 days from 15 March 2027 and 47 days from 15 March 2029, so manual renewal does not last. For mTLS plan CA rotation with an overlap in which both are trusted. Never fix an error by turning verification off.

**Proxy and CDN.** Trust forwarded headers only from your own proxy. Align timeouts so the outer layer waits slightly longer than the inner. Cache by explicit rule: never `Set-Cookie`, authorized or personalized responses. Check `Age`, `Cache-Control` and `Vary`. Lock the origin so it cannot be reached around the WAF. Start WAF rules in log mode.

**HTTP/2 and HTTP/3.** Both multiplex. HTTP/3 runs over UDP 443 and helps on lossy networks; keep HTTP/2 as fallback.

**CORS and headers.** CORS relaxes the browser's same-origin rule; it is not access control. Echo only allow-listed origins, and never combine credentials with a wildcard. Deploy CSP as report-only first, prefer nonces or hashes, then enforce. Add HSTS after every subdomain works on HTTPS.

**Edge and regions.** Run code at the edge when it needs no distant database. One edge function making five calls to a far database is slower than one regional call. Measure per region:

```sh
curl -sS -o /dev/null -w 'dns %{time_namelookup} tcp %{time_connect} tls %{time_appconnect} first %{time_starttransfer} total %{time_total}\n' https://example.com/
```

A large gap from TLS to first byte is server time. A large connect time is distance or routing.

**Report** the failing hop, evidence, change, rollback and propagation time. DNS, WAF and certificate changes on live systems need approval.

Reference: [CA/Browser Forum baseline requirements](https://cabforum.org/working-groups/server/baseline-requirements/requirements/)
