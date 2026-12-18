# Paragraph context

Readers can expand the text around a search result or saved citation one paragraph at a time.

~~~mermaid
flowchart LR
    A["Earlier paragraphs"] --> B["Center text"]
    B --> C["Later paragraphs"]
~~~

The arrows load more neighbors in the same volume, up to 20 in each direction. The controls stop at the volume boundary or the request limit.

## How context is loaded

The public context endpoint uses the center paragraph's ID and returns neighboring paragraphs in reading order. It excludes the center text. Search results already contain the full paragraph; the saved-citation view currently shows the saved selection in the center.

Each expansion requests the larger window. The response indicates whether more neighbors exist on either side. Reading context is public, while saved citations remain private.

See [quote selections and tags](quote-save-tags.md) for the saved-citation view and [search](search.md) for corpus results. The API contract is available in Swagger UI at `/swagger-ui.html`.
