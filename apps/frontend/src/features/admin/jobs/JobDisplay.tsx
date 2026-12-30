import type { ReactNode } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { useTranslation } from 'react-i18next'
import { denied } from './format'
import type { Execution } from '../../../api/jobs'
import ErrorMessage from '../../../components/ErrorMessage/ErrorMessage'
import dialog from '../../../components/Dialog/Dialog.module.css'
import styles from './Jobs.module.css'

export function RequestError({ error, manual = false }: { error: unknown; manual?: boolean }) {
  const { t } = useTranslation()
  if (!error) return null
  const key = denied(error) ? 'denied' : manual ? 'manualError' : 'loadError'
  return <ErrorMessage message={t('adminJobs.' + key)} />
}

export function RunStatus({ run }: { run: Execution }) {
  const { t } = useTranslation()
  const status = run.status === 'FAILED' && run.partialChanges ? 'PARTIAL' : run.status
  return <span className={styles.status} data-status={status}>{t('adminJobs.status.' + status)}</span>
}

export function Counts({ result, total }: { result: NonNullable<Execution['result']>; total?: number }) {
  const { t } = useTranslation()
  return (
    <dl className={styles.list}>
      {'deletedCount' in result ? <>
        <dt>{t('adminJobs.deleted')}</dt><dd>{result.deletedCount}</dd>
        <dt>{t('adminJobs.batches')}</dt><dd>{result.batches}</dd>
        <dt>{t('adminJobs.limit')}</dt><dd>{t(result.batchLimitReached ? 'adminJobs.yes' : 'adminJobs.no')}</dd>
      </> : <>
        <dt>{t('adminJobs.reset')}</dt><dd>{result.passwordResetTokensDeleted}</dd>
        <dt>{t('adminJobs.verification')}</dt><dd>{result.emailVerificationTokensDeleted}</dd>
        <dt>{t('adminJobs.total')}</dt>
        <dd><strong>{total ?? result.passwordResetTokensDeleted + result.emailVerificationTokensDeleted}</strong></dd>
      </>}
    </dl>
  )
}

interface DialogProps {
  title: string
  onClose: () => void
  children: ReactNode
  busy?: boolean
}

export function JobDialog({ title, onClose, children, busy }: DialogProps) {
  const { t } = useTranslation()
  return (
    <Dialog.Root open onOpenChange={open => { if (!open && !busy) onClose() }}>
      <Dialog.Portal>
        <Dialog.Backdrop className={dialog.backdrop} />
        <Dialog.Popup className={dialog.popup}>
          <Dialog.Close className={dialog.closeButton} disabled={busy} aria-label={t('adminJobs.a11y.close')}>×</Dialog.Close>
          <Dialog.Title className={dialog.title}>{title}</Dialog.Title>
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function Refresh({ busy, refresh }: { busy: boolean; refresh: () => void }) {
  const { t } = useTranslation()
  return (
    <button className={styles.secondary} disabled={busy} onClick={refresh} aria-live="polite">
      <span aria-hidden="true">↻</span>
      {t(busy ? 'adminJobs.refreshing' : 'adminJobs.refresh')}
    </button>
  )
}
