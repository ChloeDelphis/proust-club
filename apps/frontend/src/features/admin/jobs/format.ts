import { ApiError } from '../../../api/client'
import i18n from '../../../i18n'
import type { Execution } from '../../../api/jobs'

export const PARIS = 'Europe/Paris'
const parisHour = new Intl.DateTimeFormat('en-GB', {
  timeZone: PARIS, hour: '2-digit', hourCycle: 'h23',
})

export function parisMidnight(day: string, nextDay = false) {
  if (!day) return undefined
  const date = new Date(day + 'T00:00:00Z')
  if (nextDay) date.setUTCDate(date.getUTCDate() + 1)
  // At 00:00 UTC Paris still has the offset of local midnight, even on clock-change days.
  const offsetHours = Number(parisHour.format(date))
  date.setUTCHours(-offsetHours)
  return date.toISOString()
}

export function dateTime(iso: string, seconds = false) {
  return new Date(iso).toLocaleString(i18n.language, {
    timeZone: PARIS, dateStyle: 'medium', timeStyle: seconds ? 'medium' : 'short',
  })
}

export function duration(ms: number | null) {
  if (ms === null) return i18n.t('adminJobs.unknown')
  const unit = ms < 1000 ? 'millisecond' : ms < 60000 ? 'second' : 'minute'
  const value = ms < 1000 ? ms : ms < 60000 ? ms / 1000 : ms / 60000
  return new Intl.NumberFormat(i18n.language, { style: 'unit', unit, maximumFractionDigits: 2 }).format(value)
}

export function frequency(cron: string, zone: string) {
  const match = /^0 (\d{1,2}) (\d{1,2}) \* \* [*?]$/.exec(cron)
  if (cron === '-') return zone === PARIS ? '' : zone
  const schedule = match
    ? i18n.t('adminJobs.daily', { hours: match[2].padStart(2, '0'), minutes: match[1].padStart(2, '0') })
    : i18n.t('adminJobs.cron', { cron })
  return zone === PARIS ? schedule : i18n.t('adminJobs.zonedSchedule', { schedule, zone })
}

export function deletedCount(result: NonNullable<Execution['result']>) {
  return 'deletedCount' in result ? result.deletedCount
    : result.passwordResetTokensDeleted + result.emailVerificationTokensDeleted
}

export function summary(run: Execution) {
  const result = run.result
  if (!result) return i18n.t(run.status === 'FAILED' ? 'adminJobs.noChanges' : 'adminJobs.unavailable')
  return i18n.t('deletedCount' in result ? 'adminJobs.notifications' : 'adminJobs.tokens', { count: deletedCount(result) })
}

export function denied(error: unknown) {
  return error instanceof ApiError && (error.status === 401 || error.status === 403)
}
