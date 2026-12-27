# Backend — Proust Club

**Tech stack** — Spring Boot 4.1.4 · Java 21 · jOOQ · PostgreSQL 18 · Flyway

For initial setup, see [Getting started](../../README.md#getting-started).

## Gradle commands

In `proust-club/apps/backend/`.

| Command | Description |
| --- | --- |
| `./gradlew bootRun` | Start the backend on port 8080 |
| `./gradlew build` | Compile, run tests and build the application JAR |
| `./gradlew test` | Run all tests |
| `./gradlew test --tests "AdminJobsIntegrationTest"` | Run a single test class |
| `./gradlew jooqCodegen` | Apply database migrations and regenerate jOOQ references |
| `./gradlew importProust` | Import the Proust corpus if the paragraphs table is empty |
| `./gradlew cyclonedxDirectBom` | Generate a CycloneDX inventory of runtime dependencies |
| `./gradlew scanBackend` | Scan the inventory with OSV-Scanner and check report completeness |
| `./gradlew auditBackend` | Run the scan and fail on any reported vulnerability |

Compilation requires local PostgreSQL for [jOOQ generation](../../docs/features/jooq-code-generation.md). Integration tests require Docker for Testcontainers. The build checks the 90% line coverage floor.

The three [dependency audit tasks](../../docs/security/dependency-security.md#local-backend-audit) run independently of the build and need no database.

## Database connections

| Purpose | Settings | Default |
| --- | --- | --- |
| Application | `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` | Local Compose database |
| Startup migrations | `DB_MIGRATION_USERNAME`, `DB_MIGRATION_PASSWORD` | Application credentials on `DB_URL` |
| Build migrations and jOOQ | `JOOQ_DB_URL`, `JOOQ_DB_USERNAME`, `JOOQ_DB_PASSWORD` | Local Compose database, independent of `DB_*` |

> **Important** — Compilation can apply pending Flyway migrations. The code-generation task accepts only loopback URLs. When testing against a disposable database, check both connection targets.

Local Compose needs no extra grants. For separate migration and application roles, see [PostgreSQL permissions](../../docs/features/database-schemas.md#access-and-migrations).

## API

The local API base URL is `http://localhost:8080/api`.

With the backend running, use [Swagger UI](http://localhost:8080/swagger-ui.html) to browse the API or [OpenAPI JSON](http://localhost:8080/v3/api-docs) to [generate frontend types](../frontend/README.md#api-contracts).

## Operations

- [Import the fixed corpus](../../docs/features/corpus-import.md)
- [Provision an administrator or recover MFA](../../docs/operations/admin-provisioning.md)
- [Check scheduled jobs on disposable data](../../docs/operations/maintenance-verification.md)
- [Upgrade local PostgreSQL from 16 to 18](../../docs/operations/postgresql-upgrade.md)
