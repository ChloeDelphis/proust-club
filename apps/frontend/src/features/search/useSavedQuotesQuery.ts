import { useQuery } from '@tanstack/react-query'
import { keepPreviousPage } from './keepPreviousPage'
import { listQuotes } from '../../api/quote'
import { SEARCH_PAGE_SIZE } from './searchConstants'

type SavedQuotesQueryParams = {
  tagIds: string[]
  query: string
  volumeId: number | null
  partId: number | null
  page: number
  enabled: boolean
}

export function useSavedQuotesQuery({ tagIds, query, volumeId, partId, page, enabled }: SavedQuotesQueryParams) {
  const filters = ['quotes', tagIds, query, volumeId, partId]
  return useQuery({
    queryKey: [...filters, page],
    queryFn: async ({ signal }) => {
      const params = {
        tagId: tagIds.length ? tagIds : undefined,
        q: query || undefined,
        volumeId: volumeId ?? undefined,
        partId: partId ?? undefined,
        page,
        size: SEARCH_PAGE_SIZE,
      }
      const response = await listQuotes(params, signal)
      const lastPage = Math.max(0, Math.ceil(response.total / response.size) - 1)
      if (response.total > 0 && page > lastPage) {
        return listQuotes({ ...params, page: lastPage }, signal)
      }
      return response
    },
    enabled,
    placeholderData: keepPreviousPage(filters),
  })
}
