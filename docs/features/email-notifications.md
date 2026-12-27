# Email delivery

A reader who requests a password reset and an administrator who subscribes to account events receive email through different delivery paths.

| Aspect | Authentication email | Admin notification |
| --- | --- | --- |
| Purpose | Email confirmation or password reset | Registration or account deletion |
| Delivery request | In-memory event sent after commit | PostgreSQL outbox row committed with the account change |
| After a delivery failure | The reader can request another link | The worker schedules another attempt |
| Retention | [Token cleanup](scheduled-jobs.md#token-cleanup) | [Completed event cleanup](scheduled-jobs.md) |

## Authentication email

The server waits until the token transaction commits before contacting SMTP. A rollback sends no link. A process interruption or SMTP failure can lose the message. The account change remains committed. See [ADR-019](../architecture/ADR-019-after-commit-mail-delivery.md).

## Admin notifications

When the corresponding preference is enabled, the transaction records an event in `admin.admin_notification_outbox`. It contains the event type and delivery state, without the reader’s identity or saved text.

~~~mermaid
flowchart TD
    A["Committed event"] --> B["Worker claims a due event"]
    B --> C{"Still enabled?"}
    C -->|No| D["Mark suppressed"]
    C -->|Yes| E{"Recipient found and SMTP accepted?"}
    E -->|Yes| F["Mark sent"]
    E -->|No| G["Schedule retry"]
    G --> B
    D --> H["Eligible after retention period"]
    F --> H
~~~

The worker runs with a 30-second delay between passes. It claims up to ten events per pass, one at a time. Each claim lasts three minutes. The worker resolves the recipient at delivery time. A missing recipient or send failure delays the next attempt by 2, 4, 8, 16, 32 and then 60 minutes.

Turning off a notification type closes its outstanding events. A populated `sent_at` therefore means processing ended, including suppression. A crash between SMTP acceptance and recording success can cause another attempt.

The [daily cleanup](scheduled-jobs.md) uses `sent_at` to determine eligibility. The worker records attempts per event and does not appear in job history.
