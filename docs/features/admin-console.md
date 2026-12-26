# Admin console

The admin area gives the operator a private view of aggregate activity and notification controls. It does not expose individual citations, comments, tags or reading history.

## Access and MFA

~~~mermaid
flowchart TD
    A["Email and password"] --> B["Verify credentials and admin role"]
    B --> C["Verify TOTP or unused recovery code"]
    C --> D["Open admin session"]
    D --> E["Access protected admin resources"]
~~~

Admin sign-in uses a dedicated endpoint. The ordinary reader login cannot create an admin session. Spring Security checks the admin role on protected API requests.

A TOTP authenticator generates a short code from a shared secret and the current time. The server verifies the code and prevents reuse of an accepted time step. A recovery code can be used once in place of a TOTP code.

Resetting an admin password does not open a session. The next sign-in still requires MFA.

## Provisioning and recovery

The first admin is provisioned through the private operator runbook `private/notes-techniques/admin-bootstrap.md`. A privileged CLI task promotes an already-verified account and displays the authenticator setup details and recovery codes once.

The TOTP secret is encrypted with AES-GCM. Recovery codes are stored as SHA-256 hashes. Provide a stable, base64-encoded 32-byte `ADMIN_MFA_ENCRYPTION_KEY` outside source control and back it up separately from the database. A missing or invalid key prevents MFA provisioning and verification. Replacing the key without re-encrypting the secrets makes them unreadable.

If the authenticator and all recovery codes are lost, the privileged `resetAdminMfa` Gradle task requires `ADMIN_CONFIRM_MFA_RESET=RESET`. Stop all backend instances first and restart afterward. Keep the newly printed setup details private.

## Data and privacy

The dashboard uses aggregate counts. Notification events contain no user identity or quote content. Delivery can be retried, and completed events are purged after 30 days.

## Maintenance history

The shared admin navigation opens `/admin/jobs` for MFA-authenticated administrators. The token and notification purges appear even when scheduling is disabled. Cards show the configured frequency. When history is available, they show the latest start, status, duration and committed deletion count. The API also returns the latest retained success and a theoretical next occurrence for active schedules.

Only the web application schedules the three purges. Startup does not trigger a purge, and one-off CLI commands register none of them.

Use an explicit `Europe/Paris` schedule for new maintenance jobs by default. The page shows a single Paris time note when all schedules use this zone. Otherwise, each exception displays its configured zone. Token cleanup runs at midnight and notification retention at 03:15 Paris time by default. A custom `TOKEN_CLEANUP_ZONE` applies only to the token schedule.

All execution timestamps and date filters use Paris time regardless of the browser or schedule zone. Storage and API instants remain in UTC.

The read-only history cleanup card shows the retention policy and the daily schedule at 03:45 Paris time. One database query counts all stored executions and those past the retention cutoff, and finds the oldest recorded closure. Running rows only count toward the total. For interrupted runs the closure is the detection time. Eligible rows may be waiting for the next pass or exceed its 500-row limit. Check server logs for the outcome of an actual pass. Cleanup creates no history entry and has no manual action.

The history link opens both tracked jobs together at `/admin/jobs/executions`. Selecting a job keeps the status, trigger and date filters and returns to the first page. The selected interval starts at Paris midnight on the first day and excludes Paris midnight after the last day, including on 23-hour and 25-hour days. PostgreSQL orders the matching runs by descending start time and execution UUID before pagination. Each detail lookup checks both job and execution. The views omit operator identity and translate stable error codes.

Open a running execution’s detail to refresh its status. An interruption shows when it was detected, leaving the actual end and duration unknown. If notification retention stops after committing deletions, the UI distinguishes those partial results from a failure without changes. The delivery worker continues to track attempts per outbox event. See [execution history](../architecture/data-model.md#key-decisions-for-maintenance-history) for recovery and retention.

Manual token cleanup requires confirmation. The card displays counts from the response and each attempt refreshes the catalogue and invalidates both global and token history. If the connection drops, check history before retrying.

## Token cleanup

`POST /api/admin/maintenance/token-cleanup` runs the [shared cleanup](auth.md#token-cleanup) synchronously, including when scheduling is disabled. Call it with an admin session established through MFA, the current CSRF header and an empty body. The server chooses which rows to delete.

After commit, HTTP 200 returns `trigger` (`MANUAL`), `status` (`SUCCESS`), UTC ISO 8601 `startedAt` and `finishedAt`, `durationMs` including commit, and the counts `passwordResetTokensDeleted`, `emailVerificationTokensDeleted` and `totalDeleted`. An empty run returns zero counts. Missing authentication with valid CSRF returns 401. Missing admin rights or rejected CSRF returns 403. A failed cleanup returns a generic 500 ProblemDetail.

The audit log records the initiating administrator's UUID and the outcome. See the [local maintenance procedure](../../apps/backend/README.md#checking-token-cleanup-locally) to exercise the endpoint on a disposable database.

See [ADR-020](../architecture/ADR-020-admin-console-and-provisioning.md) for the access and provisioning decisions.
