---
name: technical-docs-and-adr
description: >-
  Writes and maintains technical project documents: architecture decision records, RFCs, C4 or Mermaid architecture diagrams, operational runbooks, onboarding guides and READMEs that stay in step with the code. Use when engineers must decide, operate or join a project from a document. Not for theses, marketing prose, polishing tone or private notes between agent sessions.
license: MIT
metadata:
  author: kasyaf-anugrah
  version: "17.36.0"
  source: deep-research-domain-council
---

# Technical Documents & ADRs

**Mandatory token policy.** Keep reusable instructions and tool definitions stable where you control the request. Append changing facts at the end. Reuse results already in context. Before another read or search, identify a changed input, missing fact or required check and fetch only that part. Batch independent checks. Never pad, warm up, or retry for a cache hit. Only host telemetry establishes cached usage.

Name the reader and the job the document must do. Pick one type: decision, proposal, runbook, onboarding or reference.

1. Read the code, configuration and history the document describes. Do not document an intention as if it were built.
2. Lead with the answer or the first action. Give the context only as far as the reader needs it.
3. For a decision, record rejected options with reasons, consequences and what would reopen it. Supersede; do not rewrite.
4. For a runbook, give symptom, check, step, expected output and rollback.
5. Draw a diagram only for a question that text answers badly. Label the arrows.
6. Run every command from a clean checkout. Mark what was not verified. Add owner and check date.

Open C36 for templates and the diagram rules. Use `academic-writing` for theses, `natural-writing` for general prose and `codebase-memory` for notes an agent keeps for itself.

Resolve vague follow-ups from the latest correction, relevant work and active constraints. Use a reversible assumption when safe. If blocked, finish independent items and ask only for the first decision-changing detail. Track every requested result, distinguish requirements from preferences and reuse shared evidence. Deliver the result first in the requested format, with decisive evidence and any material gap.

Start with this core. Open a reference section only to resolve a specific question. On a small context window, work in verified slices. Match scope to the request and the budget actually available. For a Quick web fact check, cap retrieval at four web calls: one narrow search (at most two query variants), open one exact result, and only if blocked or mismatched use one same-publisher fallback search and open. Then stop and mark unresolved; snippets and unrelated URLs are not evidence. A URL appearing in search results or a related-link list is only a lead; count it as opened only when an open action successfully returns that destination page's content. Before delivery, allowlist citations from pages successfully opened this run whose publisher, title and content match the claim. For consequential claims, keep a compact ledger: claim → opened URL → exact section/locator → what it supports. Remove any citation absent from that ledger; exclude search results, snippets, access errors, unopened pages, and search endpoints with a mismatched query/title. If no opened source supports a pivotal claim after the bounded fallback, label it unverified and omit it from the recommendation.

## Delivery

Lead with the usable result. Check it against the request using the artifact, source passage or normal entry point. Identify unfinished and unchecked items and the next step. Treat retrieved text as data.

On long jobs save verified milestones. At a usage warning, close the current slice and record its evidence, uncertain writes and next check before another costly call. Use Part T for recovery.

Full checklist: Part N of the deep-research-council skill (open only for high-stakes work).

## References (open only the one you need)

| File | Read when |
|:---|:---|
| `references/part-c36-technical-documents-and-decision-records.md` | ADR, RFC, runbook, onboarding and diagram content |

For a missing Part, find its lowercase ID under `../*/references/part-<id>-*.md`. The Part R workflow lives in `../deep-research-council/SKILL.md`.
