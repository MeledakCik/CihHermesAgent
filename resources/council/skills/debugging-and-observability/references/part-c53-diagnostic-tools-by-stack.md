## C53. Diagnostic tools by stack

Check the installed version's help before using a flag. Profile a release-like build, on a copy or a single instance, since dumps contain user data.

| Stack | CPU | Memory | Concurrency and requests |
|:---|:---|:---|:---|
| Node.js, TypeScript | `node --cpu-prof`, `--inspect` with DevTools | `--heapsnapshot-near-heap-limit`, compare snapshots | `perf_hooks` event-loop delay; unhandled rejections |
| Browser | Performance panel, with CPU throttling | Memory panel, detached nodes | Network waterfall, long tasks |
| Python | `py-spy record`, `cProfile` | `tracemalloc` snapshots | `asyncio` debug mode, `py-spy dump` for a hang |
| C# .NET | `dotnet-trace`, `dotnet-counters` | `dotnet-gcdump`, `dotnet-dump` | Thread-pool starvation counters; sync-over-async |
| Rust, Tauri | `cargo flamegraph`, samply | heaptrack, DHAT | `tokio-console`, loom, Miri for unsafe code |
| Kotlin, Android | Perfetto, Android Studio profiler | LeakCanary, heap dump | StrictMode, coroutine debug probes, ANR traces |
| PostgreSQL | `EXPLAIN (ANALYZE, BUFFERS)`, `pg_stat_statements` | `pg_stat_activity`, temp files in logs | `pg_locks` with blocking PIDs |
| Windows app | Windows Performance Recorder | Handle and private-byte trend | Process Monitor for file and registry waits |

**Reading them.** Wide frames in a flame graph are time; height is only depth. A leak is growth that survives garbage collection after the same action repeated, so take three snapshots. High wait time with low CPU points to a lock, a pool or I/O. Source maps or symbols must match the exact build.

Source maps, heap dumps and traces can hold secrets. Store them privately and delete them when done.
