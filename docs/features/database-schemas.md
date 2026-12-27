# PostgreSQL domain schemas

Application tables are grouped into `corpus`, `identity`, `library`, `admin` and `maintenance`. The [data model](../architecture/data-model.md#postgresql-schemas) lists their contents.

## Access and migrations

Local Compose uses one database owner for Flyway and the application. No extra grants are required. If you configure [separate database credentials](../../apps/backend/README.md#database-connections), provision the permissions below outside the application. Both roles need `CONNECT` on the database.

Spring Security enforces the application roles `USER` and `ADMIN` independently of PostgreSQL permissions.

### Migration role

Before running Flyway, check which privileges the role already has through ownership or membership.

| Scope | Required access | Purpose |
| --- | --- | --- |
| Database | `CREATE` | Create schemas and install `pg_trgm` |
| Target schemas, including `public` | `USAGE`, `CREATE` | Resolve existing objects and create tables and sequences |
| Existing objects that Flyway alters | Ownership or ability to act as the owner | Alter tables and move them between schemas |
| `identity.users(uuid)` | `REFERENCES` | Link a manual execution to the administrator who triggered it |

### Application role

After migration, grant `USAGE` on the five domain schemas and on `public` for `pg_trgm`. The table below lists the operations used by the web application, including scheduled jobs.

| Schema | Tables | Table privileges |
| --- | --- | --- |
| `corpus` | `volumes`, `parts`, `paragraphs` | `SELECT` |
| `identity` | `users`, `password_reset_tokens`, `email_verification_tokens` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` |
| `library` | `quote_selections`, `tags` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` |
| `library` | `quote_selection_tags` | `SELECT`, `INSERT`, `DELETE` |
| `admin` | `admin_daily_metrics`, `admin_notification_settings` | `SELECT`, `INSERT`, `UPDATE` |
| `admin` | `admin_mfa_credentials`, `admin_mfa_recovery_codes` | `SELECT`, `UPDATE` |
| `admin` | `admin_notification_outbox` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` |
| `maintenance` | `job_executions` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` |

Token creation also requires `USAGE` on `identity.password_reset_tokens_id_seq` and `identity.email_verification_tokens_id_seq`. UUIDs require no sequence grants.

### Additional permissions for CLI tasks

Grant these additional privileges only to the role running the corresponding command.

| Task | Additional access |
| --- | --- |
| [Corpus import](corpus-import.md) | `INSERT` on `corpus.paragraphs`, `UPDATE` on `corpus.volumes` and `USAGE` on `corpus.paragraphs_id_seq` |
| [Admin provisioning and MFA recovery](../operations/admin-provisioning.md) | `INSERT` on `admin.admin_mfa_credentials` and `admin.admin_mfa_recovery_codes`, plus `DELETE` on the recovery codes table for replacement |

See [ADR-021](../architecture/ADR-021-postgresql-domain-schemas.md) for the schema decision.
