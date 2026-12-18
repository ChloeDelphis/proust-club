# jOOQ code generation

Flyway migrations define the database schema. jOOQ generates Java references to its tables and columns, so compilation catches missing or renamed columns.

## Build flow

~~~mermaid
flowchart LR
    A["Flyway migrations"] --> B["Local PostgreSQL schema"]
    B --> C["jOOQ generated references"]
    C --> D["Java compilation and repositories"]
~~~

The Gradle build migrates the code-generation database before generating references. The four application schemas are included. Generated files live under `apps/backend/build/generated-src/jooq/main` and are not versioned.

## Local development

Start PostgreSQL with `docker compose up -d postgres` from the repository root. From `apps/backend`, run `./gradlew jooqCodegen` to generate references explicitly. A normal build also runs generation.

The code-generation connection uses `JOOQ_DB_URL`, `JOOQ_DB_USERNAME` and `JOOQ_DB_PASSWORD`. It defaults to local Compose settings and rejects non-loopback hosts for migration.

Change the schema through Flyway, then regenerate. See the [data model](../architecture/data-model.md) for the application schemas.
