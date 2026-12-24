## C52. Playbooks across skills

Use one when the request really spans several skills. Load one skill at a time, pass on the short handoff, and skip steps whose output already exists. A small task needs one skill, not a chain.

**Handoff between steps:** goal and constraints, decisions with reasons, files or sources produced, what was checked and how, open questions. Keep it under a page. Facts keep their source.

**1. Ship a feature**

| Step | Skill | Leaves behind |
|:---|:---|:---|
| Scope | `project-scaffolding`, product discovery reference | Outcome, non-goals, definition of done |
| Data | `database-and-storage` | Schema, migration in phases, rollback |
| Contract | `api-backend-architecture` | Endpoints, errors, idempotency, limits |
| Screen, if any | `web-ui-design` or `android-compose` | States, including empty and failed |
| Tests | `software-testing` | Checks mapped to the definition of done |
| Release | `release-engineering` | Version, notes, bundle check, rollback |

Return to scope when a later step shows the outcome cannot be met.

**2. Full security review**

| Step | Skill | Leaves behind |
|:---|:---|:---|
| Application | `application-security` | Threat model, findings with evidence |
| Network and edge | `infrastructure-iac`, networking reference | TLS, proxy, CORS, CSP, exposed origin |
| Platform | `infrastructure-iac` | IAM, secrets, drift, backups, policy checks |
| Readiness | `incident-response-and-forensics` | Log coverage, contacts, containment steps, drill |

Only systems the user owns or may test. If signs of a real intrusion appear, stop reviewing, preserve evidence and switch to step 4. Merge findings by root cause into one list ordered by credible impact.

**3. Research to paper or skripsi**

| Step | Skill | Leaves behind |
|:---|:---|:---|
| Evidence | `deep-research-council` | Questions, search log, claim table with sources |
| Data | `research-data-analysis` | Script, estimates with intervals, limits |
| Structure | `academic-writing` | Chapters, claim-evidence map, checked citations |
| Language | `natural-writing` | Natural prose with unchanged facts |

After the language step compare every number, hedge and citation with the version before it. The student or author remains responsible for the claims and follows the institution's rule on AI help.
