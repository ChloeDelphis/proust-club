# ADR-008: Dependency and supply-chain security

**Status:** Accepted · **Created:** 2026-08-05 · **Updated:** 2026-12-27

## Context

Frontend dependencies can introduce known vulnerabilities or malicious install-time code. The backend also needs repository-wide dependency monitoring.

## Decision

- Audit backend runtime dependencies locally and in CI with OSV-Scanner using a CycloneDX SBOM from Gradle.
  Check the scanned Maven coordinates against the resolved runtime artifacts. Keep the PR audit independent
  of the required build so a scanner outage cannot prevent merging. Repeat the audit weekly to catch new advisories.
- Pin direct frontend dependencies to exact versions, wait 24 hours before installing new releases, and allow install scripts only for approved packages.
- Require `pnpm safe:*` for frontend dependency changes; `safe:add`, `safe:update`, and `safe:install` check the lockfile against OSV's malicious-package data before installing packages.
- Use `pnpm audit` for published advisories. Its PR job is non-required; the weekly job fails on High/Critical findings or audit failure and reports all severities.
- Patch vulnerable transitive dependencies with pnpm workspace overrides when their parent packages have not yet resolved a fixed version.
- Use Dependabot alerts and security update PRs for repository-wide monitoring. Submit resolved Gradle dependencies from a dedicated workflow on `master` to keep write access out of pull request builds.

## Rationale

Direct JAR scanning misidentified Maven groups and missed known advisories for Tomcat and PostgreSQL.
Gradle supplies the resolved package identities independently of GitHub's dependency graph.

The frontend OSV check catches packages reported as malicious. `pnpm audit` and Dependabot cover published advisories.
Exact pins and the release delay make dependency changes reviewable. PR audit findings may predate a change,
so they should inform review without blocking unrelated work.

## Implementation

See the [dependency security guide](../security/dependency-security.md), [OSV check design](../features/supply-chain-check.md), and the frontend workflows under `.github/workflows/`.
