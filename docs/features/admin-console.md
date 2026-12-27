# Admin console

The admin area gives the operator a private view of aggregate activity and notification controls. It does not expose individual citations, comments, tags or reading history.

| Task | Where to go |
| --- | --- |
| Review account totals and daily changes | **Vue d’ensemble** at `/admin` |
| Choose which events trigger email | Dashboard [notification preferences](email-notifications.md#admin-notifications) |
| Inspect executions or clean up tokens | [Scheduled jobs](scheduled-jobs.md) at `/admin/jobs` |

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

Only the private CLI can promote the first administrator or reset MFA. See [administrator setup and recovery](../operations/admin-provisioning.md).

## Data and privacy

The dashboard shows totals for users, saved citations and tags, plus daily registrations and deletions. [Notification events](email-notifications.md) contain no user identity or quote content. The [job history](scheduled-jobs.md#execution-history) omits operator identity. The manual cleanup audit log records the initiating administrator’s UUID and outcome.

See [ADR-020](../architecture/ADR-020-admin-console-and-provisioning.md) for the access and provisioning decisions.
