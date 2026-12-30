# Search interface

One page brings together corpus search and, for signed-in readers, saved-citation search.

Selecting “Proust Club” in the header returns to the initial search across the entire work. It clears the search field, tag filters, volume and part selection, and returns to the first page without signing the reader out.

## Reader flow

~~~mermaid
flowchart LR
    A["Enter a phrase"] --> B{"Search scope"}
    B --> C["Proust corpus"]
    B --> D["My saved citations"]
    C --> E["Open a paragraph or save a passage"]
    D --> F["Open and manage a citation"]
~~~

Corpus search starts at two characters and returns ten results per page. Each result shows about 400 characters centered on the match, keeping words intact and favoring nearby punctuation. In both search results and saved quotes, readers can open the full paragraph and its surrounding context from the passage or its volume and part heading.

The text on the saved-citations button switches between the corpus and personal citations. The adjacent arrow opens a tag selection dialog and switches to saved citations if needed. Changes apply immediately. Closing the dialog keeps the selection. With no tags checked, results include untagged citations. Typing in the tag search only narrows the available choices. Each checked tag narrows the results to citations with every selected tag. Clearing the last tag keeps the reader in saved citations. Returning to the corpus clears the tags. Both transitions preserve the phrase and location.

## Location filters

Volume and part filters combine with the phrase and, for saved citations, all selected tags. Changing location or tags resets pagination. The desktop frieze and the mobile volume drawer share the selection. Markers reflect the active list across all pages. The initial corpus view has no markers, even after sign-in. Breadcrumbs return to a broader location. Volume and part controls also work with the keyboard.

See [corpus search](search.md), [personal timeline](personal-timeline.md) and [quote selections](quote-save-tags.md) for the related behavior.
