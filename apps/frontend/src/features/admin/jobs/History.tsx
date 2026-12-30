import { useState } from 'react'
import { Link, NavLink } from 'react-router'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import type { Job, HistoryFilters, Execution } from '../../../api/jobs'
import { getHistory } from '../../../api/jobs'
import Pagination from '../../../components/Pagination/Pagination'
import { RequestError, RunStatus } from './JobDisplay'
import { denied, dateTime, duration, parisMidnight, summary } from './format'
import ExecutionDetail from './ExecutionDetail'
import admin from '../AdminDashboardPage.module.css'
import styles from './Jobs.module.css'

interface Filters {
  status: Execution['status'] | ''
  triggerType: Execution['triggerType'] | ''
  from: string
  until: string
}

const initial: Filters = { status: '', triggerType: '', from: '', until: '' }

export default function History({ job, jobs }: { job?: Job; jobs: Job[] }) {
  const { t } = useTranslation()
  const [filters, setFilters] = useState(initial)
  return <>
    <Link className={styles.back} to="/admin/jobs">{t('adminJobs.back')}</Link>
    <div className={styles.heading}>
      <h1 className={admin.title}>{t('adminJobs.historyTitle')}</h1>
    </div>
    <nav className={styles.tabs} aria-label={t('adminJobs.choose')}>
      <NavLink to="/admin/jobs/executions">{t('adminJobs.allJobs')}</NavLink>
      {jobs.map(item => <NavLink key={item.jobName} to={'/admin/jobs/' + item.jobName + '/executions'}>
        {t('adminJobs.' + item.jobName + '.tab', { defaultValue: t(item.nameKey) })}
      </NavLink>)}
    </nav>
    <HistoryResults key={job?.jobName ?? 'all'} job={job} jobs={jobs} filters={filters} setFilters={setFilters} />
  </>
}

interface ResultsProps {
  job?: Job
  jobs: Job[]
  filters: Filters
  setFilters: (next: Filters) => void
}

function HistoryResults({ job, jobs, filters, setFilters }: ResultsProps) {
  const { t } = useTranslation()
  const [page, setPage] = useState(0)
  const [detail, setDetail] = useState<Execution>()
  const invalid = Boolean(filters.until && filters.from > filters.until)
  const params: HistoryFilters = {
    page, size: 10, status: filters.status || undefined, triggerType: filters.triggerType || undefined,
    startedFrom: parisMidnight(filters.from), startedBefore: parisMidnight(filters.until, true),
  }
  const query = useQuery({
    queryKey: ['admin', 'jobs', job?.jobName ?? 'all', 'history', params],
    queryFn: ({ signal }) => getHistory(job?.jobName, params, signal),
    enabled: !invalid,
    retry: false,
  })
  const data = denied(query.error) ? undefined : query.data
  const filtered = Object.values(filters).some(Boolean)

  const detailJob = detail && (job ?? jobs.find(item => item.jobName === detail.jobName))

  return <>
    <section className={admin.panel} aria-label={t(job?.nameKey ?? 'adminJobs.historyTitle')}>
      <HistoryControls filters={filters} change={next => { setFilters(next); setPage(0) }} />
      {invalid ? <p role="alert">{t('adminJobs.invalid')}</p> : <>
        <RequestError error={query.error} />
        {query.isPending && <p role="status">{t('adminJobs.loading')}</p>}
        {data && <>
          {data.results.length ? <ExecutionTable showJob={!job} rows={data.results} open={setDetail} />
            : <p className={admin.empty}>{t(filtered ? 'adminJobs.noMatch' : 'adminJobs.noHistory')}</p>}
          <Pagination page={data.page} size={data.size} total={data.total} onPageChange={setPage} />
        </>}
      </>}
    </section>
    {detail && detailJob && <ExecutionDetail job={detailJob} selected={detail} close={() => setDetail(undefined)} />}
  </>
}

function HistoryControls({ filters, change }: { filters: Filters; change: (next: Filters) => void }) {
  const { t } = useTranslation()
  return <div className={styles.filters}>
    <label>{t('adminJobs.state')}
      <select value={filters.status} onChange={event => change({ ...filters, status: event.target.value as Filters['status'] })}>
        <option value="">{t('adminJobs.allStates')}</option>
        {['SUCCESS', 'FAILED', 'RUNNING', 'INTERRUPTED'].map(value =>
          <option value={value} key={value}>{t('adminJobs.filter.' + value)}</option>)}
      </select>
    </label>
    <label>{t('adminJobs.triggerLabel')}
      <select value={filters.triggerType} onChange={event => change({ ...filters, triggerType: event.target.value as Filters['triggerType'] })}>
        <option value="">{t('adminJobs.allTriggers')}</option>
        <option value="CRON">{t('adminJobs.trigger.CRON')}</option>
        <option value="MANUAL">{t('adminJobs.trigger.MANUAL')}</option>
      </select>
    </label>
    <label>{t('adminJobs.from')}
      <input type="date" value={filters.from} onChange={event => change({ ...filters, from: event.target.value })} />
    </label>
    <label>{t('adminJobs.until')}
      <input type="date" value={filters.until} onChange={event => change({ ...filters, until: event.target.value })} />
    </label>
  </div>
}

function ExecutionTable({ rows, open, showJob }: { rows: Execution[]; showJob: boolean; open: (run: Execution) => void }) {
  const { t } = useTranslation()
  return <div className={admin.tableWrap}>
    <table className={styles.table}>
      <thead><tr>
        <th>{t('adminJobs.start')}</th>
        {showJob && <th className={styles.jobName}>{t('adminJobs.choose')}</th>}
        <th>{t('adminJobs.state')}</th>
        <th>{t('adminJobs.duration')}</th><th>{t('adminJobs.result')}</th><th aria-label={t('adminJobs.detail')} />
      </tr></thead>
      <tbody>{rows.map(run => (
        <tr key={run.id}>
          <th scope="row">
            {showJob && <span className={styles.mobileLabel}>{t('adminJobs.' + run.jobName + '.tab')}</span>}
            <time dateTime={run.startedAt}>{dateTime(run.startedAt, true)}</time>
            <span className={styles.trigger}>{t('adminJobs.trigger.' + run.triggerType)}</span>
          </th>
          {showJob && <td className={styles.jobName}>{t('adminJobs.' + run.jobName + '.tab')}</td>}
          <td className={styles.runStatus}><RunStatus run={run} /></td>
          <td className={styles.runDuration}><span className={styles.mobileLabel}>{t('adminJobs.duration')} </span>{duration(run.durationMs)}</td>
          <td className={styles.runResult}>{summary(run)}</td>
          <td><button className={styles.detail} onClick={() => open(run)}
            aria-label={t('adminJobs.a11y.detailOf', { date: dateTime(run.startedAt, true), job: t('adminJobs.' + run.jobName + '.tab') })}>
            {t('adminJobs.detail')}
          </button></td>
        </tr>
      ))}</tbody>
    </table>
  </div>
}
