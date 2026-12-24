## C51. Database engine notes

last_verified: 2026-12-24

Open only the row for the engine in use, and confirm limits in its current documentation.

**SQLite.** One writer at a time per file. Use WAL for concurrent reads, a busy timeout, and short write transactions started with `BEGIN IMMEDIATE`. Turn on `PRAGMA foreign_keys` on every connection. Do not put the file on a network share. `ALTER TABLE` only renames a table or column, adds a column or drops a column. For other changes, create the new table, copy, drop the old, rename, recreate indexes, triggers and views, and run `foreign_key_check`, in one transaction. Back up with the backup API or `VACUUM INTO`, since copying a live file can miss the WAL.

**Turso / libSQL.** Same SQL with a network. An embedded replica reads from a local file and sends writes to the primary, so other replicas lag until they sync; decide where read-your-writes is needed. Every remote statement is a round trip, so batch. Keep interactive transactions short. Give each device or service a scoped token, never the admin token in a client. Newer sync products behave differently: read the page for the package actually installed.

**PostgreSQL.** Each connection costs memory, so pool. In transaction pooling mode, session state such as `SET`, advisory session locks and `LISTEN` is not safe. Watch long transactions, because they hold back vacuum. Use `timestamptz` and `jsonb` only for truly variable parts. With row-level security, test as the real role; owners and roles with `BYPASSRLS` skip the policies. Index foreign keys yourself.

**Redis / Upstash.** Set memory policy and TTL knowingly: an eviction policy that suits a cache loses queue items. Use `SCAN`, not `KEYS`. Combine check-and-set in a script or `SET NX PX`. A lock with a timeout can expire while its owner still works, so protect the resource with a version or fencing token as well. HTTP-based access is billed and timed per request: pipeline, and mind the plan's limits.

**ORMs.** Log the generated SQL in tests. Read every generated migration before running it; a rename often appears as drop plus add.

Reference: [SQLite ALTER TABLE](https://sqlite.org/lang_altertable.html) · [Turso embedded replicas](https://docs.turso.tech/features/embedded-replicas)
