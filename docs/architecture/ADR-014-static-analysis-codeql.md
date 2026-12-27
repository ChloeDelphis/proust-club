# ADR-014: Static analysis with CodeQL

## Decision

Run CodeQL from the versioned `.github/workflows/codeql.yml` workflow for Java and JavaScript/TypeScript, using `build-mode: none` and the default query suite. The workflow publishes code-scanning results to GitHub. Branch protection is configured separately from the workflow.

## Context and rationale

CI already builds and tests the backend and frontend, checks dependencies, and scans for secrets, but did not analyze application code for vulnerability patterns. CodeQL was selected over Semgrep because it supports both project languages and integrates with the repository's GitHub security tooling.

Versioning the workflow keeps triggers, permissions and pinned actions reviewable. Skipping compilation avoids another database-backed Gradle build.

## Trade-off and review

Without compilation, CodeQL must resolve Gradle dependencies itself and cannot inspect generated jOOQ sources. Those sources currently contain only schema metadata.

After Gradle changes, check source and dependency extraction. Switch to a manual Java build if CodeQL misses application code or dependencies, or if generated code starts carrying security-sensitive behavior. Consider a broader query suite after alert triage is established.

## Trigger

Pull requests and pushes to `master`, weekly schedule, and manual dispatch.

## Date

2026-09-02 (reaffirmed 2026-10-16 after jOOQ code generation was introduced)
