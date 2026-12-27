# Data model

## PostgreSQL schemas

| Schema | Tables |
| --- | --- |
| `corpus` | `volumes`, `parts`, `paragraphs` |
| `identity` | `users`, `password_reset_tokens`, `email_verification_tokens` |
| `library` | `quote_selections`, `tags`, `quote_selection_tags` |
| `admin` | `admin_mfa_credentials`, `admin_mfa_recovery_codes`, `admin_daily_metrics`, `admin_notification_settings`, `admin_notification_outbox` |
| `maintenance` | `job_executions` |

Flyway history and `pg_trgm` remain in `public`. HTTP sessions are held in memory.

## Corpus

~~~mermaid
erDiagram
    volumes ||--o{ parts : contains
    volumes ||--o{ paragraphs : contains
    parts ||--o{ paragraphs : contains

    volumes {
        integer id PK
        varchar title
        integer position
        integer min_page
        integer max_page
    }
    parts {
        integer id PK
        integer volume_id FK
        varchar title
        integer position
        integer start_page
    }
    paragraphs {
        integer id PK
        integer volume_id FK
        integer part_id FK
        integer position
        integer page_number
        text text
        timestamptz created_at
    }
~~~

A paragraph is the unit of search and navigation. Its position is unique across the work. Its page number comes from the source file.

The paragraph stores its volume directly to avoid an extra join. The [importer](../features/corpus-import.md) assigns parts from their start pages and computes each volume's page bounds after importing paragraphs.

## Personal library and identity

~~~mermaid
erDiagram
    users ||--o{ quote_selections : saves
    paragraphs ||--o{ quote_selections : anchors
    users ||--o{ tags : owns
    quote_selections ||--o{ quote_selection_tags : has
    tags ||--o{ quote_selection_tags : labels
    users ||--o{ password_reset_tokens : requests
    users ||--o{ email_verification_tokens : requests

    users {
        uuid uuid PK
        varchar username
        varchar email
        varchar password_hash
        varchar role
        boolean email_verified
        timestamptz created_at
    }
    paragraphs {
        integer id PK
    }
    quote_selections {
        uuid id PK
        uuid user_id FK
        integer paragraph_id FK
        integer start_offset
        integer end_offset
        text selected_text
        text comment
        timestamptz created_at
    }
    tags {
        uuid id PK
        uuid user_id FK
        varchar name
        smallint color_index
        timestamptz created_at
    }
    quote_selection_tags {
        uuid quote_selection_id PK, FK
        uuid tag_id PK, FK
    }
    password_reset_tokens {
        bigint id PK
        uuid user_id FK
        varchar token_hash
        timestamptz expires_at
        timestamptz used_at
        timestamptz created_at
    }
    email_verification_tokens {
        bigint id PK
        uuid user_id FK
        varchar token_hash
        timestamptz expires_at
        timestamptz used_at
        timestamptz created_at
    }
~~~

- The account UUID is stable. Usernames are optional and unique when set. Personal resource IDs are UUIDs; ownership is still checked in application queries. See [ADR-015](ADR-015-opaque-identifiers-for-user-owned-resources.md).
- A quote stores the selected text and its offsets. Offsets start at zero, include the start and exclude the end. Java and JavaScript use UTF-16 code units. The text remains available if the corpus changes.
- Deleting an account cascades to its personal data, leaving the shared corpus intact.
- A unique index on `(user_id, lower(name))` enforces tag uniqueness per account. The color index identifies a palette entry. The join table associates tags with quotes.
- Reset and verification tokens are stored as hashes in separate tables. Each table allows at most one unused token per user.

See [quote selections](../features/quote-save-tags.md) and [authentication](../features/auth.md) for behavior.

## Admin and maintenance data

~~~mermaid
erDiagram
    users ||--o| admin_mfa_credentials : protects
    users ||--o{ admin_mfa_recovery_codes : recovers
    users |o--o{ job_executions : triggers

    job_executions {
        uuid id PK
        varchar job_name
        varchar trigger_type
        uuid triggered_by FK
        varchar status
        timestamptz started_at
        timestamptz finished_at
        bigint duration_ms
        jsonb result
        varchar error_code
    }

    users {
        uuid uuid PK
    }
    admin_mfa_credentials {
        uuid user_id PK, FK
        bytea secret_ciphertext
        bigint last_totp_counter
        timestamptz created_at
    }
    admin_mfa_recovery_codes {
        uuid user_id PK, FK
        char code_hash PK
        timestamptz created_at
        timestamptz used_at
    }
    admin_daily_metrics {
        date metric_date PK
        integer registrations
        integer account_deletions
    }
    admin_notification_settings {
        smallint id PK
        boolean registrations_enabled
        boolean deletions_enabled
        timestamptz updated_at
    }
    admin_notification_outbox {
        uuid id PK
        varchar event_type
        timestamptz created_at
        integer attempts
        timestamptz next_attempt_at
        timestamptz claimed_until
        timestamptz sent_at
        varchar last_error_type
    }
~~~

MFA secrets use AES-GCM with an externally supplied key. Only SHA-256 hashes of single-use recovery codes are stored. The accepted TOTP counter prevents replay.

Daily metrics retain aggregate registration and deletion counts without user identifiers. Notification events contain delivery state and event type; the recipient is resolved at delivery time. See the [admin console](../features/admin-console.md).

### Key decisions for maintenance history

Each row in `maintenance.job_executions` represents one tracked run. Timestamps use UTC.

| Field | Meaning and constraints |
| --- | --- |
| `job_name` | Identifies the token or notification purge. |
| `trigger_type`, `triggered_by` | Only a manual run can reference an administrator. Deleting the account clears the UUID and preserves the trigger type. |
| `status` | `RUNNING`, `SUCCESS`, `FAILED` or `INTERRUPTED`. |
| `started_at`, `finished_at` | Start and recorded end. The end is absent while running. Success records the instant before the final history write, failure the detection time after rollback, and interruption the detection time on restart. |
| `duration_ms` | Elapsed time measured with a monotonic clock. Unknown for running and interrupted executions. |
| `result` | JSONB restricted to job-specific counters and the notification batch-limit flag. Required on success. Only notification runs can retain partial results. |
| `error_code` | Required for failures and interruptions only. No exception details. |

See [transaction guarantees](ADR-022-maintenance-execution-history.md), [job schedules and retention](../features/scheduled-jobs.md) and [PostgreSQL permissions](../features/database-schemas.md#access-and-migrations).
