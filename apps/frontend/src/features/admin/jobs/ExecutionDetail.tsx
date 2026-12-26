import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { getExecution } from '../../../api/jobs'
import type { Execution, Job } from '../../../api/jobs'
import { invalidateHistory } from './invalidateHistory'
import { Counts, JobDialog, Refresh, RequestError, RunStatus } from './JobDisplay'
import { denied, dateTime, duration } from './format'
import styles from './Jobs.module.css'

export default function ExecutionDetail({ job, selected, close }: { job: Job; selected: Execution; close: () => void }) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const { id } = selected
  const query = useQuery({
    queryKey: ['admin', 'jobs', job.jobName, 'execution', id],
    queryFn: ({ signal }) => getExecution(job.jobName, id, signal),
    retry: false,
  })
  const run = denied(query.error) ? undefined : query.data
  const status = run?.status
  useEffect(() => {
    if (selected.status === 'RUNNING' && status && status !== 'RUNNING') {
      invalidateHistory(client, selected.jobName)
    }
  }, [client, selected, status])

  return <JobDialog title={t(job.nameKey)} onClose={close}>
    <RequestError error={query.error} />
    {query.isPending && <p role="status">{t('adminJobs.loading')}</p>}
    {run && <>
      <RunStatus run={run} />
      <dl className={styles.list}>
        <dt>{t('adminJobs.triggerLabel')}</dt><dd>{t('adminJobs.trigger.' + run.triggerType)}</dd>
        <dt>{t('adminJobs.start')}</dt><dd>{dateTime(run.startedAt, true)}</dd>
        {run.finishedAt && <><dt>{t('adminJobs.end')}</dt><dd>{dateTime(run.finishedAt, true)}</dd></>}
        {run.interruptionDetectedAt && <>
          <dt>{t('adminJobs.detected')}</dt><dd>{dateTime(run.interruptionDetectedAt, true)}</dd>
        </>}
        <dt>{t('adminJobs.duration')}</dt><dd>{duration(run.durationMs)}</dd>
      </dl>
      {run.errorCode && <p className={styles.error}>
        {t('adminJobs.errors.' + run.errorCode, { defaultValue: t('adminJobs.errors.unknown') })}
      </p>}
      {run.status === 'FAILED' && !run.partialChanges && <p>{t('adminJobs.noChanges')}</p>}
      {run.partialChanges && <p>{t('adminJobs.committed')}</p>}
      {run.result && <Counts result={run.result} />}
    </>}
    {run?.status === 'RUNNING' &&
      <Refresh busy={query.isFetching} refresh={() => query.refetch()} />}
  </JobDialog>
}
