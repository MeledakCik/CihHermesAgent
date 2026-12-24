## C39. Privacy duties and open-source licences

last_verified: 2026-12-24

This prepares facts for a responsible person. It is not legal advice; read the current official text for a real decision.

**Data map first.** For each personal field: purpose, legal basis, source, where stored, who can read it, processors and countries, retention and how it is deleted. Delete fields without a purpose.

| Topic | Indonesia, UU 27/2022 (PDP) | EU, GDPR |
|:---|:---|:---|
| Sensitive data | "Specific" data includes health, biometric, genetic, criminal record, children's and personal financial data | Special categories in Art. 9; financial data is not one of them |
| Breach notice | Written notice within 3 × 24 hours to the people affected and the authority (Art. 46) | Authority within 72 hours of becoming aware unless risk is unlikely; people when risk is high (Art. 33, 34) |
| Rights | Access, correction, deletion, withdrawal of consent and more | Access, rectification, erasure, portability, objection |

An implementing regulation, reported as PP 33/2026 and in force from January 2027, and the state of the supervisory body must be checked at the official source.

**Deletion that works.** Cover primary tables, search indexes, caches, files, analytics, logs, processors and exports. State how long backups keep the data and reapply deletions after a restore. Keep proof of the request without the deleted content.

**Anonymous or pseudonymous.** Hashing an email or phone number is pseudonymous and still personal data. Test re-identification through rare combinations before calling a set anonymous.

**Audit trail.** Who, what record, when, why and result. Append-only, with restricted reading. Do not copy the personal values into it.

**Licences.** Read the licence of the exact version, including bundled assets, fonts, models and data.

| Licence | When you distribute |
|:---|:---|
| MIT, BSD, ISC | Keep the copyright and licence text |
| Apache-2.0 | Also keep NOTICE, state changes; includes a patent grant |
| MPL-2.0 | Publish changes to the covered files |
| LGPL | Let users replace the library; publish changes to it |
| GPL | The combined work is offered under GPL with source |
| AGPL | Like GPL, also when users reach a modified version over a network |
| No licence, "non-commercial" | No permission for commercial reuse; ask or replace |

GPLv2-only and Apache-2.0 code cannot be combined. Generate a third-party notice file from the lockfile and check it in the release bundle.
