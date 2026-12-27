# ADR-005: Authentication — server-side session vs JWT

## Decision

**Server-side HTTP session** (Spring Security's native `HttpSession`) with an `HttpOnly` cookie, for the MVP.

## Context

### Option A — Server-side HTTP session
The current application stores sessions in memory. The browser receives an `HttpOnly` session cookie (`JSESSIONID`) with `SameSite=Strict`. Local development uses HTTP. In production, serve the application over HTTPS and verify that the cookie carries `Secure`, especially behind a TLS-terminating proxy. `SameSite=Strict` complements Spring Security’s CSRF protection.

[Session authentication](ADR-002-session-based-api-auth.md) persists the security context in the standard servlet session. A shared session store would require a separate deployment decision.

### Option B — JWT in an HttpOnly cookie
A signed JWT is issued at login and stored in an `HttpOnly` cookie. The backend validates the signature on every request, with no server-side state.

## Comparison

| Criterion | Server session (Spring Security) | JWT cookie |
|---|---|---|
| Implementation complexity | Low — native Spring Security | Medium — issuance, validation, refresh |
| Session revocation | Trivial (delete the session) | Complex (blacklist, or short-lived + refresh tokens) |
| Horizontal scaling | Requires session affinity or shared storage | Stateless, nothing to share |
| CSRF | Spring Security protects session requests | Still required because browsers send cookies automatically |

## Why server-side session

The application is served by a single instance. The frontend is the only client. There is no need for statelessness right now. This choice makes it possible to move on product value without dealing with key rotation, refresh tokens, or fine-grained expiration.

## Reconsider if

- **Mobile app** — mobile clients handle Bearer tokens better than session cookies.
- **Public API** — third-party clients need access without a browser.
- **Microservices** — multiple services need to validate identity without sharing a session.
- **External OAuth** — integrating an OAuth2 provider (Google, GitHub) doesn't by itself require JWT: the app can authenticate via OAuth and still keep a classic server session for the rest of the app. The actual driver for JWT is the criteria above (mobile, public API, microservices), not OAuth itself.

Spring Security supports JWT as a resource server (`oauth2ResourceServer`). Business contracts (resource shapes) could stay stable through a migration to JWT, but login/logout/CSRF behavior and the client layer (handling a token instead of a session cookie) would necessarily change — not a transparent migration.

## Date

2026-06-26
