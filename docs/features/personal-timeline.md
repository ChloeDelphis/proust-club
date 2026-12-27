# Personal timeline

The frieze places a reader's saved citations along the volumes of the work. Position follows the source page. The saved-citation list remains ordered by save date.

## How it works

~~~mermaid
flowchart LR
    A["Public volume and part boundaries"] --> C["Frieze"]
    B["Reader's quotes and source pages"] --> C
    C --> D["Open a citation or filter by location"]
~~~

The timeline loads all of the signed-in reader's quotes so every bookmark can be placed. Volume page bounds are computed at corpus import and stored for reuse.

Opening a bookmark shows the [saved citation](quote-save-tags.md). The [location filters](search-frontend.md#location-filters) determine which bookmarks are visible.

For example, saving two different passages on the same page creates two bookmarks at that page. Each opens its own saved citation.

## Public and personal views

Volume and part structure is public. During a corpus search, the frieze shows public match locations instead of personal bookmarks. Signed-in readers see their bookmarks when no corpus search is active.

See [the corpus structure decision](../architecture/ADR-017-public-corpus-structure.md) and [search](search.md).
