import { useQuery } from '@tanstack/react-query'
import { getQuoteTimeline } from '../../api/quote'

// The saved-citations scope owns this query. The public frieze only needs useVolumes.
export function useTimeline(activeTagIds: string[], query: string, enabled: boolean) {
  return useQuery({
    queryKey: ['quotes', 'timeline', activeTagIds, query],
    queryFn: ({ signal }) => getQuoteTimeline({ tagId: activeTagIds.length ? activeTagIds : undefined, q: query || undefined }, signal),
    staleTime: 60_000,
    enabled,
  })
}
