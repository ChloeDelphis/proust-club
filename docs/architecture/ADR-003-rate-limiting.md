# ADR-003: Rate limiting — Bucket4j with local storage

## Decision

Use Bucket4j token buckets backed by bounded Caffeine caches. Keep independent IP and normalized-email buckets for login. See [rate limiting](../features/rate-limiting.md) for keys, limits, HTTP responses and proxy assumptions.

## Context and rationale

Rate limiting is required for authentication and search. A hand-written limiter would need to implement concurrency, refill, and bounded key lifecycle. Bucket4j handles refill and concurrent requests. Caffeine limits how many keys stay in memory.

Independent login IP and email buckets prevent attempts spread across accounts from bypassing one combined key. Email buckets are created for submitted values whether or not an account exists, avoiding account-existence-dependent throttling. No hard account lockout is used because an attacker could lock out another user.

## Trade-off

Cache entries expire after twice the refill period. Local state keeps the implementation simple, but limits reset at restart. Revisit distributed storage if multiple instances need shared limits.

## Date

2026-08-02
