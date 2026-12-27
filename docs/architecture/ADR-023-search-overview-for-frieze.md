# ADR-023: A lightweight search overview for the frieze

## Status

Accepted on 2026-11-07. Renumbered from ADR-018 on 2026-12-26 to resolve a duplicate identifier.

## Context

The frieze shows the distribution of matches across the entire work, including counts by volume and part and a short preview on hover. The current page of results cannot account for matches on other pages. Fetching every full paragraph would transfer text the frieze never shows.

## Decision

Use a separate public search overview. For each query it returns one marker per matching paragraph, previews of up to five words and counts by volume and part. The browser caches this overview by query and filters the markers locally when the reader zooms.

The paginated search still supplies full paragraphs for reading, highlighting and saving selections. The public overview contains no personal citations or tags.

## Consequences

- The frieze stays independent of result pagination and location filters.
- PostgreSQL still examines candidate paragraphs. Both search requests share the [per-IP limit](../features/rate-limiting.md#default-limits).
- Revisit the unpaginated marker response if the corpus grows substantially.

See [corpus search](../features/search.md) and [the personal timeline](../features/personal-timeline.md).
