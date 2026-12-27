# ADR-020: Admin console authentication and provisioning

## Status

Accepted — 2026-11-20.

## Decision

Keep the [admin console](../features/admin-console.md) in the React application. Spring Security requires `ROLE_ADMIN` on `/api/admin/**` except for the dedicated sign-in endpoint. The server verifies the password and a second factor together. Neither reader login nor password reset can establish an admin session.

Restrict initial promotion and MFA recovery to a [private CLI](../operations/admin-provisioning.md). There is no public promotion endpoint or email-only MFA bypass. Keep the encryption key outside the database and reject verification when the [stored secret](data-model.md#admin-and-maintenance-data) cannot be read.

## Rationale

The console serves one operator. Reusing the existing application avoids a separate authentication system. Requiring MFA on every admin sign-in, including local development, closes the password-only path through ordinary sessions.

The operator needs aggregate activity counts. Recording a deletion in the account transaction preserves the count without retaining the deleted reader’s identity. The [notification outbox](../features/email-notifications.md#admin-notifications) likewise carries no personal content.

## Consequences

- Losing access to all second factors requires privileged operator intervention.
- A separate subdomain or IP allowlist could restrict network access further. Enforce any future allowlist at a trusted proxy and keep backend authorization in place.
- Session duration analytics and per-user inspection remain out of scope.
