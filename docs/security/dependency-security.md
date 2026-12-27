# Dependency security

## Frontend updates

For frontend changes, use the [safe dependency commands](../../apps/frontend/README.md#dependency-management). The manifest, lockfile and pull request document routine updates.

### Transitive dependencies

If the parent package has no fix yet, add an override in `proust-club/apps/frontend/pnpm-workspace.yaml`. Run the [safe installation](../features/supply-chain-check.md#installation-flow) to resolve and check the new versions before installing them.

In `proust-club/apps/frontend/`.

~~~bash
pnpm safe:install
~~~

Review the lockfile diff and confirm the affected dependency now resolves to a fixed version. The supply-chain check looks for known malicious packages. Use `pnpm audit` to check published vulnerabilities.

Use `audit.ignore` only when the affected path does not apply and no practical fix is available. Explain the reason beside the entry. A pnpm exclusion does not dismiss a Dependabot alert.

## Controls

| Control | Purpose |
| --- | --- |
| [Frontend supply-chain check](../features/supply-chain-check.md) | Check the lockfile locally for packages reported as malicious before installation. |
| `pnpm audit` | Check frontend dependencies for published advisories. The [audit workflow](../../.github/workflows/frontend-security-audit.yml) runs on PRs targeting `master`, on frontend pushes to `master`, on Mondays at 06:00 UTC and on manual dispatch. It reports all severities and fails on High or Critical findings or an audit error. The PR job is optional for merging. |
| [Backend OSV audit](#local-backend-audit) | Check resolved runtime dependencies against published advisories. Local and CI failure thresholds differ. |
| GitHub Dependabot | Reports vulnerable or malicious dependencies and can open security update PRs. An alert without a PR still needs triage and, when applicable, a normal fix PR. |

The [backend submission workflow](../../.github/workflows/backend-dependency-submission.yml) sends resolved Gradle
dependencies to GitHub on pushes to `master` that change the backend or the workflow. To refresh the inventory
manually, run it on `master`.

## Local backend audit

Install [OSV-Scanner](https://github.com/google/osv-scanner/releases/tag/v2.8.1) (tested with 2.8.1). Add it to `PATH` or set `OSV_SCANNER` to the executable’s absolute path. No database is required.

In `proust-club/apps/backend/`.

~~~bash
./gradlew auditBackend
~~~

Gradle generates the CycloneDX software bill of materials (SBOM) as needed and queries OSV online on every run. **Any finding fails the local audit.** The console lists affected packages and advisory IDs.

| Report | Contents |
| --- | --- |
| `build/reports/cyclonedx-direct/bom.cdx.json` | Runtime inventory. Use `./gradlew cyclonedxDirectBom` to generate it without scanning. |
| `build/reports/osv.json` | OSV results. The package count can include additional Maven BOMs. |

Both local and CI scans check that the report covers every resolved runtime artifact. An empty classpath, a scanner error or an incomplete report is a technical failure. Dependabot also monitors test dependencies and build plugins.

## Backend audit in GitHub Actions

The [audit workflow](../../.github/workflows/backend-security-audit.yml) runs on PRs targeting `master`, on Mondays at 06:00 UTC and on manual dispatch. The PR job is optional for merging. Pushes to `master` can refresh GitHub’s dependency inventory without running an OSV scan.

CI runs `scanBackend`, then [evaluates the report](../../.github/scripts/osv_summary.py). It counts each advisory group once per affected package and uses the group’s highest Common Vulnerability Scoring System (CVSS) score on a scale of 0 to 10.

**One High or Critical finding fails the audit job.** A score of 6.9 appears in the summary without failing the job. A score of 7.0 reaches the High threshold and fails it. Review unscored groups manually.

The job summary shows counts by severity. Download the SBOM and JSON report from the `backend-dependency-audit` artifact within 14 days.

See [ADR-008](../architecture/ADR-008-supply-chain-security.md) for the policy rationale.
