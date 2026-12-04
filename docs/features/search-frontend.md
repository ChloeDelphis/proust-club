# Search

Search brings corpus discovery and, for signed-in users, saved-citation search together on one page.

## Search experience

- A corpus query finds matching paragraphs across the seven volumes. Results show a short excerpt with the match highlighted; opening one reveals the full paragraph and its reading context.
- Readers can select a passage from an excerpt and save it as a citation. Match positions remain tied to the original paragraph.
- Signed-in users can switch to saved citations and tags. The search phrase stays in the field; an empty phrase means no text filter in this scope.
- Corpus search starts at two characters. Results appear ten per page, and existing results stay visible while a refresh is in progress.

## Location and responsive navigation

- Tome and part filters combine with the phrase, and with tags when searching saved citations. Changing the location resets pagination.
- On desktop and tablet, the frieze and tome list remain visible. Below 768 px, the frieze is hidden and the tome list moves into the burger drawer; a shared breadcrumb above the search field shows the selected location.
- In the drawer, the tome title selects that tome and the separate chevron reveals its parts. Selecting a part narrows the results; breadcrumb ancestors clear the more specific location filter.

## How results are prepared

The frontend sends the phrase and active filters through the API layer. The backend returns full paragraphs with match positions; the frontend builds the excerpts and highlights while preserving positions for citation saving.

During corpus search, the frieze uses public match locations and counts. Personal quote data is used only for the signed-in user's saved-citation view.
