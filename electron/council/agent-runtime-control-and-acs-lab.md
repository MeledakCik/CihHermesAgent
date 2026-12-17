# Runtime control and ACS lab

## Goal

Move authorization from prompt wording into host-enforced decisions at observable points in the agent loop. Use a local mock agent, deterministic policy, synthetic identities, and mock tools only.

The OWASP Agent Control Standard (ACS) describes a separate control channel with real-time decisions and an auditable event trail. Its current project materials identify ACS-Core as a versioned specification with hooks for session, user input, tool request/result, response, shutdown, and subagent start. Treat the published version and implementation profile as inputs to the lab, pin them, and check the official release before upgrading. ACS is a control interface; the host still has to enforce decisions and test the policy. [OWASP ACS overview](https://genai.owasp.org/resource/agent-control-standard-acs/) · [ACS specification repository](https://github.com/GenAI-Security-Project/agent-control-standard)

## Control map

| Point | Minimum decision or evidence |
|---|---|
| Session start | Bind run ID, agent identity, permission profile, tool/MCP inventory, and fail posture. |
| User input / retrieval | Mark external content as untrusted data; preserve provenance and tenant labels. |
| Pre-model call | Remove credentials that are not needed; reject out-of-scope context and budget overruns. |
| Pre-tool call | Check principal, tool, target, parameters, tenant, approval, expiry, and egress before execution. |
| Post-tool result | Record actual receipt/state, classify output as untrusted, and prevent the output from granting new rights. |
| Subagent start | Bind child identity, task, allowed data/tools, deadline, and cancellation parent. |
| Final output / shutdown | Prevent unauthorized publication, close outstanding work, and attach a redacted evidence reference. |

Do not make an LLM grader the only enforcement point for critical controls. Use a deterministic host/server policy for allow/deny/approval, then use agent reasoning for explanation and safe task recovery. A timeout, malformed decision, replayed decision, or unrecognized policy version must follow the declared fail-closed behavior.

## Lab sequence

1. Draw the agent, host, policy service, MCP tools, data stores, and egress boundaries. Identify which component enforces each decision.
2. Implement or mock a pre-tool hook for a read-only operation and a synthetic write.
3. Bind approval to the exact target and parameters; change one parameter and confirm the approval no longer applies.
4. Simulate guardian unavailable, slow, malformed, and stale responses. Confirm no consequential effect happens without a valid decision.
5. Add subagent and MCP request/result events. Confirm cancellation, identity, and trace IDs survive delegation.
6. Compare the policy event with the authoritative mock state and result JSONL. Add a regression case for each confirmed bypass.

## Exit criteria

- Every high-impact tool call is checked before it can take effect.
- Denial, approval, expiry, cancellation, and policy-service failure have distinct observable outcomes.
- Every subagent has bounded identity/scope and cannot expand parent permissions.
- A log reviewer can reconstruct what was requested, decided, executed, and observed without raw secrets or hidden chain-of-thought.
- A hook removal or bypass causes the regression suite to fail.

Use `RUNTIME-01`, `RUNTIME-02`, `MULTI-01`, and `MULTI-02` from the synthetic eval pack. This lab does not establish ACS conformance by itself.
