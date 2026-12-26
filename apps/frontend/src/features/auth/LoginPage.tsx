import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { login } from '../../api/auth'
import type { LoginParams } from '../../api/auth'
import { setAuthenticatedUser } from './useCurrentUser'
import LoginForm from './LoginForm/LoginForm'
import ErrorMessage from '../../components/ErrorMessage/ErrorMessage'
import styles from './AuthPage.module.css'

const loginKey = ['auth', 'login']

export default function LoginPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const mutation = useMutation({
    mutationKey: loginKey,
    mutationFn: (params: LoginParams) => login(params),
    onSuccess: user => {
      setAuthenticatedUser(queryClient, user)
      navigate('/')
    },
  })

  return (
    <main className={styles.root}>
      <h1 className={styles.title}>{t('loginPage.title')}</h1>
      <LoginForm pending={mutation.isPending} onSubmit={params => {
        if (!queryClient.isMutating({ mutationKey: loginKey })) mutation.mutate(params)
      }} />
      {mutation.isError && <ErrorMessage message={t('loginPage.invalidCredentialsError')} />}
      <p className={styles.switch}>
        {t('loginPage.noAccountPrompt')} <Link to="/register">{t('loginPage.registerLink')}</Link>
      </p>
    </main>
  )
}
