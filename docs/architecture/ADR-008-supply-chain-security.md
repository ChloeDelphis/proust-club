# ADR-008: Dependency and supply-chain security

**Status:** Accepted · **Created:** 2026-08-05 · **Updated:** 2026-12-27

## Context

Frontend dependencies can introduce known vulnerabilities or malicious install-time code. Backend audits need an accurate inventory of the libraries Gradle resolves at runtime.

## Decision

- Audit backend runtime dependencies locally and in CI with OSV-Scanner using a CycloneDX SBOM from Gradle.
  Check the scanned Maven coordinates against the resolved runtime artifacts. Keep the PR audit independent
  of the required build so a scanner outage cannot prevent merging. Repeat the audit weekly to catch new advisories.
- Pin direct frontend dependencies to exact versions, wait 24 hours before installing new releases, and allow install scripts only for approved packages.
- Require the [safe wrappers](../features/supply-chain-check.md#installation-flow) to check the resolved frontend lockfile before installation and freeze it for the install step.
- Use `pnpm audit` for published advisories. Keep PR audit findings advisory and enforce the [scheduled audit policy](../security/dependency-security.md#controls).
- Patch vulnerable transitive dependencies with pnpm workspace overrides when their parent packages have not yet resolved a fixed version.
- Use Dependabot alerts and security update PRs for repository-wide monitoring. Submit resolved Gradle dependencies from a dedicated workflow on `master` to keep write access out of pull request builds.

## Rationale

Direct JAR scanning misidentified Maven groups and missed known advisories for Tomcat and PostgreSQL.
Gradle supplies the resolved package identities independently of GitHub's dependency graph.

A pending override can introduce a new version during installation or removal. Checking the old lockfile would miss it. Freezing the installation prevents pnpm from resolving a different graph after the check.

The frontend OSV check catches packages reported as malicious. `pnpm audit` and Dependabot cover published advisories.
Exact pins and the release delay make dependency changes reviewable. PR audit findings may predate a change,
so they should inform review without blocking unrelated work.

## Implementation

See the [backend audit policy](../security/dependency-security.md#backend-audit-in-github-actions), [frontend OSV check](../features/supply-chain-check.md) and [dependency submission workflow](../../.github/workflows/backend-dependency-submission.yml).
