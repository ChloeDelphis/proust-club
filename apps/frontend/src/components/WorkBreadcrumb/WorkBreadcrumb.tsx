import { useTranslation } from 'react-i18next'
import { VOLUME_ROMAN_NUMERALS } from '../../constants/volumeRomanNumerals'
import type { WorkBreadcrumbProps } from './WorkBreadcrumb.types'
import styles from './WorkBreadcrumb.module.css'

export default function WorkBreadcrumb({ volume, part, onSelectAllWork, onSelectVolume }: WorkBreadcrumbProps) {
  const { t } = useTranslation()
  const volumeNumber = volume
    ? VOLUME_ROMAN_NUMERALS[volume.position - 1] ?? volume.position
    : null

  return (
    <nav className={styles.root} aria-label={t('workBreadcrumb.ariaLabel')}>
      <ol className={styles.list}>
        <li className={`${styles.item} ${styles.rootItem}`}>
          {volume ? (
            <button
              type="button"
              className={styles.link}
              aria-label={t('workBreadcrumb.returnToAllWork')}
              onClick={onSelectAllWork}
            >
              {t('volumeList.allWork')}
            </button>
          ) : (
            <span className={styles.current} aria-current="page">{t('volumeList.allWork')}</span>
          )}
        </li>
        {volume && (
          <>
            <li className={styles.separator} aria-hidden="true">›</li>
            <li className={`${styles.item} ${styles.volumeItem}`}>
              {part ? (
                <button
                  type="button"
                  className={styles.link}
                  aria-label={t('workBreadcrumb.returnToVolume', { title: volume.title })}
                  onClick={onSelectVolume}
                >
                  <span className={styles.volumeNumber}>{volumeNumber}</span>
                  <span aria-hidden="true"> · </span>
                  <span className={styles.volumeTitle}>{volume.title}</span>
                </button>
              ) : (
                <span className={styles.current} aria-current="page">
                  <span className={styles.volumeNumber}>{volumeNumber}</span>
                  <span aria-hidden="true"> · </span>
                  <span className={styles.volumeTitle}>{volume.title}</span>
                </span>
              )}
            </li>
          </>
        )}
        {part && (
          <>
            <li className={styles.separator} aria-hidden="true">›</li>
            <li className={`${styles.item} ${styles.partItem}`}>
              <span className={styles.current} aria-current="page">{part.title}</span>
            </li>
          </>
        )}
      </ol>
    </nav>
  )
}
