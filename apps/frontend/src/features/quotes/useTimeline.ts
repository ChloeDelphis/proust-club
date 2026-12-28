import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getQuoteTimeline } from '../../api/quote'

// Personal bookmark data for the connected user's timeline. Structural volume metadata is loaded
// separately through useVolumes, so anonymous browsing never requests this personal endpoint.
export function useTimeline(activeTagIds: string[], query: string, enabled = true) {
  return useQuery({
    queryKey: ['quotes', 'timeline', activeTagIds, query],
    queryFn: ({ signal }) => getQuoteTimeline({ tagId: activeTagIds.length ? activeTagIds : undefined, q: query || undefined }, signal),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    enabled,
  })
}
