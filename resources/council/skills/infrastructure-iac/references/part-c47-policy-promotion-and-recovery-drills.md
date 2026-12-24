## C47. Policy, promotion and recovery drills

**Drift.** Run a scheduled read-only plan (`plan -detailed-exitcode` returns 2 when there is a difference) and send it to an owner. For each difference decide: put it in code, or restore the code's value. Look first for a manual hotfix made during an incident. An ignore rule needs a reason and an expiry.

**Policy as code.** Write the few rules that must never be broken and test them against the plan JSON in CI, for example with OPA and Conftest: no public database, encryption on, required tags, no wildcard administrator, region allow-list, deletion protection on stateful resources. Start with warnings, count hits, then block. Give each rule a message with the fix, a passing and a failing fixture, and an exception path with owner and expiry.

```rego
package main
import rego.v1

deny contains msg if {
  r := input.resource_changes[_]
  r.type == "aws_db_instance"
  r.change.after.publicly_accessible == true
  msg := sprintf("%s must not be public; set publicly_accessible = false", [r.address])
}
```

**Promotion.** Same modules and same image digest from dev to staging to production; only variables differ. Each environment has its own account or project, state and secrets. Configuration holds the secret's *name*; the value is created per environment and never copied. CI obtains short-lived credentials by OIDC, limited to one environment. Promote by pull request, with the diff between environments visible.

**Recovery drill.**
- [ ] Scenario chosen: deleted database, lost region, compromised account or lost CI
- [ ] Agreed RPO and RTO written before the drill
- [ ] Someone other than the author follows the runbook, in an isolated environment
- [ ] Backup can be read with the main account unavailable, including its key
- [ ] Clock started at "incident declared" and stopped at a real user task working
- [ ] Data loss measured from the last recovered record
- [ ] DNS, certificates, secrets, queues and third-party allow-lists included
- [ ] Return to normal rehearsed
- [ ] Gaps have owner and date; next drill planned

Report measured against agreed: "RPO 15 min, measured 9. RTO 1 h, measured 2 h 10; restoring the key took 50 minutes."
