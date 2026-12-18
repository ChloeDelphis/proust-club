# Data model

## PostgreSQL schemas

| Schema | Tables |
| --- | --- |
| `corpus` | `volumes`, `parts`, `paragraphs` |
| `identity` | `users`, `password_reset_tokens`, `email_verification_tokens` |
| `library` | `quote_selections`, `tags`, `quote_selection_tags` |
| `admin` | `admin_mfa_credentials`, `admin_mfa_recovery_codes`, `admin_daily_metrics`, `admin_notification_settings`, `admin_notification_outbox` |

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

The paragraph stores its volume directly to avoid an extra join. The importer assigns parts from their start pages and computes each volume's page bounds after importing paragraphs.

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
- The selected text and offsets cannot currently be edited. The optional comment and tags can change. Deleting an account cascades to its personal data, leaving the corpus intact.
- Tags are optional and private. Names are trimmed and unique per user, ignoring case. The color index selects one of ten frontend palette entries.
- Reset and verification tokens are stored as hashes in separate tables. Each table allows at most one unused token per user.

See [quote selections](../features/quote-save-tags.md) and [authentication](../features/auth.md) for behavior.

## Admin data

~~~mermaid
erDiagram
    users ||--o| admin_mfa_credentials : protects
    users ||--o{ admin_mfa_recovery_codes : recovers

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

MFA secrets are encrypted with an externally supplied key. Recovery codes are hashed and single-use. The accepted TOTP counter prevents replay.

Daily metrics retain aggregate registration and deletion counts without user identifiers. Notification events contain delivery state and event type; the recipient is resolved at delivery time. See the [admin console](../features/admin-console.md).

## Access boundaries

Schemas group objects by domain. PostgreSQL grants are provisioned separately. Spring Security and application logic enforce `USER` and `ADMIN` roles. See [database schemas](../features/database-schemas.md) and [ADR-021](ADR-021-postgresql-domain-schemas.md).
