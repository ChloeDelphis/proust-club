# ADR-018: Permanently delete accounts and private data

## Decision

[Account deletion](../features/password-management.md#account-deletion) permanently removes the account and its private data. PostgreSQL cascades the deletion to owned rows and preserves the shared corpus.

## Rationale

Soft deletion or retaining personal records would leave citations, comments, or tags recoverable after a user requests deletion. These records are private and have no shared-community or billing use in the MVP, so permanent deletion is the simplest policy that matches the feature's promise. Cascading foreign keys keep the data rule explicit and atomic at the database boundary.

## Consequences

The application records the deleted account UUID for traceability. Logs must exclude email addresses, tokens, passwords and personal content. Historical events follow the hosting environment’s retention policy and are not rewritten on deletion.
