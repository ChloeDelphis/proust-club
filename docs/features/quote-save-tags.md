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

The backend derives the owner from the session and checks that the selected text exactly matches the paragraph at the supplied offsets. An invalid selection is rejected. A failure while creating the quote or its tags rolls back the transaction.

## Stored data

The [data model](../architecture/data-model.md#personal-library-and-identity) describes the tables and their relationships.

| Table | Purpose |
| --- | --- |
| `library.quote_selections` | Owner, source paragraph, selected text, start and end offsets, optional comment and creation time |
| `library.tags` | Personal tag name and palette index |
| `library.quote_selection_tags` | Links quotes and tags |

The text is kept as saved. The zero-based offsets identify the selection within the source paragraph, with the end excluded. They distinguish repeated occurrences of the same text. The paragraph also identifies the quote's volume and page. See [ADR-015](../architecture/ADR-015-opaque-identifiers-for-user-owned-resources.md) for the choice of UUIDs for personal resources.

## Managing saved citations

- Readers can browse and filter their quotes by text, tag, volume or part. The [personal timeline](personal-timeline.md) locates quotes in the work.
- The detail view shows the saved text and can reveal neighboring paragraphs using the [reading context](paragraph-context.md). It also lets readers edit the private comment and change tags. Comment changes are saved when the view closes.
- A quote can have up to 20 tags. Tag names are trimmed and unique per user, ignoring case. Adding a tag to a quote reuses an existing name or creates it. Explicitly creating a new tag with an existing name returns a conflict. Changes to tags on a saved quote are applied immediately.
- Deleting a tag removes its associations and leaves the quotes intact. Deleting a quote removes its associations. Deleting the account removes its personal quotes and tags.

All quote and tag operations require an authenticated session and enforce ownership. Requests for another user's resource return the same not-found response as a missing resource.

## Further reading

- [Native text selection](../architecture/ADR-012-native-text-selection.md) explains the selection approach.
- [Search](search-frontend.md) describes the saved-citation search scope.
- The API contract is available in Swagger UI at `/swagger-ui.html`.
