## C16. Contract, load and property-based tests

**Contract tests.** Use them where two parts deploy separately. The consumer states only the fields it uses; the provider verifies against real handlers with prepared states. Check errors, optional and unknown fields as well as success. Verify the versions actually deployed together before release. A schema comparison finds shape changes; it does not prove behavior.

**Load tests (k6 or the project's tool).** Get permission and use an isolated target with test accounts and stubbed payments, mail and SMS. State the question first.

| Kind | Question |
|:---|:---|
| Smoke | Does the script work? |
| Load | Does expected peak meet the target? |
| Stress | Where and how does it fail? |
| Spike | Does it recover from a sudden jump? |
| Soak | Does it degrade over hours? |

Model arrivals per second for public traffic; a fixed number of virtual users slows down with the server and hides the problem. Set thresholds such as error rate below 1% and p95 below the agreed limit. Discard warm-up and check that the load generator is not the bottleneck.

**Reading p95 and p99.** p95 of 400 ms means 5% took longer. A page with 20 such calls will often meet a slow one. Never average percentiles from several machines; merge histograms. p99 needs many samples: 200 requests leave two above it. Read latency next to throughput, errors and saturation, and separate successful from failed requests.

**Property-based tests.** Suited to parsers, encoders, money, sorting, permissions and merges. Useful properties: decode(encode(x)) equals x; repeating gives the same result; order does not matter; total is preserved; a slower reference agrees; no input crashes. Generate realistic edges: empty, Unicode, huge, duplicated. Save the shrunken failure as a normal test and record the seed.

**Fuzzing.** Feed parsers, decoders, token readers and file importers with a corpus of valid samples. Set time and memory limits and use sanitizers for native code. Assert safe rejection, not only the absence of a crash. For authentication, assert that altered tokens never pass. For cryptography, also use published test vectors, because random input rarely finds a wrong algorithm. Run a short job per change and a longer scheduled one.

Report target, environment, data size, duration, seed and the first unmet limit.
