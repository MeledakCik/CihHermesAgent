## Z2. Worktree memory

Use a short observation for a durable fact that would save another lookup. A good note names its evidence, such as “The worker retries invoices in send_invoice. The test_duplicate_delivery test checks the same key.” Separate a verified fact from a proposal, and use a decision record when the team needs shared history. Select an existing source file within the worktree, including uncommitted source. Sensitive values or raw user data do not belong in notes.

From the installed skill directory, replace `/path/to/project` with the target worktree's absolute path. `--path` is relative to that worktree. This example assumes the evidence file already exists.

```sh
python scripts/codebase_memory.py --repo "/path/to/project" remember invoice-retry --path src/invoices.py --note "send_invoice reuses the existing delivery key on retry. Verified against test_duplicate_delivery."
python scripts/codebase_memory.py --repo "/path/to/project" recall invoice-retry
python scripts/codebase_memory.py --repo "/path/to/project" forget invoice-retry
```

Recall without a key lists a small page of keys. Open the relevant source if the note's anchor changed, moved or disappeared, or another dependency could invalidate it. An unchanged digest establishes only that the referenced file has identical contents. A test named in a note still needs its own execution when the task requires verification. Saving the same key refreshes its evidence. Forgetting a key removes only that note. The database is private to the Git worktree's metadata directory and survives a new chat there. A new clone or separate worktree starts with its own store. Outside Git, use the project's existing notes convention or deliver a concise handoff identified with its source and verification date.
