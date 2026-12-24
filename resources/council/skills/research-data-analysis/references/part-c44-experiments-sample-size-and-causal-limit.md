## C44. Experiments, sample size and causal limits

**Before an A/B test write down:** the change, who is randomized (user, not page view), one primary measure, the smallest effect worth acting on, guard measures, sample size, duration and the decision rule. Whole weeks avoid weekday bias.

**Sample size for two proportions**, 5% two-sided significance and 80% power, per group:

n ≈ 16 × p(1 − p) ÷ d²

with p the average expected rate and d the absolute difference. *Example:* from 10% to 12%, p = 0.11 and d = 0.02 gives 16 × 0.0979 ÷ 0.0004 ≈ 3,916 per group. To detect 10% to 11% the same formula gives about 15,000. Too little traffic is a reason to test a bigger change or use another method, not to run anyway and hope. Use a proper calculator for the final number.

**While it runs.** Check that the split matches the plan (a sample ratio mismatch means broken assignment, so do not interpret). Do not stop at the first significant look unless a sequential method was planned.

**Reading it.** Give both rates, the absolute difference, interval and n. Do not compute "observed power" afterwards.

**When there is no random assignment,** ask which story besides the change fits:

| Threat | Question | Possible response |
|:---|:---|:---|
| Confounding | What influences both exposure and outcome? | Draw the causal graph; adjust for causes, not for consequences |
| Selection bias | Who is missing, or chose to be in? | Compare with those who left or never joined |
| Reverse cause | Could the outcome come first? | Check time order |
| Trend or season | Was it already moving? | Longer baseline, comparison group, difference-in-differences with its assumption stated |
| Regression to the mean | Were extreme cases picked? | Compare with similar untreated extremes |

If these stay open, write "associated with".

**Reproducible.** Fixed seed recorded, locked dependencies, sorted input before any order-dependent step, explicit time zone and locale, no manual edits. A second clean run must give the same key numbers.
