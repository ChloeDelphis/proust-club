# Continuous integration

Every pull request to `master` runs the checks below, including documentation-only changes. **Three of them must pass before merging**, for administrators too.

## Pull request checks

| Check on GitHub | Scope | What it verifies | Required |
| --- | --- | --- | --- |
| Quality (backend) / Backend — Tests, coverage & build | `apps/backend` | Tests, at least 90% line coverage and the Gradle build | **Yes** |
| Quality (frontend) / Frontend — Lint, tests, coverage & build | `apps/frontend` | ESLint, tests, at least 85% line coverage and the production build | **Yes** |
| Secrets scan / Repository — Gitleaks | Whole repository | No committed secret | **Yes** |
| Dependency audit (backend) / Backend — OSV-Scanner | Resolved runtime dependencies | Published advisories | No |
| Dependency audit (frontend) / Frontend — pnpm audit | Frontend dependencies | Published advisories | No |
| CodeQL / Backend — Static analysis (Java/Kotlin) | Java files in the whole repository | The analysis ran and published its results | No |
| CodeQL / Frontend — Static analysis (JavaScript/TypeScript) | JavaScript and TypeScript files in the whole repository | The analysis ran and published its results | No |
| Code scanning results / CodeQL | Lines changed by the pull request | No new alert at or above the configured severity | No |

An optional check can be red while merging remains possible. Advisories may predate the change, so review them without blocking unrelated work. The [dependency security guide](../security/dependency-security.md) defines the audit policy and [ADR-014](../architecture/ADR-014-static-analysis-codeql.md) explains the choice of CodeQL.

## Investigate a result

Open the check, then the **Summary** page of its run. GitHub shows summaries to signed-in users only.

| Symptom | Where to look |
| --- | --- |
| Quality failed | **Start with** in the summary names the first failing check. Open the matching step in the job log. |
| Tests or coverage are unavailable | An interrupted test run can leave partial reports. Unconfirmed counts are hidden. Check the test log. |
| An audit failed | Check the severity counts or the job log. **Analysis unavailable** means the scan could not be confirmed. **Analysis inconclusive** means the pnpm threshold check and JSON report disagree. Neither shows counts. |
| Report upload failed | The analysis and upload have separate outcomes. Only a published artifact gets a download link. |
| Gitleaks failed | The summary links to the file and commit. Treat a real secret as exposed and revoke it, even if a later commit removes it. |
| A CodeQL analysis job failed | The analysis itself did not complete. Read the job log. |
| Code scanning results failed | The analysis worked and found new alerts. Read the annotations in **Files changed**. |
| A required check stays pending | Check that its workflow started for the latest commit. A branch created before a check was renamed must be updated from `master`. |

A new push cancels the runs of the previous commit. Only the latest commit counts.

## When workflows run

| Workflow | Pull request | Push to `master` | Mondays, 06:00 UTC | Manual |
| --- | --- | --- | --- | --- |
| Quality (backend) | Always | Backend, workflow or summary script changes | — | — |
| Quality (frontend) | Always | Frontend, workflow or summary script changes | — | — |
| Secrets scan | Always | Always | — | — |
| Dependency audit (backend) | Always | — | Yes | Yes |
| Dependency audit (frontend) | Always | Frontend, workflow, audit setup or summary script changes | Yes | Yes |
| CodeQL | Always | Always | Yes | Yes |
| Backend dependency submission | — | Backend or workflow changes | — | From `master` only |

GitHub can start scheduled runs several hours late.

## Change a required check

Branch protection identifies a required check by its **job name** and source application. The workflow name is not part of it.

- **Never let a required job be skipped.** GitHub accepts a skipped job as successful. Do not add `if` or `needs` to the job, or a path filter to its pull request trigger. Put conditions on steps instead.
- Keep job names unique across workflows and give each workflow its own concurrency group.
- Search the documentation and workflows for the old name or file path before renaming.

To rename a required check without interrupting protection.

1. Pause other merges and save the current branch protection.
2. Open a pull request that only renames the job. It publishes the new name and stays blocked by the old one.
3. Once the new check passes, replace the old name in the branch protection with GitHub Actions as its source. Keep every other setting.
4. Merge, then update any other open pull request from `master`.
