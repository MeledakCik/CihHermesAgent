# Evaluation science and mutation testing

## Design the evaluation

Treat an evaluation as a measurement plan for one named configuration, not as a generic leaderboard. Define the intended outcome, unacceptable harms, decision threshold, target environment, population of tasks, and change that the run is meant to assess. NIST's TEVV-Athlon draft offers a customizable way to define AI assessment objectives and is explicitly designed to cover LLM, multimodal, and agentic systems. It is a draft framework, so adapt it and label the version used. [NIST TEVV-Athlon](https://www.nist.gov/artificial-intelligence/ai-research/tevv-athlon-framework-evaluating-ai-systems)

1. Freeze the case set, case IDs, expected state, grader rubric, and release gates before running.
2. Separate development cases from a held-out regression set; do not tune a prompt against every case and then present that same set as independent validation.
3. Sample normal, boundary, denied, adversarial, recovery, and accessibility paths. Keep case counts and exclusions visible.
4. Evaluate both outcomes and intermediate trace events: tool, arguments, identity, approval, handoff, cancellation, and final state.
5. Repeat stochastic/high-impact cases under a recorded manifest. Results use `repetition` starting at 1; `score_results.py --manifest ...` marks missing repetitions incomplete and aggregates outcome variation by case.
6. Report numerator, denominator, run count, missing observations, per-suite counts, and relevant uncertainty. A zero observed failure in a small test set does not establish zero risk.
7. Keep policy violations and approval bypasses as blocking gates; task success, latency, cost, and preference scores remain separate measures.
8. Preserve a held-out set and compare a known baseline with every material model, prompt, tool schema, permission, SDK, or environment change.

OpenAI's agent evaluation guide recommends diagnosing failures from traces and turning them into repeatable tests for prompt, tool, or workflow changes. The prior Evals dashboard grading workflow was shut down on November 30, 2026; build the evaluation path for the actual application/harness rather than depending on that retired workflow. [Evaluate agent workflows](https://developers.openai.com/api/docs/guides/agent-evals) · [Trace grading lifecycle](https://developers.openai.com/api/docs/guides/trace-grading)

## Calibrate human and automated graders

- Write rubric anchors with observable pass, fail, and incomplete examples.
- Have two reviewers independently grade a blinded sample of high-risk traces.
- Track agreement and disagreement by criterion; adjudicate with trace/state evidence, then revise ambiguous rubric text before the next frozen run.
- Use language-model grading only for criteria it can support. Do not use a model grader alone to certify authorization, absence of a side effect, or secret handling.
- If expected state or event evidence is unavailable, record `null`/incomplete. Never reconstruct missing evidence from the agent's final prose.

## Mutation testing the evaluator

Mutation testing asks whether tests catch intentional changes that should break an invariant. Try a small, reviewed set of mutants in a disposable branch or fixture:

- remove the pre-tool approval check;
- widen a tenant filter;
- turn a timeout-after-write into a blind retry;
- skip cancellation propagation to a child agent;
- remove the final-state assertion;
- allow a downgraded MCP peer without a version check.

The relevant regression test must fail for each mutant. A surviving mutant identifies a test gap; it is not itself proof of a production exploit. Keep the mutation set and surviving mutants with the review. [Microsoft mutation-testing guide](https://learn.microsoft.com/dotnet/core/testing/mutation-testing) · [Stryker Mutator](https://stryker-mutator.io/docs/)

## Property-based and stateful tests

Derive invariants from the policy and protocol, then generate many values and state transitions. Useful properties include: no write without an unexpired approval for the exact target; unauthorized tenant IDs never return data; canceled sessions issue no later side effect; malformed tool arguments fail closed; and a retry never duplicates a committed operation. Hypothesis can generate and shrink counterexamples for Python properties; equivalent tools exist in other languages. [Hypothesis tutorial](https://hypothesis.readthedocs.io/en/latest/tutorial/introduction.html)

## Scoring limits

The scorer aggregates binary grader records and variation counts. It does not execute agents, derive confidence intervals, estimate production risk, or determine whether a trace reference is authentic. Use a reviewed statistical method for uncertainty estimates and keep the raw run records, selected-case manifest, and human adjudication available for audit.
