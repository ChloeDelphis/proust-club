import type { QueryClient } from '@tanstack/react-query'

export function invalidateHistory(client: QueryClient, jobName: string) {
  for (const scope of [jobName, 'all']) {
    void client.invalidateQueries({ queryKey: ['admin', 'jobs', scope, 'history'] })
  }
}
