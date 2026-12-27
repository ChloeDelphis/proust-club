# Scheduled jobs

Open **Administration → Traitements planifiés** at `/admin/jobs` with an [admin session](admin-console.md#access-and-mfa). The catalogue shows each schedule and the most recent retained result. A schedule can be active even if the last run failed.

| Cleanup | Default time in Paris | Eligible rows by default | Manual run | Where to check |
| --- | --- | --- | --- | --- |
| Tokens | 00:00 | Expired or used [tokens](#token-cleanup) | Yes | Execution history |
| Notifications | 03:15 | [Completed admin events](email-notifications.md#admin-notifications) older than 30 days | No | Execution history |
| History | 03:45 | Finished or detected as interrupted more than 90 days ago | No | Retention card and server logs |

> **Important** — Only the web application schedules these purges. Startup reconciles abandoned records without running cleanup. A missed run waits for the next scheduled or manual invocation. Run one web instance at a time, including during deployments.

## Token cleanup

[Password reset](password-management.md#reset-a-forgotten-password) and [email confirmation](auth.md#email-confirmation) have different validity periods. Scheduled and manual runs use one UTC cutoff. They delete rows with `expires_at` at or before that instant or a non-null `used_at`, first in `identity.password_reset_tokens` and then in `identity.email_verification_tokens`. Concurrent runs can wait on database locks. Each counts only rows it deletes.

### Manual token cleanup

**Exécuter** opens a confirmation. Confirming permanently removes eligible tokens across all accounts, even when automatic cleanup is disabled. The server chooses the rows. The result shows the counts for password resets and email verification, plus their total.

If the connection drops, look for a manual run in the history before retrying. The response includes commit time. The stored duration stops just before the final history write, so it can be shorter.

## Execution history

Open **Historique des exécutions** to see both tracked jobs, newest first. Filter by job, status, trigger or dates. Both dates include the entire Paris day, even across daylight saving changes. Switching jobs keeps the filters and resets the page. Each page contains up to ten rows. No retained history can mean that earlier records expired.

| Recorded status | How to read the detail |
| --- | --- |
| `RUNNING` | The start was recorded. Refresh the detail to check whether the run finished. |
| `SUCCESS` | The final transaction committed. Zero deletions is a valid result. |
| `FAILED` | Check the error and counters. A partial failure means earlier notification batches committed. The failure filter includes both cases. |
| `INTERRUPTED` | The server detected an unfinished record after restart. Actual end time and duration are unknown. Earlier committed batches still count. |

## Failure and recovery

If the initial history insert fails, cleanup never starts. Token cleanup uses one transaction for both tables, with a 30-second timeout. Notification cleanup commits up to 20 batches of 500 rows. Each transaction saves its deletion counts with the deletions. If batch three fails after two full batches, 1,000 deletions remain committed.

Failure recording cannot overwrite a committed success. If recording fails, the row can stay open until restart. The independent start and failure transactions each have a five-second timeout. Progress and success share the purge transaction’s timeout. These limits exclude connection acquisition and network recovery. See [ADR-022](../architecture/ADR-022-maintenance-execution-history.md#transaction-sequence) for the sequence.

### Startup reconciliation

After the web application becomes ready, a background task marks up to 100 unlocked `RUNNING` rows started before the startup cutoff as `INTERRUPTED`. It has a five-second cancellation deadline and a five-second transaction timeout. Remaining rows wait for another restart. [Overlapping instances](../architecture/ADR-022-maintenance-execution-history.md#deployment-assumption) could incorrectly mark a live run as interrupted.

## Retention

The read-only card counts all rows in `maintenance.job_executions`, including running jobs. The eligible count is a subset of that total. The oldest date and its age use the time of detection for interrupted runs.

The daily pass skips locked rows and deletes up to 500 eligible records. It logs the outcome without creating a history entry for itself. If the backlog keeps growing, check server availability and the logged deletion count.

## Configuration

| Environment variable | Default | Effect |
| --- | --- | --- |
| `TOKEN_CLEANUP_ENABLED` | `true` | Set to `false` to omit the token scheduler. |
| `TOKEN_CLEANUP_CRON` | `0 0 0 * * *` | Set to `-` to disable the trigger. |
| `TOKEN_CLEANUP_ZONE` | `Europe/Paris` | Applies only to the token schedule. |
| `ADMIN_NOTIFICATION_RETENTION_DAYS` | `30` | Completed notification retention in days. |
| `JOB_EXECUTION_RETENTION_DAYS` | `90` | Execution retention in days. |

Use `Europe/Paris` explicitly for new jobs. The catalogue shows a shared Paris time note when all schedules use it and labels exceptions individually otherwise. Execution times and date filters always use Paris time. API instants use UTC. The next occurrence calculated by the server is theoretical.

[Verify the jobs locally](../operations/maintenance-verification.md) · [Application role permissions](database-schemas.md#application-role)
