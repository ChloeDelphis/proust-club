# Architecture overview

Proust Club serves a fixed French corpus and a private library for each reader. One React application talks to one Spring Boot backend. PostgreSQL holds the text, personal data and operational records.

~~~mermaid
flowchart TD
    UI["React and TypeScript"] -->|"JSON requests"| Security["Spring Security"]
    subgraph Server["Spring Boot"]
        Security --> Reading["Public search and reading"]
        Security --> Account["Accounts and private library"]
        Security --> Admin["Admin console"]
        Admin -->|"Manual token cleanup"| Purges["Maintenance"]
        Scheduler["Spring Scheduling"] --> Purges
        Scheduler --> Delivery["Admin mail worker"]
    end
    Reading --> DB[("PostgreSQL")]
    Account --> DB
    Admin --> DB
    Purges --> DB
    Delivery --> DB
    Account -->|"After commit"| SMTP["SMTP"]
    Delivery --> SMTP
    Account -->|"Password hash prefix"| HIBP["Have I Been Pwned"]
    CLI["One-off corpus import"] --> DB
~~~

## Follow a request

1. **Find a passage.** React components use [TanStack Query and the API client](ADR-007-tanstack-query-apifetch.md). Public [search](../features/search.md) reads paragraphs in book order. A separate [overview](ADR-023-search-overview-for-frieze.md) supplies the markers across all result pages.
2. **Save a quote.** Spring Security restores the session. The backend resolves the reader’s UUID, verifies the selection against the source paragraph and commits the [quote and tags](../features/quote-save-tags.md) together.
3. **Manage the service.** The [admin console](../features/admin-console.md) requires MFA and an admin role. It exposes aggregate activity and [maintenance history](../features/scheduled-jobs.md). The scheduled and manual token purges share the same service.

## Where state lives

| State | Owner | What survives a restart? |
| --- | --- | --- |
| Corpus, library, identities and operations | [PostgreSQL](data-model.md#postgresql-schemas) | Committed data, including queued admin notifications and execution history |
| Sessions and request limits | Backend memory | Sessions and buckets reset |
| Query cache and unsaved guest selections | Browser memory | A page reload discards them |
| Mail | [Two delivery paths](../features/email-notifications.md) | Pending admin events persist. In-memory authentication mail requests can be lost. |

Flyway applies versioned schema migrations. [jOOQ](../features/jooq-code-generation.md) generates typed references during the build. The [import command](../features/corpus-import.md) loads the corpus independently of the web server.

> **Important** — Run one web instance per database, without overlapping deployments. [Session invalidation](ADR-010-session-invalidation.md) and [rate limits](ADR-003-rate-limiting.md) are local. [Startup reconciliation](ADR-022-maintenance-execution-history.md#deployment-assumption) assumes the previous instance has stopped.

[All architecture decisions](README.md) · [Documentation index](../README.md)
