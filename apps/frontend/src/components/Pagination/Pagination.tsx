import { useTranslation } from 'react-i18next'
import styles from './Pagination.module.css'

interface PaginationProps {
  page: number
  size: number
  total: number
  onPageChange: (page: number) => void
}

export default function Pagination({ page, size, total, onPageChange }: PaginationProps) {
  const { t } = useTranslation()
  const totalPages = Math.ceil(total / size)
  if (totalPages <= 1) return null

  const hasPrev = page > 0
  const hasNext = page < totalPages - 1

  return (
    <nav className={styles.root} aria-label={t('components.pagination.ariaLabel')}>
      <button
        className={styles.pageButton}
        aria-label={t('components.pagination.previousAriaLabel')}
        onClick={() => onPageChange(page - 1)}
        disabled={!hasPrev}
      >
        <span className={`${styles.chevron} ${styles.chevronPrevious}`} aria-hidden="true" />
        <span className={styles.pageLabel}>{t('components.pagination.previous')}</span>
      </button>
      <span className={styles.pageInfo}>{page + 1} / {totalPages}</span>
      <button
        className={styles.pageButton}
        aria-label={t('components.pagination.nextAriaLabel')}
        onClick={() => onPageChange(page + 1)}
        disabled={!hasNext}
      >
        <span className={styles.pageLabel}>{t('components.pagination.next')}</span>
        <span className={`${styles.chevron} ${styles.chevronNext}`} aria-hidden="true" />
      </button>
    </nav>
  )
}
