# PostgreSQL domain schemas

Application tables are grouped into `corpus`, `identity`, `library`, `admin` and `maintenance`. The [data model](../architecture/data-model.md#postgresql-schemas) lists their contents.

## Access and migrations

Flyway history and `pg_trgm` remain in `public`. jOOQ uses schema-qualified references. HTTP sessions are held in memory, so there are no Spring Session tables.

Flyway can use separate `DB_MIGRATION_USERNAME` and `DB_MIGRATION_PASSWORD` credentials. Local defaults reuse the runtime credentials. The migration role needs DDL privileges. The runtime role needs schema usage, table DML and sequence privileges. These grants are provisioned separately. See the [maintenance grants](../../apps/backend/README.md#maintenance-grants) for V18.

Application roles such as `USER` and `ADMIN` are enforced by Spring Security and application logic.

See [ADR-021](../architecture/ADR-021-postgresql-domain-schemas.md) for the schema decision.
