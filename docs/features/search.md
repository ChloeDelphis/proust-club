# Corpus search

Readers search for a remembered phrase across the seven volumes. The [corpus import](corpus-import.md) establishes reading order. Results are paragraphs containing the phrase, ordered as they appear in the work.

## From query to result

~~~mermaid
flowchart TD
    Q["Search phrase"] --> P["Paginated search"]
    Q --> O["Whole-corpus overview"]
    L["Optional volume or part"] --> P
    P --> F["Filter before counting and paging"]
    F --> R["Full paragraphs and match offsets in reading order"]
    O --> M["Markers and counts across all volumes"]
~~~

The search uses case-insensitive substring matching. Special pattern characters are escaped so readers can search for them literally. A trigram index supports the search in PostgreSQL.

Match offsets use UTF-16 code units, as in Java and JavaScript. They let the interface highlight the match and keep selections tied to the original paragraph.

## Results and overview

The [search interface](search-frontend.md) uses full paragraphs for reading and selecting text. The [frieze](personal-timeline.md#public-and-personal-views) receives lightweight markers independently of the current page. [ADR-023](../architecture/ADR-023-search-overview-for-frieze.md) explains why the overview uses a separate query.

Both requests share the [per-IP limit](rate-limiting.md#default-limits).
