# Search — Technical Design

How phrase search works in Proust Club: from user input to highlighted paragraph.

The public search accepts optional `volumeId` and `partId` filters. Both are applied before pagination and counting, so `total` describes the filtered result set. `partId` must be a positive identifier; when combined with `volumeId`, both filters apply.

---

## The search unit: one paragraph, one row

The corpus is stored with one paragraph per database row. Blank lines in the source text mark paragraph boundaries; everything between two blank lines becomes a single `text` column value.

The importer skips standalone editorial cover and byline repetitions found between section markers (the repeated work and volume titles, plus `Marcel Proust`). It matches complete lines only, so these phrases remain in searchable paragraphs when they occur as part of literary text. The versioned source file is kept intact. `ParagraphParserTest` covers both the skipped headers and preservation of the same words inside prose.

This makes the search result natural: a query returns a paragraph, which is already a coherent reading unit. There is no need to reassemble chunks or deal with cross-boundary matches.

---

## Why ILIKE and not full-text search

The core use case is *"I remember this phrase"* — the user pastes something they have read. This calls for **substring matching**, not relevance ranking.

PostgreSQL full-text search (`tsvector` / `tsquery`) tokenizes and stems the input. It is well-suited for keyword search across documents, but it does not guarantee that the exact phrase appears in the result, and it does not give back a character offset usable for highlighting.

ILIKE matches the literal string, case-insensitively, and returns the exact position. That is what we need.

```sql
WHERE text ILIKE '%petite madeleine%'
```

The tradeoff: ILIKE without an index scans every row. This is where `pg_trgm` comes in.

---

## pg_trgm: making ILIKE fast

A trigram is a sequence of three consecutive characters. `pg_trgm` decomposes each text value into its trigrams and stores them in a GIN index. When PostgreSQL evaluates an ILIKE pattern, it can intersect the trigrams of the search term against the index to quickly identify candidate rows, then apply the full ILIKE check only on those.

```sql
-- Flyway V3
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX paragraphs_text_trgm_idx ON paragraphs USING GIN (text gin_trgm_ops);
```

At 5 000 paragraphs the gain is modest. At 50 000 it becomes necessary. Adding the index from the start costs nothing and avoids a migration under load later.

---

## Computing offsets

The frontend needs to know exactly where in the paragraph text the match starts and ends, in order to split the string into three parts: before / match / after.

PostgreSQL's `strpos()` returns a **1-based** character position. We subtract 1 to get a **0-based** character index, then convert that index to a **0-based UTF-16 code-unit offset** with `String.offsetByCodePoints`. This is the index unit used by Java `String.substring()` and JavaScript `String.slice()`, so supplementary characters before the match do not shift the highlight or saved quote.

```sql
strpos(lower(p.text), lower('petite madeleine')) - 1  AS start_offset
```

`end_offset` is derived in the application layer in the same UTF-16 code-unit unit:

```java
int endOffset = startOffset + query.length();
```

The calculation assumes case conversion preserves the match's character positions and length in the supported corpus. Search tests cover a supplementary character before a match to protect the PostgreSQL-character-to-UTF-16 conversion and the frontend's use of the returned range.

One edge case handled explicitly: the characters `%`, `_`, and `\` have special meaning in SQL LIKE patterns. They are escaped before the query is built.

---

## Response shape

Each search hit includes everything the frontend needs to display the result in context:

| Field | Source | Purpose |
|---|---|---|
| `text` | `paragraphs.text` | Full paragraph for display |
| `startOffset` | `strpos()` − 1 | Start of highlight (0-based, inclusive) |
| `endOffset` | startOffset + query length | End of highlight (0-based, exclusive) |
| `volume` | `volumes.title` | Location breadcrumb |
| `part` | `parts.title` | Location breadcrumb |
| `pageNumber` | `paragraphs.page_number` | Position in the work |

Results are ordered by `paragraphs.position`, which reflects the reading order of the work.

### Corpus overview for the frieze

`GET /api/search/overview?q=...` supplies the unpaginated corpus distribution used by the frieze during an active corpus search. It returns one lightweight marker per matching paragraph (`paragraphId`, `volumeId`, `partId`, `pageNumber`, and `previewText`), plus counts grouped by volume and part. `previewText` contains at most five words around the first occurrence of the query, with ellipses when surrounding text was omitted. It does not return full paragraph text or personal tags. The separation from paginated full-text search is recorded in [ADR-018](../architecture/ADR-018-search-overview-for-frieze.md).

The list endpoint remains paginated and continues returning complete paragraphs for the visible result page. The overview is independent of page, tome, and part filters: the frieze fetches it once per query, then filters markers locally as the user zooms into a tome or part. This keeps the full-corpus distribution stable while navigating and avoids repeating all markers for each result-list page.

Note: `paragraphs` holds both `part_id` and `volume_id` directly (denormalized). The JOIN to `volumes` goes straight from `paragraphs`, not through `parts`.

---

## Rate limiting

`GET /api/search` is rate-limited per client IP (60 requests/minute by default) — see [Rate limiting](rate-limiting.md).
`GET /api/search/overview` uses the same per-IP limit.

## Manual verification

- Re-import the source corpus into a clean local database; confirm standalone editorial titles and bylines do not become paragraphs, the seven canonical volume titles remain available in navigation metadata, and volume page ranges remain correct.
- Search `temps perdu`; confirm results contain literary passages rather than a standalone work title, while occurrences inside prose remain searchable.
- Search a known phrase with no location filter, then with `volumeId` and `partId`; confirm each result belongs to the selected scope and `total` reflects the filtered count before pagination.
- Call `GET /api/search/overview` for a known phrase; confirm each matching paragraph has one marker, volume/part counts sum to `total`, previews contain no more than five words, and no full paragraph text or tags are returned. Confirm an unknown phrase returns empty markers and counts.
- Confirm `partId=0` returns `400`, while omitting `partId` preserves the existing search behavior.
