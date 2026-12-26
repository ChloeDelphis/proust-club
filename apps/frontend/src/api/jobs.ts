import { apiFetch, buildQuery } from './client'
import type { components, operations } from './schema.generated'

export type Job = components['schemas']['JobOverview']
export type Execution = components['schemas']['JobExecutionView']
export type HistoryRetention = components['schemas']['HistoryRetentionView']
export type HistoryFilters = NonNullable<operations['listExecutions']['parameters']['query']>
type HistoryPage = components['schemas']['JobExecutionPage']
type CleanupResult = Required<components['schemas']['TokenCleanupResult']>

export function getJobs(signal: AbortSignal) {
  return apiFetch<Job[]>('/api/admin/jobs', { signal })
}

export function getHistoryRetention(signal: AbortSignal) {
  return apiFetch<HistoryRetention>('/api/admin/jobs/retention', { signal })
}

function executionsPath(name: string) {
  return '/api/admin/jobs/' + encodeURIComponent(name) + '/executions'
}

export function getHistory(name: string | undefined, filters: HistoryFilters, signal: AbortSignal) {
  const path = name ? executionsPath(name) : '/api/admin/jobs/executions'
  return apiFetch<HistoryPage>(path + '?' + buildQuery(filters), { signal })
}

export function getExecution(name: string, id: string, signal: AbortSignal) {
  return apiFetch<Execution>(executionsPath(name) + '/' + encodeURIComponent(id), { signal })
}

export function cleanTokens() {
  return apiFetch<CleanupResult>('/api/admin/maintenance/token-cleanup', { method: 'POST' })
}
