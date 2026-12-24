## C35. Incident response and forensics

last_verified: 2026-12-24

For defending systems the user owns or is authorized to handle. Preserve first, contain second, clean third. Keep a UTC timeline from the first minute: time, actor, action, evidence, result.

**Triage.** What was observed, by whom, since when, on which assets and accounts, and is it still going on? Separate observation from inference. Set severity from affected data and ability to spread. Name one lead.

**Preserve.** Before a restart, reinstall or cleanup, take what disappears first: memory and running processes if a trained person can, connections, sessions, short-retention cloud logs. Export logs, snapshot disks, record SHA-256, keep the original read-only and work on a copy. Note who held each item.

**Indicators.** From logs extract source addresses, accounts, tokens by ID only, user agents, paths, hashes, domains and times. Mark each as confirmed, suspected or context. An address alone rarely identifies a person. Defang indicators in reports (`hxxp`, `[.]`). Uploading a private file to a public scanner discloses it.

**Contain.** Prefer reversible steps: isolate the host but keep it powered, revoke sessions and tokens, disable the account, block the path, pause the job. Ask the owner before taking a service offline. Assume the attacker can read the usual chat; use another channel.

**Suspicious file, APK or binary.** Treat it as hostile. Static inspection first: hash, signature, strings, manifest, permissions, embedded addresses. Run it only in a disposable isolated VM with no personal accounts, shared folders or real network. Do not improve, redistribute or deploy it.

**Eradicate and recover.** Close the entry point, remove persistence (accounts, keys, scheduled jobs, OAuth grants, web shells), rotate every secret the affected system could read, and rebuild from a known good source rather than cleaning by hand. Restore from a backup older than the compromise, check it, and watch closely.

**Notify.** Legal, contractual and privacy duties can have short clocks; bring in the responsible person early and see the privacy reference in `application-security`.

**Close** with cause, impact, timeline, what evidence is missing and owned actions. Do not attack back.

Reference: [NIST SP 800-61 Rev. 3](https://csrc.nist.gov/pubs/sp/800/61/r3/final)
