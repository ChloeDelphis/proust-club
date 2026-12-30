# Personal timeline

The frieze places a reader's saved citations along the volumes of the work. Position follows the source page. The saved-citation list remains ordered by save date.

## How it works

~~~mermaid
flowchart LR
    A["Public volume and part boundaries"] --> C["Frieze"]
    B["Reader's quotes and source pages"] --> C
    C --> D["Open a citation or filter by location"]
~~~

In saved citations, the timeline applies the same text and tag filters as the list. It loads matches across all pages so pagination never hides a bookmark. When filters change, the frieze stays in place and retains the previous bookmarks until the new ones arrive. Volume page bounds are computed at corpus import and stored for reuse.

Opening a bookmark shows the [saved citation](quote-save-tags.md). The [location filters](search-frontend.md#location-filters) determine which bookmarks are visible.

For example, saving two different passages on the same page creates two bookmarks at that page. Each opens its own saved citation.

## Public and personal views

Volume and part structure is public. During a corpus search, the frieze shows public match locations instead of personal bookmarks. Signed-in readers see their bookmarks when no corpus search is active.

Clicking anywhere in a marker’s preview area, or pressing Enter or Space while it has focus, opens the corresponding saved citation or search result. For a match outside the current results page, the frieze uses its position in the filtered reading order to load the relevant page without changing the list. The paragraph ID identifies the passage to open.

In both views, hovering over a result highlights its marker without repeating the text. Hovering near a marker highlights the closest passage immediately and shows a centered excerpt after a short pause. Nearby markers share a boundary halfway between them. Keyboard focus shows the excerpt immediately. When the frieze reaches the top of the screen or displays a breadcrumb, the excerpt moves below it.

See [the corpus structure decision](../architecture/ADR-017-public-corpus-structure.md) and [search](search.md).
