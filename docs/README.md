# Proust Club documentation

[Run the application](../README.md#getting-started) · [Understand the architecture](architecture/overview.md) · [Browse decisions](architecture/README.md) · [Explore the data model](architecture/data-model.md)

Start with the [product vision](product/vision.md) and [vocabulary](product/vocabulary.md) for the reader’s perspective. Feature guides describe current behavior. Architecture decision records (ADRs) explain the trade-offs behind it.

## Follow a feature

| I want to understand… | Start here | Related guides |
| --- | --- | --- |
| Finding a passage | [Search interface](features/search-frontend.md) | [Corpus search](features/search.md) · [Paragraph context](features/paragraph-context.md) |
| The structure of the work | [Corpus import](features/corpus-import.md) | [Corpus tables](architecture/data-model.md#corpus) |
| Building a personal library | [Quotes and tags](features/quote-save-tags.md) | [Personal timeline](features/personal-timeline.md) |
| Accounts and sessions | [Authentication](features/auth.md) | [Password management](features/password-management.md) · [Rate limits](features/rate-limiting.md) |
| Administrative access | [Admin console](features/admin-console.md) | [Email delivery](features/email-notifications.md) · [Scheduled jobs](features/scheduled-jobs.md) |
| How data reaches the application | [Database schemas](features/database-schemas.md) | [jOOQ generation](features/jooq-code-generation.md) · [API types](../apps/frontend/README.md#api-contracts) |
| Interface conventions | [Internationalization](features/internationalization.md) | [Design tokens](architecture/ADR-016-css-design-tokens.md) |
| Dependency changes | [Security policy](security/dependency-security.md) | [Backend audit](security/dependency-security.md#local-backend-audit) · [Frontend supply-chain check](features/supply-chain-check.md) |

## Work on the project

- [Backend](../apps/backend/README.md) and [frontend](../apps/frontend/README.md) setup, commands and tests.
- [Swagger UI](http://localhost:8080/swagger-ui.html) for the API contract with the local backend running.
- [Understand pull request checks and investigate a failure](operations/continuous-integration.md).
- [Provision the first administrator or reset MFA](operations/admin-provisioning.md).
- [Verify scheduled jobs on disposable data](operations/maintenance-verification.md).
- [Upgrade a local PostgreSQL 16 database to 18](operations/postgresql-upgrade.md).
