# Rate limiting

Proust Club uses Bucket4j token buckets to limit repeated requests. Buckets refill over time and are stored in bounded, in-memory caches. Limits are configured under `rate-limit` in `application.yml`.

## Default limits

| Operation | Key | Capacity and refill period |
| --- | --- | --- |
| Reader and admin login | IP and submitted email, independently | 10/minute and 5/5 minutes |
| Registration | IP | 5/hour |
| Corpus search and overview | IP | 60/minute |
| Reset request | IP and submitted email, independently | 5/hour and 3/15 minutes |
| Reset confirmation | IP | 5/hour |
| Password change | Account | 5/15 minutes |
| Confirmation email resend | Account | 3/15 minutes |
| Account deletion | Account | 3/15 minutes |

Login checks both buckets to limit attempts from one IP and attempts against one email across multiple IPs. Submitted emails are normalized even when no account exists. Authenticated operations use the account UUID.

## When a limit is reached

The API returns `429 Too Many Requests` with a `Retry-After` delay. The `ProblemDetail` response omits the exhausted bucket. The email-resend response can also indicate when the next request will be available after the final available token is used.

Rate-limit logs identify the operation and key type. Login outcomes are logged separately without credentials or account identifiers.

## Deployment limits

Each instance keeps its own buckets. The backend reads the client IP from the connection and ignores forwarded headers. Before deploying behind a proxy, check how it strips and sets those headers.

See [ADR-003](../architecture/ADR-003-rate-limiting.md) for the choice of independent buckets.
