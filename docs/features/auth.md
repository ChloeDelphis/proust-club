# Authentication

Readers sign in with their email. A public username is optional. The account UUID is the stable identity used for ownership checks.

## Signing in

~~~mermaid
flowchart TD
    A["Reader submits email and password"] --> B["AuthController and AuthService"]
    B --> C["AuthenticationManager verifies credentials"]
    C --> D["SecurityContext saved in the HTTP session"]
    D --> E["Browser receives the session cookie"]
~~~

Subsequent requests carry the session cookie. Spring Security restores the authentication and applies access rules. The backend resolves the account UUID from the session principal.

Registration also opens a session. Admin accounts use the separate [admin sign-in](admin-console.md).

## Spring Security concepts

| Concept | Role in Proust Club |
| --- | --- |
| `AuthenticationManager` | Verifies the submitted credentials. |
| `SecurityContext` | Holds the current authentication. |
| `SecurityContextRepository` | Saves and retrieves the context from the HTTP session. |
| `SecurityFilterChain` | Applies security rules to incoming requests. |

## Password policy

- Passwords must be 15–128 characters and differ from the account identifiers. The breach check runs on creation and updates, with a fail-open policy if the external service is unavailable.
- Passwords are hashed with Argon2id. Credentials are removed from the session principal.

## Security

- CSRF protection remains enabled. The SPA sends the CSRF token with requests that change data.
- Invalid credentials and unknown accounts produce the same login error. See [rate limiting](rate-limiting.md) for request limits.

## Email confirmation

New accounts are usable before and after email confirmation. A confirmation link can be resent. Tokens are hashed at rest, expire after 24 hours and can be consumed only once. Confirmation does not require a session.

Emails are sent after the transaction commits. Delivery is best-effort.

## Token cleanup

The backend removes expired or consumed one-time tokens to keep obsolete rows from accumulating. Reset and confirmation already accept only existing, unused tokens that have yet to expire. A consumed token is rejected before and after cleanup.

Cleanup covers `identity.password_reset_tokens` (30-minute lifetime) and `identity.email_verification_tokens` (24-hour lifetime). Each run reads the UTC clock once and deletes rows whose `expires_at` is at or before that instant or whose `used_at` is set. Only unused tokens with a future expiration remain.

### Components

~~~mermaid
flowchart LR
    CRON["Spring scheduling<br/>Invokes the configured cron task"]
    SCHEDULER["TokenCleanupScheduler<br/>Runs scheduled cleanup and logs failures"]
    ADMIN["AdminMaintenanceController<br/>Receives authorized requests and audits outcomes"]
    SERVICE["TokenCleanupService<br/>Sets the cutoff and owns the transaction"]
    CLOCK["Clock<br/>Supplies the current instant"]
    REPO["OneTimeTokenRepository<br/>Executes jOOQ deletes and returns row counts"]
    DB[("PostgreSQL")]

    CRON --> SCHEDULER
    SCHEDULER --> SERVICE
    ADMIN --> SERVICE
    SERVICE --> CLOCK
    SERVICE --> REPO
    REPO --> DB
~~~

### Scheduler lifecycle

