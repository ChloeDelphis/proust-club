# Corpus import

Search and the frieze use the same fixed edition of *À la recherche du temps perdu*. The UTF-8 [source file](../../corpus/proust_text.txt) identifies `proust.page` in its header. Its page numbers determine where passages and bookmarks appear.

## First import

Start PostgreSQL, then run `./gradlew importProust` from `apps/backend` as described in [Getting started](../../README.md#getting-started). The command starts a non-web context and exits after import. There is no HTTP import endpoint.

~~~mermaid
flowchart LR
    A["Source file"] --> B["Parse paragraphs and pages"]
    B --> C["Assign parts and volumes"]
    C --> D["Insert paragraphs"]
    D --> E["Compute volume page bounds"]
~~~

## From source lines to reading order

1. The parser skips the preamble until a section marker such as `001 | …`. A three-digit page number on its own changes the page. A section titled `Fin` ends the text.
2. Blank lines and page or section changes close the current paragraph. The parser joins its lines with spaces and skips recognized editorial headings.
3. Flyway seeds seven volumes and 25 parts. Each paragraph belongs to the part with the latest starting page at or before its page. That part supplies the volume. Positions start at one and continue across volumes.
4. One transaction inserts the paragraphs and computes each volume’s minimum and maximum page for the [frieze](personal-timeline.md).

## Reimporting

The command skips import if `corpus.paragraphs` already contains rows. Running it again does not refresh the text.

> **Warning** — [Saved quotes](quote-save-tags.md) refer to paragraph IDs and exact text offsets. Test a revised source in a fresh database. Before replacing a populated corpus, plan how to preserve those references and verify a restorable backup.

[Corpus tables](../architecture/data-model.md#corpus) · [Search behavior](search.md)
