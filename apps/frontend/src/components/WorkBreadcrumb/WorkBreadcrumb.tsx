import { useTranslation } from 'react-i18next'
import { VOLUME_ROMAN_NUMERALS } from '../../constants/volumeRomanNumerals'
import type { WorkBreadcrumbProps } from './WorkBreadcrumb.types'
import styles from './WorkBreadcrumb.module.css'

export default function WorkBreadcrumb({ volume, part, onSelectAllWork, onSelectVolume, onSelectPart }: WorkBreadcrumbProps) {
  const { t } = useTranslation()
  const volumeNumber = volume
    ? VOLUME_ROMAN_NUMERALS[volume.position - 1] ?? volume.position
    : null
  const rootClassName = part ? `${styles.root} ${styles.hasSelectedPart}` : styles.root

  return (
    <nav className={rootClassName} aria-label={t('workBreadcrumb.a11y.label')}>
      <ol className={styles.list}>
        <li className={`${styles.item} ${styles.rootItem}`}>
          <button
            type="button"
            className={styles.link}
            aria-label={volume ? t('workBreadcrumb.a11y.returnToAllWork') : t('volumeList.allWork')}
            aria-current={volume ? undefined : 'page'}
            onClick={onSelectAllWork}
          >
            <span className={styles.fullLabel}>{t('volumeList.allWork')}</span>
            <span className={styles.compactLabel}>{t('workBreadcrumb.allWorkCompact')}</span>
          </button>
        </li>
        {volume && (
          <>
            <li className={styles.separator} aria-hidden="true">›</li>
            <li className={`${styles.item} ${styles.volumeItem}`}>
              <button
                type="button"
                className={styles.link}
                aria-label={part
                  ? t('workBreadcrumb.a11y.returnToVolume', { title: volume.title })
                  : t('workBreadcrumb.a11y.returnToAllWorkFromVolume', { title: volume.title })}
                aria-current={part ? undefined : 'page'}
                onClick={onSelectVolume}
              >
                <span className={styles.volumeNumber}>{volumeNumber}</span>
                <span className={styles.volumeTitleSeparator} aria-hidden="true">·</span>
                <span className={styles.volumeTitle}>{volume.title}</span>
              </button>
            </li>
          </>
        )}
        {volume && part && (
          <>
            <li className={styles.separator} aria-hidden="true">›</li>
            <li className={`${styles.item} ${styles.partItem}`}>
              <button
                type="button"
                className={`${styles.link} ${styles.partLink}`}
                aria-label={t('workBreadcrumb.a11y.returnToVolumeFromPart', { partTitle: part.title, volumeTitle: volume.title })}
                aria-current="page"
                onClick={() => onSelectPart(part.id, volume.id)}
              >
                <span className={styles.partTitle}>{part.title}</span>
              </button>
            </li>
          </>
        )}
      </ol>
    </nav>
  )
}
