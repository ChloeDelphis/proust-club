import { useEffect, useId, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { Trans, useTranslation } from 'react-i18next'
import { getHistoryRetention, getJobs } from '../../../api/jobs'
import type { Execution, HistoryRetention, Job } from '../../../api/jobs'
import { PARIS, denied, dateTime, deletedCount, duration, frequency, summary } from './format'
import { RequestError, RunStatus } from './JobDisplay'
import ManualCleanup from './ManualCleanup'
import History from './History'
import admin from '../AdminDashboardPage.module.css'
import styles from './Jobs.module.css'

export default function JobsPage({ history = false }: { history?: boolean }) {
  const { t } = useTranslation()
  const { jobName } = useParams()
  const jobs = useQuery({
    queryKey: ['admin', 'jobs', 'catalogue'],
    queryFn: ({ signal }) => getJobs(signal),
    retry: false,
  })
  const catalogue = denied(jobs.error) ? undefined : jobs.data
  const retention = useQuery({
    queryKey: ['admin', 'jobs', 'retention'],
    queryFn: ({ signal }) => getHistoryRetention(signal),
    enabled: !history,
    retry: false,
  })
  const selected = catalogue?.find(job => job.jobName === jobName)

  if (history && catalogue && (!jobName || selected)) {
    return <History job={selected} jobs={catalogue} />
  }

  return <>
    <div className={styles.heading}>
      <div>
        <h1 className={admin.title}>{t(history ? 'adminJobs.historyTitle' : 'adminJobs.title')}</h1>
        {!history && retention.data?.zone === PARIS && catalogue?.every(job => job.zone === PARIS) &&
          <p className={styles.timeZone}>{t('adminJobs.parisTime')}</p>}
      </div>
      {!history && <Link className={styles.historyLink} to="/admin/jobs/executions">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 5v5h5M3.3 10a9 9 0 1 1 1.8 7.8M12 7v5l3 2" />
        </svg>
        {t('adminJobs.historyTitle')}
      </Link>}
    </div>
    <RequestError error={jobs.error} />
    {jobs.isPending && <p role="status">{t('adminJobs.loading')}</p>}
    {jobName && catalogue && <p role="alert">{t('adminJobs.notFound')}</p>}
    {!history && catalogue?.map(job => <JobCard key={job.jobName} job={job} />)}
    {!history && catalogue && <article className={`${admin.panel} ${styles.card}`} aria-label={t('adminJobs.retention.name')}>
      {retention.data && !denied(retention.error)
        ? <RetentionCard data={retention.data} updatedAt={retention.dataUpdatedAt} />
        : <div className={admin.panelHeading}><h2>{t('adminJobs.retention.name')}</h2></div>}
      {retention.isPending && <p role="status">{t('adminJobs.loading')}</p>}
      <RequestError error={retention.error} />
    </article>}
  </>
}

function JobCard({ job }: { job: Job }) {
  const { t } = useTranslation()
  const run = job.lastExecution
  const name = t(job.nameKey)
  return (
    <article className={`${admin.panel} ${styles.card}`} aria-label={name}>
      <CardHeader name={name} description={t(job.descriptionKey)} tablesKey={`adminJobs.${job.jobName}.tables`}
        schedule={job} enabled={job.schedulingEnabled} />
      <div className={styles.results}>
        {run ? <LastExecution run={run} /> : <p className={styles.noHistory}>{t('adminJobs.noHistory')}</p>}
        {job.manualAllowed && job.jobName === 'token-cleanup' && <ManualCleanup />}
      </div>
    </article>
  )
}

interface HeaderProps {
  name: string
  description: string
  tablesKey: string
  schedule: Pick<Job, 'cron' | 'zone'>
  enabled: boolean
}

function CardHeader({ name, description, tablesKey, schedule, enabled }: HeaderProps) {
  const { t } = useTranslation()
  const timing = frequency(schedule.cron, schedule.zone)
  return <div className={`${admin.panelHeading} ${styles.cardHeader}`}>
    <div>
      <h2>{name}</h2>
      <p>{description}</p>
      <p className={styles.metadata}><Trans i18nKey={tablesKey} components={{ db: <code /> }} /></p>
    </div>
    <div className={styles.planning}>
      <span className={styles.schedule} data-enabled={enabled}>
        {t(enabled ? 'adminJobs.enabled' : 'adminJobs.disabled')}
      </span>
      {timing && <p className={styles.metadata}>{timing}</p>}
    </div>
  </div>
}

function LastExecution({ run }: { run: Execution }) {
  const { t, i18n } = useTranslation()
  return <dl className={`${styles.indicators} ${styles.lastRun}`}>
    <div>
      <dt>{t('adminJobs.last')}</dt>
      <dd><time dateTime={run.startedAt}>{dateTime(run.startedAt)}</time></dd>
    </div>
    <div>
      <dt>{t('adminJobs.state')}</dt>
      <dd><RunStatus run={run} /></dd>
    </div>
    <div>
      <dt>{t('adminJobs.duration')}</dt>
      <dd>{duration(run.durationMs)}</dd>
    </div>
    <div>
      <dt>{t(run.jobName === 'token-cleanup' ? 'adminJobs.tokensDeleted' : 'adminJobs.deleted')}</dt>
      <dd>{run.result ? deletedCount(run.result).toLocaleString(i18n.language) : summary(run)}</dd>
    </div>
  </dl>
}

function RetentionCard({ data, updatedAt }: { data: HistoryRetention; updatedAt: number }) {
  const { t, i18n } = useTranslation()
  const { retentionDays: count, oldestClosedAt } = data
  const ageDays = oldestClosedAt
    ? Math.max(0, Math.floor((updatedAt - Date.parse(oldestClosedAt)) / 86_400_000))
    : null
  return <>
    <CardHeader name={t('adminJobs.retention.name')} description={t('adminJobs.retention.description')}
      tablesKey="adminJobs.retention.table" schedule={data} enabled />
    <dl className={`${styles.indicators} ${styles.metrics}`}>
      <div>
        <dt>{t('adminJobs.retention.total')}</dt>
        <dd>{data.total.toLocaleString(i18n.language)}</dd>
      </div>
      <div>
        <dt>{t('adminJobs.retention.eligible')}</dt>
        <dd>{data.eligible.toLocaleString(i18n.language)}</dd>
      </div>
      <div>
        <dt>{t('adminJobs.retention.period')}</dt>
        <dd>{t('adminJobs.retention.days', { count })}</dd>
      </div>
      <div className={styles.oldest}>
        <dt>{t('adminJobs.retention.oldest')}<RetentionHelp /></dt>
        <dd>{oldestClosedAt && ageDays !== null ? <>
          <time dateTime={oldestClosedAt}>{dateTime(oldestClosedAt)}</time>{' '}
          {t('adminJobs.retention.age', { count: ageDays })}
        </> : t('adminJobs.retention.none')}</dd>
      </div>
    </dl>
  </>
}

function RetentionHelp() {
  const { t } = useTranslation()
  const id = useId()
  const root = useRef<HTMLSpanElement>(null)
  const [mode, setMode] = useState<'preview' | 'pinned' | null>(null)

  useEffect(() => {
    if (!mode) return
    function dismiss(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setMode(null)
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') setMode(null)
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('keydown', escape)
    }
  }, [mode])

  return <span ref={root} onPointerLeave={() => { if (mode === 'preview') setMode(null) }}>
    <button type="button" className={styles.info} aria-label={t('adminJobs.retention.helpLabel')}
      aria-describedby={id} onFocus={() => setMode('preview')} onBlur={() => setMode(null)}
      onPointerEnter={event => { if (event.pointerType === 'mouse') setMode(mode ?? 'preview') }}
      onClick={() => setMode(mode === 'pinned' ? null : 'pinned')}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx="10" cy="10" r="8" />
        <path d="M10 9v5M10 6v.3" strokeLinecap="round" />
      </svg>
    </button>
    <span id={id} role="tooltip" hidden={!mode} className={styles.help}>{t('adminJobs.retention.help')}</span>
  </span>
}