Spring creates the scheduler only in the servlet application with cleanup enabled. The import and admin CLI commands start without a web context. If the server misses a scheduled run, obsolete rows wait for the next scheduled run or a [manual admin request](admin-console.md#token-cleanup). Disabling automatic cleanup leaves manual cleanup available.

~~~mermaid
flowchart TD
    START(["Spring creates the application context"]) --> WEB{"Servlet web context?"}
    WEB -- No --> SKIP(["Scheduler bean absent"])
    WEB -- Yes --> ENABLED{"Cleanup enabled?"}
    ENABLED -- No --> SKIP
    ENABLED -- Yes --> REGISTER["Register the scheduler bean"]
    REGISTER --> CRON{"Cron set to the disabled value?"}
    CRON -- Yes --> INACTIVE(["No task scheduled"])
    CRON -- No --> TASK["Register the cron task with its configured time zone"]
    TASK --> TICK["Cron fires while the server is running"]
    TICK --> RUN["Call TokenCleanupService"]
    RUN --> RESULT{"Did the service throw?"}
    RESULT -- Yes --> ERROR["Log the exception type"]
    RESULT -- No --> END(["Invocation ends"])
    ERROR --> END
~~~

### Transaction and logging

Each run opens its own Spring transaction with a 30-second timeout. Both callers delete from the tables in the same order. Concurrent runs can wait for each other in PostgreSQL, and each counts only the rows it deletes. A failure during either delete rolls back both. The service measures elapsed time with a monotonic clock, including the commit, and builds and logs the result after the commit succeeds. The scheduler logs failures and waits for the next scheduled run. The manual endpoint audits the administrator's UUID and the outcome. The logs contain no token data.

~~~mermaid
sequenceDiagram
    participant Entry as Scheduler or admin controller
    participant Service as TokenCleanupService
    participant Tx as Spring transaction infrastructure
    participant Repo as OneTimeTokenRepository (jOOQ)
    participant DB as PostgreSQL

    Entry->>Service: Run cleanup with SCHEDULED or MANUAL
    Service->>Service: Record start time, monotonic timer and UTC cutoff
    Service->>Tx: Execute cleanup in its own transaction
    Tx->>DB: Begin transaction
    Tx->>Tx: Set the 30-second transaction deadline
    Tx->>Service: Run deletion callback
    loop Password reset then email verification
        Service->>Repo: Delete expired or consumed rows using the same cutoff
        Repo->>DB: DELETE where expires_at <= cutoff OR used_at IS NOT NULL
        alt Delete succeeds
            DB-->>Repo: Deleted row count
            Repo-->>Service: Deleted row count
        else Delete fails or times out
            DB-->>Repo: Error or cancellation
            Repo-->>Service: Exception
            break Abort cleanup
                Service-->>Tx: Propagate exception
                Tx->>DB: Roll back the transaction
                Tx-->>Service: Propagate exception
                Service-->>Entry: Propagate exception
                Entry->>Entry: Log failure
            end
        end
    end
    Service-->>Tx: Return deletion counts from callback
    Tx->>DB: Commit
    alt Commit succeeds
        DB-->>Tx: Commit confirmed
        Tx-->>Service: Return committed counts
        Service->>Service: Measure duration, build result and log counts
        Service-->>Entry: Return TokenCleanupResult
        opt Manual trigger
            Entry->>Entry: Audit admin UUID and return HTTP 200
        end
    else Commit fails
        DB-->>Tx: Commit error
        Tx-->>Service: Propagate exception
        Service-->>Entry: Propagate exception
        Entry->>Entry: Log failure
    end
~~~

### Configuration

The application reads these properties at startup.

| Property | Environment variable | Default |
| --- | --- | --- |
| `app.auth.token-cleanup.enabled` | `TOKEN_CLEANUP_ENABLED` | `true` |
| `app.auth.token-cleanup.cron` | `TOKEN_CLEANUP_CRON` | `0 0 0 * * *` (daily at midnight) |
| `app.auth.token-cleanup.zone` | `TOKEN_CLEANUP_ZONE` | `Europe/Paris` |

Set `enabled=false` to skip scheduler creation. Spring also accepts `-` as a disabled cron expression. See the [local cleanup procedure](../../apps/backend/README.md#checking-token-cleanup-locally) to exercise a scheduled run.

## Further reading

- [Password management](password-management.md) covers reset, change and account deletion.
- [Session-based API authentication](../architecture/ADR-002-session-based-api-auth.md) explains how the session is established.
- [Stable identity](../architecture/ADR-013-authentication-identifiers-and-stable-identity.md) explains the distinction between email, username and UUID.
- API contracts are available in Swagger UI at `/swagger-ui.html`.
