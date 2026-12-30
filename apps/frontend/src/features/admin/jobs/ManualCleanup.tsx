import { useState } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { cleanTokens } from '../../../api/jobs'
import { Counts, JobDialog, RequestError } from './JobDisplay'
import { dateTime, duration } from './format'
import { invalidateHistory } from './invalidateHistory'
import styles from './Jobs.module.css'

const cleanupKey = ['admin', 'token-cleanup']

export default function ManualCleanup() {
  const { t } = useTranslation()
  const [confirm, setConfirm] = useState(false)
  const client = useQueryClient()
  const cleanup = useMutation({
    mutationKey: cleanupKey,
    mutationFn: () => cleanTokens(),
    retry: false,
    onSettled: () => {
      setConfirm(false)
      void client.invalidateQueries({ queryKey: ['admin', 'jobs', 'catalogue'] })
      void client.invalidateQueries({ queryKey: ['admin', 'jobs', 'retention'] })
      invalidateHistory(client, 'token-cleanup')
    },
  })
  const busy = useIsMutating({ mutationKey: cleanupKey }) > 0
  const result = cleanup.data

  return <>
    <button className={styles.primary} onClick={() => setConfirm(true)} disabled={busy}>
      {t('adminJobs.execute')}
    </button>
    {confirm && <JobDialog title={t('adminJobs.confirmTitle')} busy={cleanup.isPending} onClose={() => setConfirm(false)}>
      <Dialog.Description className={styles.description}>{t('adminJobs.warning')}</Dialog.Description>
      <div className={styles.confirm}>
        <button className={styles.secondary} disabled={cleanup.isPending} onClick={() => setConfirm(false)}>
          {t('adminJobs.cancel')}
        </button>
        <button className={styles.primary} disabled={cleanup.isPending} aria-busy={cleanup.isPending}
          onClick={() => cleanup.mutate()}>
          {t(cleanup.isPending ? 'adminJobs.executing' : 'adminJobs.confirm')}
        </button>
      </div>
    </JobDialog>}
    <RequestError error={cleanup.error} manual />
    {result && <section role="status" className={styles.receipt}>
      <div className={styles.heading}>
        <strong>{t('adminJobs.completed')}</strong>
        <button className={styles.dismiss} onClick={() => cleanup.reset()} aria-label={t('adminJobs.a11y.dismiss')}>×</button>
      </div>
      <p>{t('adminJobs.receipt', { time: dateTime(result.finishedAt, true), duration: duration(result.durationMs) })}</p>
      <Counts result={result} total={result.totalDeleted} />
    </section>}
  </>
}
