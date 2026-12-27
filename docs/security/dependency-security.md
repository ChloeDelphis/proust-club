# Dependency security

## Updates

For frontend changes, use the [safe dependency commands](../../apps/frontend/README.md#dependency-management). The manifest, lockfile and pull request document routine updates.

### Transitive dependencies

If the parent package has no fix yet, add an override in `proust-club/apps/frontend/pnpm-workspace.yaml`. The installation checks the **previous** lockfile, so verify the resolved versions afterward.

In `proust-club/apps/frontend/`.

~~~bash
pnpm safe:install
pnpm check:supply-chain
~~~

Review the lockfile diff and confirm the affected dependency now resolves to a fixed version. The supply-chain check looks for known malicious packages. Use `pnpm audit` to check published vulnerabilities.

Use `audit.ignore` only when the affected path does not apply and no practical fix is available. Explain the reason beside the entry. A pnpm exclusion does not dismiss a Dependabot alert.

## Controls

| Control | Purpose |
| --- | --- |
| `pnpm safe:add`, `safe:update`, `safe:install` | Check the frontend lockfile against OSV's malicious-package data before packages are installed. Not a CI check; see the [technical design](../features/supply-chain-check.md). |
| `pnpm audit` | Checks the frontend dependency tree for published advisories. The PR job is non-required; the weekly job fails on High/Critical findings or audit failure and reports all severities. |
| GitHub Dependabot | Reports vulnerable or malicious dependencies and can open security update PRs. An alert without a PR still needs triage and, when applicable, a normal fix PR. |

The [backend submission workflow](../../.github/workflows/backend-dependency-submission.yml) sends resolved Gradle dependencies to GitHub on pushes to `master` that change the backend or the workflow. To refresh the inventory manually, run it on `master`. After the first submission, confirm that GitHub lists direct and transitive Maven packages with the versions resolved by Gradle.

See [ADR-008](../architecture/ADR-008-supply-chain-security.md) for the policy rationale.
