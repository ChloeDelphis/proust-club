# Architecture decisions

[System overview](overview.md) · [Data model](data-model.md) · [All guides](../README.md)

Each architecture decision record (ADR) explains a choice, its rationale and its consequences. Numbers identify decisions and stay stable when a decision is updated.

## Data and persistence

- [ADR-001 · Why use jOOQ for database access?](ADR-001-jooq.md)
- [ADR-015 · Which public identifiers should be opaque?](ADR-015-opaque-identifiers-for-user-owned-resources.md)
- [ADR-021 · Why group PostgreSQL tables by domain?](ADR-021-postgresql-domain-schemas.md)

## Identity and access

- [ADR-005 · Why use server sessions instead of JWTs?](ADR-005-session-vs-jwt.md)
- [ADR-002 · How does the JSON API establish a session?](ADR-002-session-based-api-auth.md)
- [ADR-013 · Which identifier stays stable when an email changes?](ADR-013-authentication-identifiers-and-stable-identity.md)
- [ADR-010 · How are other sessions invalidated?](ADR-010-session-invalidation.md)
- [ADR-003 · Why limit requests with independent buckets?](ADR-003-rate-limiting.md)
- [ADR-011 · When are passwords checked against known breaches?](ADR-011-compromised-password-check.md)
- [ADR-018 · What happens when a reader deletes an account?](ADR-018-permanent-account-deletion.md)
- [ADR-020 · How are administrator access and MFA provisioned?](ADR-020-admin-console-and-provisioning.md)

## API and frontend

- [ADR-004 · How do errors reach API clients?](ADR-004-error-handling.md)
- [ADR-006 · Which TypeScript types come from OpenAPI?](ADR-006-openapi-type-generation.md)
- [ADR-007 · How does the browser manage server state?](ADR-007-tanstack-query-apifetch.md)
- [ADR-009 · Why use Base UI primitives?](ADR-009-base-ui-dependency.md)
- [ADR-016 · How are shared CSS values defined?](ADR-016-css-design-tokens.md)

## Reading and search

- [ADR-012 · How are native text selections mapped to paragraphs?](ADR-012-native-text-selection.md)
- [ADR-017 · How is public book structure separated from private bookmarks?](ADR-017-public-corpus-structure.md)
- [ADR-023 · How does the frieze show matches across all result pages?](ADR-023-search-overview-for-frieze.md)

## Delivery and maintenance

- [ADR-019 · Why send authentication emails after commit?](ADR-019-after-commit-mail-delivery.md)
- [ADR-022 · How do cleanup results stay consistent with committed changes?](ADR-022-maintenance-execution-history.md)

## Dependency security and analysis

- [ADR-008 · How are dependency changes checked?](ADR-008-supply-chain-security.md)
- [ADR-014 · How does CodeQL analyze the repository?](ADR-014-static-analysis-codeql.md)

## Recording a decision

Use the next unused number. Record the status and date, context, decision, rationale and consequences. Link to the current behavior or procedure. Update a decision in place when it evolves and date significant changes.
