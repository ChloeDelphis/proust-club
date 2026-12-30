import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import styles from './ResultCard.module.css'

interface ResultCardProps {
  volume: string
  part: string
  onOpenDetail: () => void
  children: ReactNode
  footer?: ReactNode
}

export default function ResultCard({ volume, part, onOpenDetail, children, footer }: ResultCardProps) {
  const { t } = useTranslation()

  return (
    <article className={styles.root}>
      <header>
        <button type="button" className={styles.location} onClick={onOpenDetail}>
          {t('resultCard.location', { volume, part })}
        </button>
      </header>
      {children}
      {footer != null && <footer className={styles.footer}>{footer}</footer>}
    </article>
  )
}
