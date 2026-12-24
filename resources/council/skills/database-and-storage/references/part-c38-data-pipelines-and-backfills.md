## C38. Data pipelines and backfills

Use batch until a named decision needs fresher data. Streaming adds ordering, late events and permanent operation.

**Contract at the source.** Owner, schema, key, event time, expected volume, freshness, meaning of null and deletion. Reject or quarantine what breaks it, with a count, and never drop rows silently.

**Idempotent by design.** A rerun of the same window gives the same table. Overwrite a partition or upsert on a stable key; do not append blindly. Store the watermark in the same transaction as the data. Keep raw input unchanged so a fixed transformation can be replayed.

**CDC.** Reading the database log catches deletes and intermediate changes that polling by `updated_at` misses. Take a consistent snapshot, then apply changes from its position. Expect duplicates and order by log position. Watch the replication slot: a stopped consumer can fill the source disk.

**Event time.** Record event and processing time separately. State how late data is accepted and what happens to a closed window.

**Schema evolution.** Add optional fields, keep old names during overlap, and version a breaking change. Test the new reader on old data.

**Quality checks before publishing:** row count against source, unique key, required values, accepted range, referential match, freshness, and one total reconciled to the owner's own report. Publish by switching a view or partition, so readers never see half a load.

**Backfill.** Dry-run one small window and compare it. Run bounded batches with a resumable cursor, separate from the daily job, at a rate the source tolerates. Suppress emails, webhooks and other effects. Keep the previous version until totals match.

**Report:** window, rows in, out and rejected, checks passed, reconciliation and rollback.
