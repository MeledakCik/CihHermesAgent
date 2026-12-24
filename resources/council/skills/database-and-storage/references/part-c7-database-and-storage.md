## C7. Database and storage

Start from the queries and their volumes. A schema is good when the frequent reads and the risky writes are both simple.

**Schema.** Normalize to one fact in one place, then denormalize a measured hot read and name who keeps the copy correct. Let the database enforce truth: primary keys, foreign keys, `NOT NULL`, `CHECK`, unique constraints. Store money as integer minor units or decimal, time as UTC with zone, and tenant ID on every tenant-owned row. Soft delete needs a matching partial unique index.

**Indexes.** Read the plan (`EXPLAIN (ANALYZE, BUFFERS)` in PostgreSQL, `EXPLAIN QUERY PLAN` in SQLite) before and after. `ANALYZE` executes the statement, so wrap a write in a transaction and roll back. In a composite index put equality columns first, then the range or sort column. A covering index (`INCLUDE` in PostgreSQL) helps a hot read that needs few columns. Every index costs writes, so drop unused ones after checking replicas and rare jobs.

**N+1.** Count queries per request in a test. Replace a loop of lookups with a join, `WHERE id IN (...)` in bounded batches, or a request-scoped loader. Page with a stable unique order.

**Zero-downtime migration: expand, move, contract.**
1. Add the new column or table in a form old code ignores.
2. Deploy code that writes both and still reads the old one.
3. Backfill in small committed batches with a resumable cursor. Watch lock waits and replica lag.
4. Compare counts and checksums, then switch reads.
5. Remove the old shape in a later release, after the rollback window.

Set a short lock timeout for DDL. In PostgreSQL use `CREATE INDEX CONCURRENTLY`; it cannot run inside a transaction and a failure leaves an `INVALID` index that must be dropped and rebuilt. Add a large constraint as `NOT VALID`, then validate it separately. Never edit a migration that was already released.

**Cache (Redis, Upstash, memory).** Say what is cached, its key, owner, TTL and the staleness users may see. Include tenant and permission scope in the key. Prefer cache-aside with delete on write. Add jitter to TTLs and let one caller refresh a hot key. The product must still be correct when the cache is empty. Never cache a private response under a shared key.

**Transactions.** Keep them short and make no network call inside. Prevent lost updates with a conditional update, a version column or a row lock. Retry serialization failures as a whole transaction, with a limit.

**Backup.** A backup counts only after a restore. Agree on acceptable data loss (RPO) and recovery time (RTO). Restore into an isolated database, check row counts, constraints and one real user flow, and record the duration. Keep a copy outside the main account, encrypted, with its key stored elsewhere.

**Report:** the changed schema or query, plan before and after on realistic data, lock and rollback risk, and what was only reasoned about. Destructive statements and production changes need the owner's explicit approval.

Primary references: [PostgreSQL CREATE INDEX](https://www.postgresql.org/docs/current/sql-createindex.html) · [PostgreSQL ALTER TABLE](https://www.postgresql.org/docs/current/sql-altertable.html)
