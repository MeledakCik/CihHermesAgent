## C10. Runtime debugging and observability

Do not propose a fix until evidence identifies the cause.

**Investigate.**
1. Read the complete error and the first failing event. Record version, environment, time and request ID.
2. Reproduce with the smallest steps. If it will not reproduce, add evidence at the boundaries instead of guessing.
3. Check what changed: commits, dependencies, configuration, data shape and traffic.
4. Trace the bad value backwards to where it was created. Compare with a similar path that works.
5. Write one hypothesis: "X causes this because Y; if so, Z will happen." Run the cheapest test that could disprove it. Change one thing at a time and undo failed attempts.
6. Fix the source. Add a test that fails before and passes after, then run related checks.

After three failed fixes, stop and question the design with the owner. In production, first reduce harm with a rollback or flag, and preserve evidence.

**Performance.** Measure a representative case, repeat it, and compare medians and p95. Decide whether time goes to CPU, waiting, database, network or rendering. Use a CPU profile or flame graph for busy time and a trace for waiting. Optimize the largest measured share.

**Memory leak.** Warm up, run the same action many times, force collection where the tool allows, and compare heap snapshots. Follow the retaining path. Common owners are listeners, timers, unbounded maps and closures. A sawtooth that returns to its base is normal.

**Race condition.** List shared state and every interleaving between read and write. Force the order with barriers, a fake clock or injected delay. Fix with ownership, an atomic update, a constraint or a lock. A sleep only hides it. Ignore stale responses with a request number or cancellation.

**Logs, metrics, traces.** Log structured events with time, level, event name, request or trace ID and safe context. Never log passwords, tokens, cookies or message bodies. Watch rate, errors, duration and saturation. Alert on user harm and link the next action. With OpenTelemetry, propagate context over HTTP and queues, name spans by low-cardinality route, record errors, and keep user IDs out of metric labels.

**Postmortem (blameless).**

| Part | Content |
|:---|:---|
| Impact | who, what, from when to when |
| Timeline | detection, decisions, mitigation, recovery |
| Cause | trigger, underlying cause, why it was not caught |
| Went well / badly | facts |
| Actions | owner, date, check that proves it is done |

Claim "fixed" only after running the original case now and reading the result. Investigation steps adapted from obra/superpowers (MIT, © 2025 Jesse Vincent). Reference: [OpenTelemetry](https://opentelemetry.io/docs/concepts/signals/)
