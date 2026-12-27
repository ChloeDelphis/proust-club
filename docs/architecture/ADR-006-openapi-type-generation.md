# ADR-006: Generate TypeScript contracts from OpenAPI

## Status

Accepted on 2026-08-01. Updated on 2026-12-26 to describe response types and validation constraints.

## Context

The SPA needs request parameters, response shapes and form constraints that match the Spring API. Copying these independently makes it easy to miss a renamed field or a changed validation rule.

## Decision

Generate TypeScript types and validation constraints from the same OpenAPI snapshot. Commit both generated files. Components access domain types through `src/api/*.ts` and never edit or import `schema.generated.ts` directly.

| Contract | How the frontend represents it |
| --- | --- |
| Requests | Derive bodies and query parameters from generated operations. Some older declarations, including `AdminLoginParams`, remain manual. |
| Responses | Use generated schemas when they describe required fields accurately, as in [jobs.ts](../../apps/frontend/src/api/jobs.ts). When the schema marks guaranteed fields optional, keep an explicit domain type, as in [search.ts](../../apps/frontend/src/api/search.ts) and [auth.ts](../../apps/frontend/src/api/auth.ts). |
| Validation | Extract the supported constraints for each DTO into `validationConstraints.generated.ts` for form validation. Components may import these plain values directly. |

## Consequences

Generated types make many contract changes visible at compile time. Manual declarations still need comparison with the API when a DTO changes. Prefer switching them to generated schemas once the required fields match.

Regeneration requires a running backend. See the [frontend workflow](../../apps/frontend/README.md#api-contracts).
