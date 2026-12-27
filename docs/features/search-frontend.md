# Search interface

One page brings together corpus search and, for signed-in readers, saved-citation search.

## Reader flow

~~~mermaid
flowchart LR
    A["Enter a phrase"] --> B{"Search scope"}
    B --> C["Proust corpus"]
    B --> D["My saved citations"]
    C --> E["Open a paragraph or save a passage"]
    D --> F["Open and manage a citation"]
~~~

Corpus search starts at two characters and returns ten results per page. Each result shows the match in an excerpt. Opening it reveals the full paragraph and reading context.

Signed-in readers can switch to saved citations. The phrase is preserved when switching scopes. An empty phrase shows all saved citations within the active filters.

## Location filters

Volume and part filters combine with the phrase and, for saved citations, the selected tag. Changing location resets pagination. The desktop frieze and the mobile volume drawer share the selection. Selecting a location narrows the list and the visible markers together. Breadcrumbs return to a broader location. Volume and part controls also work with the keyboard.

See [corpus search](search.md), [personal timeline](personal-timeline.md) and [quote selections](quote-save-tags.md) for the related behavior.
