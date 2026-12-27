# ADR-021: PostgreSQL schemas by domain

## Status

Accepted — 2026-11-22.

## Decision

Group application tables by domain. jOOQ qualifies table references so queries do not depend on the connection’s search path. See the [schema map](data-model.md#postgresql-schemas) and [database permissions](../features/database-schemas.md#access-and-migrations).

## Context and consequences

A single schema made ownership hard to see. V17 moves existing tables in place, preserving data and cross-schema foreign keys. A forward migration keeps the checksums of V1–V16 valid for databases that already applied them.

2026-12-20 — V18 places execution history in `maintenance` because purges span identity and notification data. The admin console is one consumer of this operational history.
