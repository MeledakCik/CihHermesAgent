## C33. Refactoring and legacy code

Refactoring changes structure and keeps behavior. If behavior must change too, do it in a separate commit.

**Before the first edit.** Name the pain in one sentence (slow to change, repeated bug, blocked upgrade) and the smallest change that relieves it. Read callers, configuration, reflection, serialized names and public exports. History (`git log -p`, `git blame`) explains odd code better than guessing.

**Characterization tests.** Record what the code does today, including behavior that looks wrong. Pick inputs from real calls and edge cases, assert outputs and side effects, and freeze time, randomness and network at the boundary. A suspected bug gets a note and a separate decision. Check that the test can fail by breaking the code once.

**Step size.** One move at a time: rename, extract, inline, move, change signature. Run the tests after each, commit when green. If a step stays red for long, revert and take a smaller one.

| Situation | Approach |
|:---|:---|
| God module | List its reasons to change. Extract the cluster with the fewest outside links first. Keep a thin facade until callers move |
| Replace a whole subsystem | Strangler fig: put a seam in front, route one slice to the new code, compare, widen, delete the old slice |
| Circular dependency | Draw the cycle. Move the shared type down, invert one edge through an interface, or merge modules that always change together |
| Risky rewrite of a pure function | Run old and new on the same recorded inputs and report differences. Never run side effects twice |
| Dead code | Static search plus dynamic lookups, exports, templates, scheduled jobs and production logs. Remove in its own commit |

**Codemods.** Use an AST tool (jscodeshift or ts-morph, libCST, Roslyn, OpenRewrite) once a pattern repeats many times. Try it on a few files, review the diff, then run the rest. Make it idempotent and list what it skipped. Keep formatting changes in another commit.

**Stop** when the named pain is gone. Do not modernize neighbors on the way.

**Report:** behavior covered by tests, structure before and after, commands run, code left untouched and anything whose behavior could not be confirmed.
