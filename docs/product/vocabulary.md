# Vocabulary

Canonical terms for the product, code and API.

## Volume

One of the seven books of _À la recherche du temps perdu_, such as _Du côté de chez Swann_. Stored in `volumes`.

## Part

A named section within a volume, such as _Combray_. The work has 25 parts. Stored in `parts`.

## Paragraph

A block of text delimited by blank lines in the source file. It is the unit of search, navigation and quote selection. Stored in `paragraphs`.

## Position

The unique, one-based reading-order index of a paragraph across the work. Used to order search results and navigate the corpus.

## Quote selection

A passage saved by a reader within one paragraph. It contains the paragraph ID, selected text and offsets, with an optional comment and tags. Stored in `quote_selections`.

## Tag

A personal label used to organize saved quotes. A tag belongs to one user and can be attached to several quotes. Stored in `tags`.

See the [data model](../architecture/data-model.md) for table relationships.
