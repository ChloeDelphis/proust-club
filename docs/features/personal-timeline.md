# Personal timeline

The frieze places a reader's saved citations along the volumes of the work. Position follows the source page. The saved-citation list remains ordered by save date.

## How it works

~~~mermaid
flowchart LR
    A["Public volume and part boundaries"] --> C["Frieze"]
    B["Reader's quotes and source pages"] --> C
    C --> D["Open a citation or filter by location"]
~~~

The frieze shows the entire filtered result set across all pages. Changing pages leaves the markers in place. Changing the search scope or filters clears obsolete markers while the volume and part structure stays visible.

Opening a bookmark shows the [saved citation](quote-save-tags.md). The [location filters](search-frontend.md#location-filters) determine which bookmarks are visible.

For example, saving two different passages on the same page creates two bookmarks at that page. Each opens its own saved citation.

## Public and personal views

Volume and part structure is public. Signing in alone neither loads nor displays personal bookmarks. An empty or one-character corpus query shows only the structure, as does a search with no results.

Corpus search shows one marker per matching paragraph. Only the saved-citations view requests personal bookmarks. It applies the same text and tag filters as the list, including when the search field is empty. Both views narrow the markers to the selected volume or part.

Clicking anywhere in a marker’s preview area, or pressing Enter or Space while it has focus, opens the corresponding saved citation or search result. For a match outside the current results page, the frieze uses its position in the filtered reading order to load the relevant page without changing the list. The paragraph ID identifies the passage to open.

In both views, hovering over a result highlights its marker without repeating the text. Hovering near a marker highlights the closest passage immediately and shows a centered excerpt after a short pause. Nearby markers share a boundary halfway between them. Keyboard focus shows the excerpt immediately. When the frieze reaches the top of the screen or displays a breadcrumb, the excerpt moves below it.

See [the corpus structure decision](../architecture/ADR-017-public-corpus-structure.md) and [search](search.md).
