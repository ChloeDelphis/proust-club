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

- Passwords must be 15–128 characters and differ from the account identifiers. The [breach check](../architecture/ADR-011-compromised-password-check.md) runs on creation and updates, with a fail-open policy if the external service is unavailable.
- Passwords are hashed with Argon2id. Credentials are removed from the session principal.

## Security

- CSRF protection remains enabled. The SPA sends the CSRF token with requests that change data.
- Invalid credentials and unknown accounts produce the same login error. See [rate limiting](rate-limiting.md) for request limits.

## Email confirmation

New accounts are usable before and after email confirmation. A confirmation link can be resent. Tokens are hashed at rest, expire after 24 hours and can be consumed only once. Confirmation does not require a session.

[Authentication emails](email-notifications.md#authentication-email) are sent after commit. Readers can request another link if delivery fails.

## Token cleanup

Expired or used tokens are already invalid before [automatic cleanup](scheduled-jobs.md#token-cleanup) removes them.

## Further reading

- [Password management](password-management.md) covers reset, change and account deletion.
- [Session-based API authentication](../architecture/ADR-002-session-based-api-auth.md) explains how the session is established.
- [Stable identity](../architecture/ADR-013-authentication-identifiers-and-stable-identity.md) explains the distinction between email, username and UUID.
