## C14. API security, supply chain, sign-in and cryptography

last_verified: 2026-12-24

**OWASP API Security Top 10 (2023 edition, the latest on 2026-12-24).** For each endpoint ask:

| Risk | Check |
|:---|:---|
| API1 object access | Every lookup by ID also checks owner or tenant on the server |
| API2 authentication | Rate-limited login, reset and token endpoints; no user enumeration |
| API3 object properties | Allowlisted readable and writable fields; no mass assignment |
| API4 resource use | Limits on size, pages, time, concurrency and paid calls |
| API5 function access | Admin operations deny by default |
| API6 business flows | Abuse of buying, booking, inviting or posting at scale |
| API7 SSRF | Allowlisted destinations; resolve, block private ranges, recheck redirects |
| API8 configuration | CORS, TLS, headers, errors, methods |
| API9 inventory | Old versions, debug hosts and unlisted endpoints |
| API10 third-party APIs | Validate their responses and redirects like user input |

Test with two accounts in two tenants and swap IDs on every method.

**Supply chain.** Commit the lockfile and install with the frozen mode. Review new packages for name, owner, age, install scripts and need. Run the ecosystem audit, then judge reachability. Pin CI actions to a commit and give CI tokens the least scope. Produce an SBOM (CycloneDX or SPDX) from the build and keep it with the release.

**OAuth, OIDC and JWT.** Use authorization code with PKCE. Match redirect URIs exactly. Bind `state` and `nonce` to the browser session. Verify signature with an allowlisted algorithm, `iss`, `aud`, `exp` and `nbf`; ignore the token's own `alg` and `jku`, and look up `kid` only in the issuer's trusted key set. An ID token is not an API access token. Rotate refresh tokens and revoke the family on reuse. Link accounts only through a verified identity. Rotate the session ID after sign-in.

**Cryptography.** Use a maintained library.
- AES-GCM: one nonce per key, never reused, including after restore or across devices. Prefer random 96-bit nonces with a bounded message count, or a misuse-resistant mode. Bind record ID and version as associated data, and reject any failed tag.
- Passwords: Argon2id, or scrypt or bcrypt with current parameters. HKDF is for strong key material, not passwords.
- HKDF: a distinct `info` per purpose, for example `app/v1/file-encryption`. Never use one key for encryption and signing.
- Rotation: store the key ID with the ciphertext, decrypt with old, encrypt with new, re-encrypt in the background, then retire.
- Client storage: use the OS keystore. Web storage is readable by injected script. A key shipped in an app is public.
- Compare secrets in constant time and use the system random generator.

References: [OWASP API Security 2023](https://owasp.org/API-Security/editions/2023/en/0x11-t10/) · [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/)
