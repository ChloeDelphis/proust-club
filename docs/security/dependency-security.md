# Dependency security

## Updates

Routine dependency updates need no separate documentation: the manifest, lockfile and PR/commit are the record. For frontend changes, use `pnpm safe:*`; see the [frontend README](../../apps/frontend/README.md).

For a vulnerable transitive dependency, use an override in `apps/frontend/pnpm-workspace.yaml`. Keep an `audit.ignore` entry only when the affected path does not apply and no practical fix is available; explain the reason beside it. A pnpm audit exclusion does not dismiss a Dependabot alert.

## Controls

| Control | Purpose |
| --- | --- |
| `pnpm safe:add`, `safe:update`, `safe:install` | Check the frontend lockfile against OSV's malicious-package data before packages are installed. Not a CI check; see the [technical design](../features/supply-chain-check.md). |
| `pnpm audit` | Checks the frontend dependency tree for published advisories. The PR job is non-required; the weekly job fails on High/Critical findings or audit failure and reports all severities. |
| GitHub Dependabot | Reports vulnerable or malicious dependencies and can open security update PRs. An alert without a PR still needs triage and, when applicable, a normal fix PR. |

The [backend submission workflow](../../.github/workflows/backend-dependency-submission.yml) sends resolved Gradle
dependencies to GitHub on pushes to `master` that change the backend or the workflow. To refresh the inventory
manually, run it on `master`.

## Backend audit in GitHub Actions

The [backend audit](../../.github/workflows/backend-security-audit.yml) runs on PRs targeting `master`,
on Mondays at 06:00 UTC and on manual dispatch. The PR job runs alongside the required checks and is optional
for merging. There is no OSV scan on push.

The workflow runs `scanBackend` to validate coverage, then counts each OSV advisory group once per affected
package. A maximum CVSS score of 7.0 or higher fails the job. Review unscored groups manually.
An incomplete scan or invalid report is a technical failure, separate from vulnerability findings.
The job summary shows counts by severity. Download the SBOM and JSON report from the
`backend-dependency-audit` artifact within 14 days.

## Local backend audit

From `apps/backend`, run `./gradlew cyclonedxDirectBom` to generate `build/reports/cyclonedx-direct/bom.cdx.json`.
The inventory covers the runtime classpath. Dependabot also monitors tests and build plugins.

For a vulnerability check, install [OSV-Scanner](https://github.com/google/osv-scanner/releases/tag/v2.8.1)
(tested with 2.8.1) on your PATH or set `OSV_SCANNER` to its absolute executable path.
Run `./gradlew auditBackend` (Windows: `.\gradlew.bat auditBackend`). This generates the SBOM as needed and
queries OSV online on every run. Neither task requires PostgreSQL or runs during a normal build.

The audit prints affected packages and advisory IDs. See `build/reports/osv.json` for details.
Any finding fails the local audit. A scanner error, an empty runtime classpath or a report missing a resolved
runtime dependency also fails the task. The package count can include additional Maven BOMs.

## Documentation

Keep operational guidance here, the rationale for lasting choices in [ADR-008](../architecture/ADR-008-supply-chain-security.md), and the OSV checker design in its [feature document](../features/supply-chain-check.md).
