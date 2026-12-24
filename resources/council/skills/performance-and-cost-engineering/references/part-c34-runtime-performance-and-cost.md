## C34. Runtime performance and cost

Set the target first: which user action, which device or region, which percentile, and what it may cost. Measure the current value with the same method you will use afterwards.

**Find the largest part.** Break one slow request or page into time spent: network, server, database, rendering, waiting. Optimize the biggest part only. Amdahl's rule: making a 5% part free saves at most 5%.

| Area | Typical moves, in order |
|:---|:---|
| Bundle | Inspect the analyzer. Remove duplicates and unused locales, split by route, load heavy widgets on use, set a CI budget |
| Cold start | Fewer and smaller dependencies, lazy initialization, connection reuse, right memory size. Paying for warm instances comes last |
| Caching | Browser, then CDN or edge, then application, then database. Per layer: key, TTL, invalidation, who may see it. Never let a shared cache store a private response |
| Memory | Stream instead of loading whole files, bound every cache and queue, page results, release listeners |
| Hot code | Profile, then change the algorithm or the number of calls before micro-tuning |

**Unit economics.** Cost per 1,000 requests = (compute + database operations + storage growth + egress + third-party calls) for a period ÷ requests × 1,000. Use the bill or metered units, with price, region and date from the provider's current page.

*Example with invented prices:* 2 M requests a month, compute $18, database $25, egress 400 GB × $0.09 = $36, model calls $60. Total $139, so $0.0695 per 1,000. Egress and model calls are 69% of it, which makes image compression and response caching the first candidates.

Give low, expected and high volume. Name the step where a plan or tier changes. Add a budget alert and a hard cap where the provider has one; retries, loops and abuse are the usual surprises.

**Trade-offs.** State what a saving costs in latency, reliability or work. Do not remove backups, logs needed for security, or redundancy to improve a number.

**Report:** baseline, change, result with sample count and spread, cost effect per 1,000 requests, assumptions and the next largest part.
