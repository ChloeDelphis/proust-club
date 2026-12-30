import { useTranslation } from 'react-i18next'
import type { ToastItem } from './Toast.types'
import styles from './Toast.module.css'

interface ToastProps {
  toast: ToastItem
  onDismiss: () => void
}

export default function Toast({ toast, onDismiss }: ToastProps) {
  const { t } = useTranslation()

  return (
    <div className={`${styles.root} ${toast.variant === 'error' ? styles.isError : ''}`}>
      <div className={styles.content}>
        <div className={styles.messageContent}>
          {toast.icon === 'email' && (
            <svg
              className={styles.icon}
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path d="m3 7 9 6 9-6" />
            </svg>
          )}
          <span className={styles.message} role="status">{toast.message}</span>
        </div>
        {toast.action && (
          <button
            type="button"
            className={styles.actionButton}
            onClick={() => {
              onDismiss()
              toast.action?.onClick()
            }}
          >
            {toast.action.label}
          </button>
        )}
      </div>
      <button
        type="button"
        className={styles.closeButton}
        aria-label={t('components.toast.a11y.closeButton')}
        onClick={onDismiss}
      >
        <span aria-hidden="true">×</span>
      </button>
    </div>
  )
}
