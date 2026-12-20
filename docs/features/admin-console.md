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

## Token cleanup

`POST /api/admin/maintenance/token-cleanup` runs the [shared cleanup](auth.md#token-cleanup) synchronously, including when scheduling is disabled. Call it with an admin session established through MFA, the current CSRF header and an empty body. The server chooses which rows to delete.

After commit, HTTP 200 returns `trigger` (`MANUAL`), `status` (`SUCCESS`), UTC ISO 8601 `startedAt` and `finishedAt`, `durationMs` including commit, and the counts `passwordResetTokensDeleted`, `emailVerificationTokensDeleted` and `totalDeleted`. An empty run returns zero counts. Missing authentication with valid CSRF returns 401. Missing admin rights or rejected CSRF returns 403. A failed cleanup returns a generic 500 ProblemDetail.

The audit log records the initiating administrator's UUID and the outcome. See the [local maintenance procedure](../../apps/backend/README.md#checking-token-cleanup-locally) to exercise the endpoint on a disposable database.

See [ADR-020](../architecture/ADR-020-admin-console-and-provisioning.md) for the access and provisioning decisions.
