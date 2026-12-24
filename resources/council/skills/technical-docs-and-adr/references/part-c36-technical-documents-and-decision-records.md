## C36. Technical documents and decision records

Write for one reader with one job. Decide the type before the outline.

| Type | Reader's question | Minimum content |
|:---|:---|:---|
| ADR | Why is it like this? | Status, date, context, decision, options rejected with reasons, consequences, trigger for revisiting |
| RFC | Should we do this, and how? | Problem with evidence, goals and non-goals, proposal, alternatives, risks, rollout and rollback, open questions, decider and date |
| Runbook | It is broken at 3 a.m., what now? | Symptom, impact, check, step with expected output, rollback, when to escalate |
| Onboarding | How do I make my first change? | Prerequisites, one setup command, one real task, map of the code, who to ask |
| Reference | What exactly does this accept? | Generated from code or schema where possible |

**ADR rules.** One decision per file, numbered, about a page. Never rewrite an accepted record; add a new one that supersedes it and link both ways. Record a decision when reversing it would be expensive or when people keep asking.

**Diagrams.** Choose the C4 level the reader needs: context, container or component. One question per diagram. Label every arrow with what flows and how. Give a legend and a date. Mermaid lives beside the code and can be reviewed:

```mermaid
flowchart LR
  user[Cashier] -->|HTTPS| api[Order API]
  api -->|SQL| db[(Orders)]
  api -->|event: order.paid| queue[[Queue]]
```

**Keep it true.** Trace each statement to code, configuration or a decision. Run every command from a clean checkout before publishing. Store the document with the code it describes and change both in one review. Give each an owner and a check date, and delete what is wrong; a stale runbook is worse than none.

**Style.** Answer first. Exact names, paths and commands. Mark placeholders. Say what is unknown. No secrets, internal customer data or real tokens in examples.
