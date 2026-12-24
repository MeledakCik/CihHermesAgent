## C50. Quality rails that run by themselves

**One command each.** A new person runs `bootstrap` (check tool versions, install from the lockfile, create local configuration, prepare the database) and then `verify` (format check, lint, types, tests, build). CI calls the same `verify`, so there is no second definition. Both work twice in a row and on the platforms the team uses.

**Environment contract.** `.env.example` lists every variable with a safe example and a comment, and no real value. Validate at startup and name the missing key without printing its value. In CI compare the names used in code with the example file, so neither drifts.

**Hooks.** Pre-commit: only changed files, a few seconds, format plus lint plus secret scan. Slower checks go to pre-push or CI. Hooks are a convenience that can be skipped; CI is the gate.

**Dependencies.** Renovate or Dependabot groups small updates weekly, separates major versions and lets security updates through at once. Require green `verify`. Delay brand-new releases by a few days unless they fix a vulnerability. Pin CI actions to a commit.

**Licence and SBOM.** Put LICENSE at the root. Use `SPDX-License-Identifier` headers if the project wants per-file marking. Generate an SBOM (CycloneDX or SPDX) from the built artifact in the release job and store it with the artifact. Fail on licences the owner has not allowed.

**Prove the rails.** Before handing over, break each once on a scratch branch: bad format, type error, failing test, missing variable, fake secret. A rail that has never been seen failing is only assumed to work.

Leave out rails nobody will maintain. A small project needs `verify`, a lockfile, a secret scan and one CI job.
