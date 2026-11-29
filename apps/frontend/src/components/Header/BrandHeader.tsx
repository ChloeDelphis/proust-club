import { useTranslation } from 'react-i18next'
import styles from './Header.module.css'

export default function BrandHeader() {
  const { t } = useTranslation()

  return (
    <header className={styles.root}>
      <div className={styles.brandBlock}>
        <span className={styles.brand}>{t('header.brand')}</span>
        <span className={styles.brandRule} aria-hidden="true" />
        <p className={styles.brandTagline}>{t('header.tagline')}</p>
      </div>
    </header>
  )
}
