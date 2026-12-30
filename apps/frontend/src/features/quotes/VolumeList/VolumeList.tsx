import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import FilterButton from '../../../components/FilterButton/FilterButton'
import { useVolumes } from '../useVolumes'
import type { VolumeListProps } from './VolumeList.types'
import styles from './VolumeList.module.css'

export default function VolumeList(props: VolumeListProps) {
  const { selectedVolumeId, onSelectVolume } = props
  const partSelection = props.showParts ? props : null
  const selectedPartId = partSelection?.selectedPartId ?? null
  const { t } = useTranslation()
  const [expandedVolumeId, setExpandedVolumeId] = useState<number | null>(selectedPartId !== null ? selectedVolumeId : null)

  const { data: volumes, isPending, isError } = useVolumes()

  if (isPending || isError || !volumes || volumes.length === 0) return null

  return (
    <nav aria-label={t('timelineBar.a11y.volumeFilter')}>
      <ul className={styles.list}>
        <li key="all-work">
          <FilterButton variant="list" active={selectedVolumeId === null} onClick={() => onSelectVolume(null)}>
            {t('volumeList.allWork')}
          </FilterButton>
        </li>
        {volumes.map(volume => {
          const isExpanded = expandedVolumeId === volume.id
          const isVolumeSelected = selectedVolumeId === volume.id && selectedPartId === null
          const hasSelectedPart = selectedVolumeId === volume.id && selectedPartId !== null

          return (
            <li key={volume.id} className={styles.volumeItem}>
              <div className={hasSelectedPart ? `${styles.volumeRow} ${styles.hasSelectedPart}` : styles.volumeRow}>
                <FilterButton variant="list" active={isVolumeSelected} onClick={() => onSelectVolume(volume.id)}>
                  {volume.title}
                </FilterButton>
                {partSelection && volume.parts.length > 0 && (
                  <button
                    type="button"
                    className={styles.expandButton}
                    aria-label={t(isExpanded ? 'volumeList.a11y.collapseParts' : 'volumeList.a11y.expandParts', { title: volume.title })}
                    aria-expanded={isExpanded}
                    aria-controls={`volume-parts-${volume.id}`}
                    onClick={() => setExpandedVolumeId(current => current === volume.id ? null : volume.id)}
                  >
                    <span className={styles.chevron} aria-hidden="true" />
                  </button>
                )}
              </div>
              {partSelection && volume.parts.length > 0 && (
                <div
                  id={`volume-parts-${volume.id}`}
                  className={isExpanded ? styles.partListPanel : `${styles.partListPanel} ${styles.isCollapsed}`}
                  aria-hidden={!isExpanded}
                  inert={!isExpanded}
                >
                  <ul className={styles.partList}>
                    {volume.parts.map(part => (
                      <li
                        key={part.id}
                        className={partSelection.selectedPartId === part.id ? styles.isSelectedPart : undefined}
                      >
                        <FilterButton
                          variant="list"
                          active={partSelection.selectedPartId === part.id}
                          onClick={() => partSelection.onSelectPart(part.id, volume.id)}
                        >
                          {part.title}
                        </FilterButton>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
