import { useTranslation } from 'react-i18next'
import styles from './TagFilterBar.module.css'

export function TagSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { t } = useTranslation()
  return (
    <input type="search" value={value} className={styles.input} onChange={e => onChange(e.target.value)}
      aria-label={t('tagFilterBar.search')} placeholder={t('tagFilterBar.search')} />
  )
}
