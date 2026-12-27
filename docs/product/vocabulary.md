# Vocabulary

Canonical terms for the product, code and API.

## Volume

One of the seven books of _À la recherche du temps perdu_, such as _Du côté de chez Swann_.

## Part

A named section within a volume, such as _Combray_. The work has 25 parts.

## Paragraph

A block of source text bounded by a blank line, page change or section marker during [import](../features/corpus-import.md). It is the unit of search, navigation and quote selection.

## Position

The unique, one-based reading-order index of a paragraph across the work. Used to order search results and navigate the corpus.

## Quote selection

A passage saved from a single paragraph. The interface calls it a citation and the API calls it a quote selection. Readers can add a comment and tags.

## Tag

A personal label used to organize saved quotes. A tag belongs to one user and can be attached to several quotes.

## List

A label used when preparing a new collection of citations. The saved name becomes a personal tag. A citation can appear in several lists through its tags.

## Frieze and bookmark

The frieze is the interactive timeline of volumes and parts. A bookmark represents a saved citation at its source page. During corpus search, match markers show the distribution of results. See the [personal timeline](../features/personal-timeline.md).

See the [data model](../architecture/data-model.md) for table relationships.
