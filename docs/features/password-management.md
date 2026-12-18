# Password management

Readers can reset a forgotten password by email or change it while signed in. Account deletion also requires the current password.

## Reset a forgotten password

~~~mermaid
flowchart TD
    A["Request a reset by email"] --> B["Show the same confirmation for any address"]
    B --> C["If the account exists, send a one-time link"]
    C --> D["Validate the new password and consume the token"]
    D --> E["Open a new session and expire other sessions"]
~~~

Reset tokens expire after 30 minutes. Only their SHA-256 hashes are stored. A new request replaces the previous unused token. Consumption is atomic, so concurrent requests cannot use the same token twice.

## Token lifecycle

The new password is checked before the token is consumed. A rejected password can be corrected using the same link. Invalid, expired and used tokens share the same error. Password checks follow the [authentication policy](auth.md#password-policy).

## Change password while signed in

The backend rechecks the current password, validates the replacement and expires the account's other sessions. The session making the change stays active.

The [session invalidation decision](../architecture/ADR-010-session-invalidation.md) describes the in-memory registry and its single-instance limitation. Expiration takes effect on the next request.

## Account deletion

The account page asks for the current password and confirmation of the irreversible action. The backend takes the account UUID from the session, rechecks the password and deletes the account in a transaction.

Cascading foreign keys remove personal quotes, comments, tags and authentication tokens. The shared corpus remains intact. Active sessions are expired and the current session is cleared. See [permanent account deletion](../architecture/ADR-018-permanent-account-deletion.md).

## Protection

CSRF protection applies to reset requests and confirmation. The reset request always gives the same response for known and unknown addresses. Limits vary by operation and are listed in [rate limiting](rate-limiting.md).

Admin password reset does not open a session. The admin must sign in again with MFA. See [admin console](admin-console.md).

API contracts are available in Swagger UI at `/swagger-ui.html`.
