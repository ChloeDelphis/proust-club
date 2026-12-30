import { useMutation, useQueryClient } from '@tanstack/react-query'
import { NavLink, Navigate, Outlet } from 'react-router'
import { useTranslation } from 'react-i18next'
import { logout } from '../../api/auth'
import { useCurrentUser } from '../auth/useCurrentUser'
import ErrorMessage from '../../components/ErrorMessage/ErrorMessage'
import styles from './AdminDashboardPage.module.css'

export default function AdminLayout() {
  const { t } = useTranslation()
  const client = useQueryClient()
  const user = useCurrentUser()
  const signOut = useMutation({
    mutationFn: () => logout(),
    onSuccess: () => {
      client.clear()
      window.location.assign('/admin/login')
    },
  })

  if (user.isPending) return <main className={styles.loading}>{t('adminDashboard.loading')}</main>
  if (user.isError) return <ErrorMessage message={t('adminDashboard.loadError')} />
  if (user.data?.role !== 'ADMIN') return <Navigate to="/admin/login" replace />

  return (
    <div className={styles.root}>
      <header className={styles.topbar}>
        <span className={styles.brand}>{t('header.brand')}</span>
        <nav className={styles.nav} aria-label={t('adminJobs.a11y.admin')}>
          <NavLink to="/admin" end>{t('adminDashboard.title')}</NavLink>
          <NavLink to="/admin/jobs">{t('adminJobs.title')}</NavLink>
        </nav>
        <button className={styles.logout} onClick={() => signOut.mutate()} disabled={signOut.isPending}>
          {t('adminDashboard.logout')}
        </button>
      </header>
      {signOut.isError && <ErrorMessage message={t('common.genericError')} />}
      <main><Outlet /></main>
    </div>
  )
}
