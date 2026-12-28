# Quote selections and tags

Readers can save a passage from a single Proust paragraph, organize it with personal tags and revisit it from their saved citations. A quote can be saved without tags.

## Saving a quote

```mermaid
flowchart TD
    A["Select a passage in a search result or its detail view"] --> B["Confirm with optional tags"]
    B --> C["Backend checks the session and the passage"]
    C --> D["Save the quote and tag associations in one transaction"]
    D --> E["Show confirmation"]
```

The selection is extended to word boundaries. For signed-in readers, tags are staged until the quote is confirmed. Visitors can prepare a selection, then sign in or register. The draft stays in memory during authentication and requires confirmation before saving. Reloading the page discards it. When saving from the search excerpt, visitors can also prepare a new list name. If that name already exists, they are asked to choose another.

The tag picker offers guidance for creating a first tag only when the reader has no saved tags, no tags selected for this quote and an empty search field.

In the search detail view, only the proposed quote stays highlighted while the reader chooses tags or considers signing in. Cancelling either step or encountering a save error restores the text selection so the reader can adjust it or try again.

The backend derives the owner from the session and checks that the selected text exactly matches the paragraph at the supplied offsets. An invalid selection is rejected. A failure while creating the quote or its tags rolls back the transaction.

The saved text and its location stay fixed. If a phrase occurs twice in the same paragraph, its [offsets](../architecture/data-model.md#personal-library-and-identity) identify the exact occurrence selected.

## Managing saved citations

- Readers can browse and filter their quotes by text, tag, volume or part. The [personal timeline](personal-timeline.md) locates quotes in the work.
- The detail view shows the saved text and can reveal neighboring paragraphs using the [reading context](paragraph-context.md). It also lets readers edit the private comment and change tags. Comment changes are saved when the view closes.
- A quote can have up to 20 tags. Tag names are trimmed and unique per user, ignoring case. Adding a tag to a quote reuses an existing name or creates it. Explicitly creating a new tag with an existing name returns a conflict. Changes to tags on a saved quote are applied immediately.
- From **Mes citations enregistrées**, **Gérer mes tags** lets readers search, rename or delete tags. A renamed tag stays selected. Confirming deletion removes only that tag from the current filters and all its associations, leaving the quotes intact. Deleting a quote removes its associations. Deleting the account removes its personal quotes and tags.

All quote and tag operations require an authenticated session and enforce ownership. Requests for another user's resource return the same not-found response as a missing resource.

## Further reading

- [Native text selection](../architecture/ADR-012-native-text-selection.md) explains the selection approach.
- [Search](search-frontend.md) describes the saved-citation search scope.
- [ADR-015](../architecture/ADR-015-opaque-identifiers-for-user-owned-resources.md) explains why personal resources use UUIDs.
