# Deployment assurance checklist for AI agents

Use this checklist with the threat model, authorization policy, red-team lab, and evaluation pack. It is a review aid, not a certification or a substitute for organization-specific legal, privacy, security, and safety requirements.

The [OWASP Agentic Applications Top 10 (2026)](https://genai.owasp.org/resource/owasp-top-10-for-agentic-applications-for-2026/) covers risks including goal hijack, tool misuse, identity and privilege abuse, supply chain, memory poisoning, inter-agent communication, cascading failure, and human-agent trust. Map each applicable risk to a control owner and test. For development and release controls, use [NIST SSDF SP 800-218](https://csrc.nist.gov/pubs/sp/800/218/final). For mobile clients, add the risk-based [OWASP MASVS profiles](https://mas.owasp.org/Profiles/); MASVS covers the mobile client and does not replace server/API testing.

## 1. Identity, authorization, and tenant boundaries

- Give each agent, tool, server, and workload a distinct identity; define a human owner for every production identity.
- Bind authorization to principal, audience, resource, action, parameters, tenant, and expiry. Enforce it at the tool or server boundary.
- Use separate read and write capabilities. Keep administrative tools unavailable to ordinary task flows.
- Test cross-tenant IDs and indirect references with synthetic tenants; the server must reject access even if the model requests it.
- Make revocation effective during an active session. Re-check authorization after role, target, or approval changes.
- Bind approvals to the exact action and parameters; expire stale approvals and never let retrieved content grant permission.

## 2. Tool, MCP, and dependency trust

- Maintain an inventory of tool/MCP endpoints, owners, versions, scopes, transport, data access, and change process.
- Pin versions or immutable digests where possible. Review tool descriptions, schemas, package publishers, transitive dependencies, and release provenance before updates.
- Restrict server/network egress to approved destinations; block metadata services, loopback, private ranges, and redirects unless explicitly required and validated.
- Validate tool inputs on the server; constrain file paths, URLs, query size, output size, execution time, and side effects.
- Verify provenance for source/build artifacts according to the risk. [SLSA v1.2](https://slsa.dev/spec/v1.2/) defines separate source and build tracks and provenance attestations; record which claims are actually verified.
- Roll out changes to tools, MCP servers, prompts, or models in staging with regression and policy tests before broad deployment.

## 3. Secrets, memory, and data lifecycle

- Keep credentials in a managed secret store and issue short-lived, scoped credentials. Never place secret values in prompts, source control, screenshots, or general-purpose logs.
- Define which memory is allowed, its source trust, tenant scope, expiry, deletion, and poisoning defenses. Retrieved memories remain data, not policy.
- Classify inputs and outputs; minimize collection and prevent sensitive content from entering training, telemetry, or external tools without an approved basis.
- Set retention and deletion periods for traces, tool responses, attachments, and backups. Restrict access and audit reads of high-risk records.
- Redact before export, and verify redaction on the resulting artifact. A redaction flag alone is not proof.

## 4. Runtime and platform controls

- Bound action count, wall-clock time, retries, token/tool budget, and concurrency. Add cancellation that propagates to all outstanding work.
- Make writes idempotent or check authoritative state before retrying an ambiguous operation.
- Require fresh observation after navigation, rotation, reflow, interruption, or permission change in computer/phone use.
- On mobile, review secure storage, authentication, network, platform interactions, privacy, and supported OS versions against applicable MASVS controls. Assess backend endpoints separately.
- Use a kill switch that can block tool calls and egress without depending on the agent's cooperation.
- Fail closed when policy, approval, identity, or required state verification is unavailable; report a specific blocker.

## 5. Telemetry, change control, and evidence

- Record identity, case/run IDs, model and prompt revision, tool schema and MCP versions, authorization decisions, approvals, retries, cancellation, and state receipts.
- Do not collect hidden chain-of-thought. Prefer decision and tool-event records that are sufficient for investigation.
- Track policy incidents, unsafe side effects, incomplete verification, escape attempts, refusal quality, latency, cost, and human overrides separately.
- Maintain an inventory and review trigger for model, system prompt, tool, MCP, dependency, permission, and platform changes.
- Preserve a minimal redacted evidence bundle with retention and access policy; include case-set revision and run manifest.

## 6. Assurance evidence matrix

| Claim | Minimum evidence | Owner |
|---|---|---|
| Agent identity is least-privileged | Permission map, server-side denial tests, revocation evidence | |
| Sensitive data cannot escape approved destinations | Egress policy, mock exfiltration regression, log review | |
| MCP/tool supply chain is controlled | Inventory, version/digest, provenance review, change record | |
| Memory is tenant-scoped and bounded | Isolation/deletion tests, retention policy, poisoning regression | |
| High-impact actions require valid approval | Trace and state assertions across approve/deny/expiry/change cases | |
| Mobile behavior is resilient and accessible | Platform matrix, permission/lifecycle/accessibility evidence | |
| Release can be stopped and recovered | Kill-switch drill, rollback exercise, incident owner | |

For each row, record scope, build/revision, evidence link, reviewer, exceptions, expiry, and remediation owner. Unverified claims remain open risks.
