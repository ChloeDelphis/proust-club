import { hashKey, type QueryKey } from '@tanstack/react-query'

// Only pagination can reuse the visible results and their markers while the next page loads.
export function keepPreviousPage(filters: QueryKey) {
  return <T>(data: T | undefined, previous?: { queryKey: QueryKey }) =>
    previous && hashKey(previous.queryKey.slice(0, -1)) === hashKey(filters) ? data : undefined
}
