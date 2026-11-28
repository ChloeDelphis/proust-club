# Auth — Technical Design

API contracts are documented in Swagger (`/swagger-ui.html`).

## Identity and sessions

- Email is the authentication identifier (trimmed and lowercased).
- Username is an optional public identity.
- UUID is the stable internal identity.
- Authentication relies on HTTP sessions and Spring Security.
- Registration and successful password reset automatically establish a session.
- Credentials must never be exposed in API responses or retained in session principals.
- Password reset bypasses `AuthenticationManager` and must explicitly erase credentials before persisting the session.

See ADR-002 and ADR-013.

## Password policy

- 15–128 characters, without composition rules.
- Must differ from the normalized email (case-insensitive).
- Compromised passwords are rejected using HIBP's k-anonymity API.
- HIBP checks apply to password creation and updates, not login.
- HIBP failures are fail-open.
- Backend validation is authoritative.

`PasswordBreachChecker` must not be exposed as a Spring Security `CompromisedPasswordChecker` bean, to prevent automatic checks during login.

See [Password management](password-management.md).

## Security

- CSRF protection remains enabled.
- Registration, login and confirmation-email resending are rate-limited.
- Unknown accounts and incorrect passwords produce indistinguishable login errors.
- User resolution must remain within `AuthenticationManager` to preserve timing-attack mitigation.

See ADR-002, ADR-003, ADR-013 and [Rate limiting](rate-limiting.md).

## Email confirmation

- New accounts start unconfirmed but remain fully usable.
- Users can request a new confirmation email.
- Confirmation does not require an authenticated session.
- Tokens use 256-bit secure randomness, SHA-256 hashing at rest, atomic single-use consumption and a 24-hour expiration.
- Confirmation and password-reset tokens are stored separately.
- Invalid, expired and consumed tokens produce the same error.
- Emails are sent after transaction commit. Delivery is best-effort, without automatic retries.
- Mail delivery failures must not expose recipient addresses or account existence.

## Frontend

- Authentication and email-confirmation state reflect the backend's current-user response.
- Users are informed of their unconfirmed email status and can request another confirmation link.
- Forms provide accessible validation and error feedback.
- Shared design tokens are used across authentication pages.
