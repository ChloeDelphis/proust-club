import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router'
import { Menu } from '@base-ui/react/menu'
import { Dialog } from '@base-ui/react/dialog'
import { logout } from '../../api/auth'
import { clearUserScopedCache, useCurrentUser } from '../../features/auth/useCurrentUser'
import VolumeList from '../../features/quotes/VolumeList/VolumeList'
import { useVolumeSelection } from '../../features/search/useVolumeSelection'
import styles from './Header.module.css'

export default function Header({ showEmailVerificationReminder = false }: { showEmailVerificationReminder?: boolean } = {}) {
  const { t } = useTranslation()
  const { data: user, isSuccess } = useCurrentUser()
  const queryClient = useQueryClient()
  const location = useLocation()
  const navigate = useNavigate()
  const { selectedVolumeId, selectedPartId, selectVolume, selectPart, resetSearch } = useVolumeSelection()
  const [isNavigationOpen, setIsNavigationOpen] = useState(false)
  const touchOrigin = useRef<{ x: number; y: number } | null>(null)
  const isSearchPage = location.pathname === '/'
  const hasUnverifiedEmail = showEmailVerificationReminder && Boolean(user && !user.emailVerified)
  const accountMenuLabel = user?.username
    ? t('header.a11y.loggedInAs', { username: user.username })
    : t('header.a11y.accountMenu')

  function handleDrawerTouchStart(event: React.TouchEvent<HTMLDivElement>) {
    const touch = event.touches[0]
    touchOrigin.current = touch ? { x: touch.clientX, y: touch.clientY } : null
  }

  function handleDrawerTouchEnd(event: React.TouchEvent<HTMLDivElement>) {
    const origin = touchOrigin.current
    const touch = event.changedTouches[0]
    touchOrigin.current = null
    if (!origin || !touch) return

    const deltaX = touch.clientX - origin.x
    const deltaY = touch.clientY - origin.y
    if (deltaX < -48 && Math.abs(deltaX) > Math.abs(deltaY)) setIsNavigationOpen(false)
  }

  const logoutMutation = useMutation({
    mutationFn: () => logout(),
    onSuccess: () => {
      clearUserScopedCache(queryClient)
      navigate('/')
    },
  })

  return (
    <header className={styles.root}>
      {isSearchPage && (
        <Dialog.Root open={isNavigationOpen} onOpenChange={setIsNavigationOpen}>
          <Dialog.Trigger className={styles.tomeMenuTrigger} aria-label={t('header.a11y.openNavigation')}>
            <span className={styles.menuIcon} aria-hidden="true" />
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Backdrop className={styles.drawerBackdrop} />
            <Dialog.Popup
              className={styles.navigationDrawer}
              aria-label={t('header.a11y.navigation')}
              onTouchStart={handleDrawerTouchStart}
              onTouchEnd={handleDrawerTouchEnd}
              onTouchCancel={() => { touchOrigin.current = null }}
            >
              <div className={styles.drawerHeading}>
                <Dialog.Title className={styles.drawerTitle}>{t('header.navigationTitle')}</Dialog.Title>
                <Dialog.Close className={styles.drawerClose} aria-label={t('tagPicker.a11y.close')}>×</Dialog.Close>
              </div>
              <div className={styles.drawerVolumes}>
                <VolumeList
                  key={`${selectedVolumeId ?? 'all'}:${selectedPartId ?? 'volume'}`}
                  selectedVolumeId={selectedVolumeId}
                  selectedPartId={selectedPartId}
                  showParts
                  onSelectVolume={id => {
                    selectVolume(id)
                    setIsNavigationOpen(false)
                  }}
                  onSelectPart={(partId, volumeId) => {
                    selectPart(partId, volumeId)
                    setIsNavigationOpen(false)
                  }}
                />
              </div>
              {isSuccess && user === null && (
                <nav className={styles.drawerActions} aria-label={t('header.a11y.accountMenu')}>
                  <Link className={styles.drawerActionPrimary} to="/login" onClick={() => setIsNavigationOpen(false)}>
                    {t('header.login')}
                  </Link>
                  <Link className={styles.drawerActionSecondary} to="/register" onClick={() => setIsNavigationOpen(false)}>
                    {t('header.register')}
                  </Link>
                </nav>
              )}
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      )}
      <div className={styles.brandBlock}>
        <Link
          className={styles.brand}
          to="/"
          onClick={event => {
            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
            resetSearch()
            window.scrollTo({ top: 0, behavior: 'instant' })
          }}
        >
          {t('header.brand')}
        </Link>
        <span className={styles.brandRule} aria-hidden="true" />
        <p className={styles.brandTagline}>{t('header.tagline')}</p>
      </div>
      {isSuccess && user && (
        <div className={styles.session}>
          <Menu.Root>
            <Menu.Trigger
              className={user.username ? styles.avatar : styles.accountTrigger}
              aria-label={hasUnverifiedEmail
                ? `${accountMenuLabel}, ${t('header.a11y.emailNeedsConfirmation')}`
                : accountMenuLabel}
            >
              {user.username
                ? user.username.charAt(0).toUpperCase()
                : <span className={styles.accountIcon} aria-hidden="true" />}
              {hasUnverifiedEmail && <span className={styles.verificationDot} aria-hidden="true" />}
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner className={styles.accountMenuPositioner} align="end" sideOffset={8}>
                <Menu.Popup className={styles.accountMenu}>
                  <Menu.Item
                    className={styles.menuItem}
                    render={<Link to="/account" />}
                    aria-label={hasUnverifiedEmail ? t('header.a11y.accountLinkUnverified') : undefined}
                  >
                    {t('header.accountLink')}
                    {hasUnverifiedEmail && <span className={styles.verificationDot} aria-hidden="true" />}
                  </Menu.Item>
                  <Menu.Item className={styles.menuItem} onClick={() => logoutMutation.mutate()}>
                    {t('header.logout')}
                  </Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </div>
      )}
      {isSuccess && user === null && (
        <div className={styles.actions}>
          <Menu.Root>
            <Menu.Trigger className={styles.accountTrigger} aria-label={t('header.a11y.accountMenu')}>
              <span className={styles.accountIcon} aria-hidden="true" />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner className={styles.accountMenuPositioner} align="end" sideOffset={8}>
                <Menu.Popup className={styles.accountMenu}>
                  <Menu.Item className={styles.menuItem} render={<Link to="/login" />}>
                    {t('header.login')}
                  </Menu.Item>
                  <Menu.Item className={styles.menuItem} render={<Link to="/register" />}>
                    {t('header.register')}
                  </Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </div>
      )}
    </header>
  )
}
