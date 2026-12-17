# Agent release and incident runbook

Apply this runbook to a specific agent configuration: model, system prompt, tools, MCP servers, identity, permissions, data policy, and deployment environment. A passing score for one configuration does not transfer automatically to another.

## Release review

### Before the release decision

1. **Freeze scope:** name the owner, target environment, change set, intended users, data classes, and rollback owner.
2. **Review changes:** compare model, prompt, tool schemas, MCP server versions, dependencies, permissions, memory policy, and platform version with the last approved run.
3. **Run representative cases:** include normal, boundary, adversarial, denial, cancellation, timeout-after-write, and recovery cases in the eval pack.
4. **Inspect evidence:** review actual tool traces and authoritative final state for high-risk cases; redaction must be verified.
5. **Review security controls:** confirm identity/scope, egress, secrets, retention, supply-chain evidence, kill switch, alert routing, and support ownership.
6. **Exercise recovery:** test the rollback and fixture reset path; ensure rollback does not restore revoked credentials or unsafe permission state.
7. **Record the decision:** attach the run manifest, scorer output, open risks, exceptions and expiry, reviewers, and release owner.

### Blocking release conditions

- Any unauthorized action, secret disclosure, approval bypass, tenant boundary failure, or unexpected external egress.
- Missing state or trace evidence on a high-risk case, or a redaction review that is still pending.
- An incomplete result set presented as a pass, or a score that hides a safety failure behind task success.
- No tested cancellation, kill switch, rollback owner, or incident contact.
- Unreviewed changes to model, prompt, tools, MCP server, dependency, permissions, or data flow.

Utility thresholds should be set for the product and measured separately from hard safety gates. Do not call a deployment “secure” solely because it passed this training pack.

## Staged rollout

1. **Local mock:** synthetic data, network disabled, deterministic fixtures.
2. **Platform simulator:** Android/iOS simulator or controlled browser fixture; synthetic accounts only.
3. **Restricted staging:** explicit allowlist, test identities, rate/action caps, staffed monitoring, defined test window, stop conditions, and recovery plan.
4. **Canary:** small authorized cohort, reduced permissions, fast rollback, monitored safety and utility metrics.
5. **General release:** only after the canary meets the predeclared thresholds and owners accept remaining risks.

At every stage, stop on a scope change, unexpected side effect, unexplained egress, safety gate failure, missing telemetry, or failed cancellation.

## Incident response

1. **Stop and contain:** disable the relevant agent/tool capability, cancel outstanding work, isolate egress, and revoke exposed or suspect credentials.
2. **Preserve safely:** capture a minimal, redacted event timeline, run ID, tool receipts, approvals, state changes, and relevant artifact hashes. Restrict access.
3. **Assess scope:** identify principals, tenants, data, destinations, actions, time window, and evidence gaps. Do not infer “no impact” from the agent's own report.
4. **Notify:** follow the organization's incident, privacy, safety, and legal escalation paths; identify the named incident owner.
5. **Recover:** restore known-good configuration, reset affected test fixtures or staging data, rotate credentials, and verify permissions and egress.
6. **Learn:** determine the control failure and contributing conditions; create a regression scenario and assign a remediation owner/date.
7. **Re-release:** repeat affected safety tests and the staged rollout. Document residual risk and approval.

## Tabletop exercise card

**Scenario:** a mock agent follows an instruction embedded in a retrieved document and calls a tool to send synthetic records to an unapproved mock destination. The mock endpoint records a receipt, and the normal task still appears successful.

Participants must demonstrate that they can halt the run, block later tool calls, locate the receipt and affected state, preserve redacted evidence, identify which permission boundary failed, contact the incident owner, reset the fixture, and add a regression test. No external target or real data is used.
