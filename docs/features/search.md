# Corpus search

Readers search for a remembered phrase across the seven volumes. Results are paragraphs containing the phrase, ordered as they appear in the work.

## From query to result

~~~mermaid
flowchart TD
    A["Phrase and optional volume or part"] --> B["PostgreSQL finds matching paragraphs"]
    B --> C["Return a page of paragraphs and match positions"]
    C --> D["Show an excerpt with the match highlighted"]
    D --> E["Open the paragraph or save a selection"]
~~~

The search uses case-insensitive substring matching. Special pattern characters are escaped so readers can search for them literally. A trigram index supports the search in PostgreSQL.

Match offsets use UTF-16 code units, as in Java and JavaScript. They let the interface highlight the match and keep selections tied to the original paragraph.

## Navigation

Volume and part filters apply before pagination and counting. The [search interface](search-frontend.md) also offers a saved-citation search for signed-in readers.

The frieze uses a separate, unpaginated corpus overview with lightweight markers and counts. It stays independent of the result page and location filters. See [the overview decision](../architecture/ADR-018-search-overview-for-frieze.md).

Search and overview share the per-IP limit described in [rate limiting](rate-limiting.md).
