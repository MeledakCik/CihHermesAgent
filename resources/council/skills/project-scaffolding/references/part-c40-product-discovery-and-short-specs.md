## C40. Product discovery and short specs

A spec exists to prevent building the wrong thing. One or two pages are enough.

1. **Problem.** Who has it, in which situation, how often, what do they do today, and what is the evidence? Separate what people did from what they said they would do.
2. **Outcome.** One main measure with current value, target and date, plus one guard measure that must not get worse.
3. **Scope.** The smallest version that lets one person finish the main task. List non-goals explicitly.
4. **Behavior.** Main path, empty, error, permission, offline and undo. Give examples with real-looking data rather than adjectives.
5. **Risks.** The assumption that would sink the idea, and the cheapest way to test it before building.
6. **Definition of done.** Observable checks: a user can do X, Y is recorded, Z is measured, rollback was tried.

**Cut scope** by asking for each item: does the main task fail without it? Can a manual step cover the first ten users? Is it reversible later? Accounts, roles, settings, dashboards and integrations usually wait.

**Prioritize.** MoSCoW for one release, with "must" limited to what makes the release useless if absent. RICE for a backlog: reach × impact × confidence ÷ effort.

*Example:* reminder: 800 × 2 × 0.8 ÷ 2 = 640. Theme editor: 2,000 × 0.5 × 0.5 ÷ 4 = 125. The reminder goes first. The inputs are estimates, so when two scores are close, choose the one that teaches more.

Ask the owner only for decisions that change the build. Write other assumptions down and continue. After release compare the measure with the target and decide: continue, change or remove.
