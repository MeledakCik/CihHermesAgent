## C13. Release engineering

A release is a known commit, built once, checked as the file users receive, with a tested way back.

**Git hygiene.** Keep commits small with one purpose and explain why in the message. Look at the diff before committing. Never commit secrets, local settings or build output. Do not rewrite shared history. A leaked key must be revoked; deleting the commit is not enough.

**Review checklist.** Does it do what was asked? Check wrong input, permission, concurrency, data migration, failure path, tests that would fail without the change, logs without private data, and compatibility with the previous version. Separate blocking problems from preferences. Verify a suggestion against the code before applying it.

**Version.** Semantic versioning: breaking change raises major, compatible feature minor, fix patch. Below 1.0.0 say what may break. Change the version in one source and generate the others: manifest, lockfile, plugin files, archive names, changelog. Fail the build when they differ.

**Changelog.** Read commits and diffs since the last tag. Group into New, Improved, Fixed, Needs attention. Write what a user can now do: "Chats no longer disappear when two devices save together", not "fix sync race". Leave out internal refactors. State known limits.

**Before release.**
1. Clean tree, correct branch, reproducible install from the lockfile.
2. Tests, type check, lint and secret scan pass on that commit.
3. Build the artifact once and promote the same file.
4. Unpack it: expected files, no `.env`, keys, source maps or test data unless intended, right version, checksum and signature.
5. Install over the previous version and fresh. Open it and run one real task. Check that user data survives.

**Rollback plan.** Name the trigger, who decides, the command and the expected time. Keep the previous artifact. Database changes must work with both versions (expand and contract). Prefer a staged rollout or flag, and watch errors before widening.

**Several targets from one source.** Generate every bundle from the source, never edit generated copies, list required files per target and test each archive separately.

Pushing, tagging, uploading and publishing are visible to others. Show the exact version, contents and notes, and get the owner's approval for each. Changelog method adapted from ComposioHQ/awesome-claude-skills (Apache-2.0).
