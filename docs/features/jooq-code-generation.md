# jOOQ code generation

Flyway migrations define the database schema. jOOQ generates Java references to its tables and columns, so compilation catches missing or renamed columns.

## Build flow

~~~mermaid
flowchart LR
    A["Flyway migrations"] --> B["Local PostgreSQL schema"]
    B --> C["jOOQ generated references"]
    C --> D["Java compilation and repositories"]
~~~

The Gradle build migrates the code-generation database before generating references. The generator includes every [application schema](../architecture/data-model.md#postgresql-schemas), including `maintenance`. Generated files live under `apps/backend/build/generated-src/jooq/main` and are not versioned.

A normal build regenerates the references automatically. After a schema change, use the [Gradle commands](../../apps/backend/README.md#gradle-commands) for an explicit regeneration. Check the [code-generation database](../../apps/backend/README.md#database-connections) before running Gradle.
