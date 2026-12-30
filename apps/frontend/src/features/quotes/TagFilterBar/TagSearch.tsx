import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import styles from './TagFilterBar.module.css'

export function TagSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { t } = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className={styles.search}>
      <input ref={input} type="search" value={value} className={styles.input} onChange={e => onChange(e.target.value)}
        aria-label={t('tagFilterBar.search')} placeholder={t('tagFilterBar.search')} />
      {value && (
        <button type="button" className={styles.clearSearch} aria-label={t('tagFilterBar.a11y.clearSearch')}
          onClick={() => {
            onChange('')
            input.current?.focus()
          }}>
          ×
        </button>
      )}
    </div>
  )
}
