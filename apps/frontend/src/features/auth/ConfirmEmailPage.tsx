import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { confirmEmail } from '../../api/auth'
import { useCurrentUser, CURRENT_USER_QUERY_KEY } from './useCurrentUser'
import Spinner from '../../components/Spinner/Spinner'
import ErrorMessage from '../../components/ErrorMessage/ErrorMessage'
import styles from './AuthPage.module.css'

export default function ConfirmEmailPage() {
  const { t } = useTranslation()
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')
  const queryClient = useQueryClient()

  // Wait for the shared current-user GET to establish the CSRF cookie before confirming.
  const currentUser = useCurrentUser()

  // useQuery deduplicates this one-shot request under React StrictMode.
  const { isPending, isSuccess, isError } = useQuery({
    queryKey: ['auth', 'confirmEmail', token],
    // TanStack Query rejects undefined data; normalize the 204 response to a value.
    queryFn: async () => {
      await confirmEmail({ token: token! })
      return true
    },
    enabled: !!token && currentUser.isFetched,
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })

  useEffect(() => {
    if (isSuccess) {
      // Refresh email status if this browser is already logged in.
      queryClient.invalidateQueries({ queryKey: CURRENT_USER_QUERY_KEY })
    }
  }, [isSuccess, queryClient])

  return (
    <main className={styles.root}>
      <h1 className={styles.title}>{t('confirmEmailPage.title')}</h1>
      {!token && <ErrorMessage message={t('confirmEmailPage.invalidLinkError')} />}
      {token && isPending && <Spinner />}
      {token && isSuccess && <p>{t('confirmEmailPage.successMessage')}</p>}
      {token && isError && <ErrorMessage message={t('confirmEmailPage.expiredLinkError')} />}
      {(!token || isSuccess || isError) && (
        <p className={styles.switch}>
          <Link to="/">{t('confirmEmailPage.backHomeLink')}</Link>
        </p>
      )}
    </main>
  )
}
