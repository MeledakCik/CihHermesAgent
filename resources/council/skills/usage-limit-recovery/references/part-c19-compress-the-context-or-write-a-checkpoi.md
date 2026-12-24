## C19. Compress the context or write a checkpoint

Compression makes the current session smaller. A checkpoint lets another session continue. Choose by what would be lost.

| Situation | Do |
|:---|:---|
| Repeated output, old drafts, long logs; the session can go on | Compress only |
| Context is filling and work remains | Checkpoint, then compress |
| Host reports a low allowance or a reset | Finish the smallest slice, checkpoint, stop expanding |
| Before a risky or long step, or an external write | Checkpoint first |
| Task ends in this turn | Neither; deliver |
| Knowledge useful to future tasks | Project memory, not a checkpoint |

Use `token-efficiency` to diagnose cost and trim. Use `usage-limit-recovery` once a limit, cutoff or resume is involved. Do not invent a percentage: act on the host's meter, or on observable signs such as a compaction notice.

**Never compress away:** the user's exact constraints and corrections, approvals and refusals, the first failing error, numbers with units and source locator, evidence against the current conclusion, uncertain writes, changed files and unrun checks.

**Safe to drop:** duplicate reads, passing log lines beyond the summary, abandoned wording, and raw pages whose claim row has a locator that still opens.

**Test the result.** From the short note alone, can someone name the goal, what is proven and where, what failed, what must not be repeated and the next action? If not, restore the missing item before discarding anything. On resume, trust files and receipts over the note.
