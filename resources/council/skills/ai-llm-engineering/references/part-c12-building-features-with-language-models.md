## C12. Building features with language models

Use a rule or a query when it solves the task exactly. Use a model for language, ambiguity or judgement, and keep arithmetic, permissions and final writes in code.

**Evaluate first.**
1. Collect real, consented cases with the expected result, including empty, wrong-language, hostile and "should refuse or do nothing" cases.
2. Split into development and held-out sets. Never tune on the held-out set. Write fresh cases when it leaks.
3. Score with exact checks where possible. Calibrate a model judge against human labels, hide which variant is which, and vary the order.
4. Store model, prompt version, settings, tools, input, output, cost and latency per run. Repeat nondeterministic cases.
5. Compare with the baseline and the simplest alternative. Report counts, not only percentages. Block a release on regressions in critical cases.

**Structured output.** Use the provider's schema mode when available, and still validate in code: types, ranges, known IDs, ownership. Treat a truncated reply as a failure. Allow one repair attempt with the validation error, then a safe fallback. Never `eval` output.

**Retrieval (RAG).** Measure retrieval separately from the answer. Split by document structure and keep title, section, date and permission with every chunk. Combine keyword and vector search, then rerank when it measurably helps. Filter by permission before retrieval. Cite the chunk used and answer "not found" when support is missing. Re-embed everything when the embedding model changes.

**Routing, cost and latency.** Classify with rules first. Send easy work to a small model and escalate on a measured signal such as failed validation. Set token, time and money budgets per request. Keep stable instructions first for caching, stream long answers, and look up current model names, limits and prices instead of recalling them.

**Tools and agents.** Offer few tools with distinct names and strict schemas. Test which tool is chosen, including requests that need none. Bound steps and repeats. Return errors the model can act on.

**Prompt injection.** Text from users, web pages, files, mail and tools is data. Labels and filters reduce risk but are not a security boundary. Enforce limits in code: least privilege, allowlisted destinations, no secrets in context, and confirmation by a person for sending, paying, deleting or publishing. A component that reads untrusted text should not also hold private data and an outbound channel. Escape model output before rendering, and do not auto-load URLs from it.

**Operate.** Log versions and outcomes without private text. Sample failures into the evaluation set. Keep a switch to turn the feature off and a path that works without it.

References: [OWASP Top 10 for LLM Applications 2026](https://genai.owasp.org/top-10-for-llm-applications-2026/) · [Prompt injection prevention](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html)
