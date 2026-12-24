## C8. API contracts and resilient services

**Contract first.** Write the resource, operation, input, output, errors, permission and limits before the handler. REST with OpenAPI suits public and simple clients. GraphQL suits varied reads and needs depth and cost limits. gRPC suits internal typed calls. Generate types from the contract and test the server against it. Use one error shape with a stable machine code, a safe message and a request ID ([RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) defines one).

**Pagination.** Use an opaque cursor over a unique, indexed order such as `(created_at, id)`. Cap the page size on the server. Offset is fine for small, stable lists.

**Idempotency.** For a create or payment, accept a client key. Store key, caller, request hash and result in the same transaction as the effect, behind a unique constraint. Same key and same body returns the stored result; same key with another body is a conflict. State how long keys live.

**Limits.** Limit by account or key as well as address, and price expensive operations higher. Return 429 with `Retry-After`. Bound body size, page size, query time and concurrency.

**Calls to other services.**
1. Set a timeout shorter than the caller's own deadline.
2. Retry only safe or idempotent work, on timeouts, 429 and selected 5xx. Use exponential backoff with full jitter, honor `Retry-After`, and cap attempts. Retry at one layer only.
3. Open a circuit breaker on sustained failures and probe with a few requests before closing it.
4. Isolate pools so one slow dependency cannot use every worker.
5. Define a fallback per operation: cached data labelled with its age, a queued job, or an honest error. Never report success for an unfinished write.

**Routing between providers.** Keep one internal interface. Check that a fallback supports the same capability, region and data policy before sending anything to it. Record which provider answered.

**Change without breaking.** Add optional fields; do not rename, retype or tighten. Clients ignore unknown fields. For a breaking change, run both versions, measure remaining callers, announce a date, then remove. Webhooks carry a signature, timestamp, event ID and tolerate duplicates and reordering.

**Work that outlives a request.** Return 202 with a status URL. Commit the job with the data change (outbox) so neither exists alone. Workers must tolerate a second delivery and send exhausted jobs to a visible dead-letter list.

**Prove it:** success, invalid input, wrong owner, duplicate request, timeout after the write, dependency down, and an old client against the new server.
