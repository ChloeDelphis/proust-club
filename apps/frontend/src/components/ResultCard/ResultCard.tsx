import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import styles from './ResultCard.module.css'

interface ResultCardProps {
  volume: string
  part: string
  children: ReactNode
  footer?: ReactNode
}

export default function ResultCard({ volume, part, children, footer }: ResultCardProps) {
  const { t } = useTranslation()

  return (
    <article className={styles.root}>
      <header className={styles.location}>{t('resultCard.location', { volume, part })}</header>
      {children}
      {footer != null && <footer className={styles.footer}>{footer}</footer>}
    </article>
  )
}
