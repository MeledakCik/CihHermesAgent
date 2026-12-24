## C46. Keeping project memory correct

**When a note is no longer trusted.** Recheck it against the source when the file's digest changed, the file moved or vanished, a named symbol or test no longer exists, a dependency or schema version it relies on changed, or the work is on another branch. Then refresh it with new evidence, or forget it. Do not leave two notes that disagree.

**Branches.** The local store belongs to one worktree, but switching branches inside that worktree does not switch the notes. Put a fact true on one branch only under a key with the branch, such as `payments-v2/retry-key`, and record the commit. After a merge verify it on the main branch, save it under the plain key and forget the branch key. After an abandoned branch, forget it.

**Modules.** Prefix keys with the module: `billing/invoice-retry`. In a monorepo the same word can mean different things in two packages.

**Size.** Keep a note to a few lines: the fact, where it is proven, when it was checked. Aim for tens of notes, not hundreds. If recall returns a long page, merge related notes, and drop anything a quick search of the code answers.

| Save | Do not save |
|:---|:---|
| Why an odd choice was made | What the code plainly says |
| Entry point of a flow that took long to find | File lists and directory trees |
| A trap that cost time, with its test | Progress of today's task |
| A decision by the owner, with date | Secrets, customer data, logs |

A note is a pointer with evidence. When the note and the code disagree, the code wins.
