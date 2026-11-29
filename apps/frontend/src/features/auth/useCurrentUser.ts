import { useQuery } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { ApiError } from '../../api/client'
import { getCurrentUser } from '../../api/auth'
import type { UserResponse } from '../../api/auth'

export const CURRENT_USER_QUERY_KEY = ['auth', 'me']

// Preserve only the shared corpus volume metadata used to draw the frieze. Every other query is
// removed by default so private account data (including future queries with new keys) cannot linger.
function isPublicFriezeQueryKey(queryKey: readonly unknown[]) {
  return queryKey.length === 2 && queryKey[0] === 'corpus' && queryKey[1] === 'volumes'
}

export function clearUserScopedCache(queryClient: QueryClient) {
  queryClient.removeQueries({ predicate: query => !isPublicFriezeQueryKey(query.queryKey) })
  queryClient.getMutationCache().clear()
}

// A successful authentication can replace the browser's current identity without passing through
// the logout flow (for example, after a stale session or a password reset link). Clear user-scoped
// data before storing the new identity so the previous account cannot be rendered under it.
export function setAuthenticatedUser(queryClient: QueryClient, user: UserResponse) {
  clearUserScopedCache(queryClient)
  queryClient.setQueryData(CURRENT_USER_QUERY_KEY, user)
}

export function useCurrentUser() {
  return useQuery({
    queryKey: CURRENT_USER_QUERY_KEY,
    queryFn: async ({ signal }) => {
      try {
        return await getCurrentUser(signal)
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null
        throw error
      }
    },
    retry: false,
  })
}
