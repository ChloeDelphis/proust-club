import { useTranslation } from 'react-i18next'
import type { SearchOverviewMarker } from '../../../api/search'
import type { TimelineQuote } from '../../../api/quote'
import type { TimelineGroup } from './positionTimelineQuotes'
import styles from './TimelineBar.module.css'
import { activateOnEnterOrSpace } from './timelineLayerUtils'
import type { TimelinePreview } from './TimelineBar.types'
import {
  MARKER_TRACK_HEIGHT,
  TITLE_TRACK_HEIGHT,
  VIEWBOX_HEIGHT,
  markerTarget,
} from './timelineSvgLayout'

type TranslateFn = ReturnType<typeof useTranslation>['t']

export function Bookmarks({
  hoveredResultId,
  groups,
  onOpen,
  onHoverChange,
  t,
  viewBoxWidth,
  viewBoxScale,
}: {
  hoveredResultId?: string | number | null
  groups: TimelineGroup<TimelineQuote>[]
  onOpen: (id: string) => void
  onHoverChange: (preview: TimelinePreview | null) => void
  t: TranslateFn
  viewBoxWidth: number
  viewBoxScale: number
}) {
  const pageCounts = new Map<number, number>()
  for (const group of groups) {
    const page = group.quotes[0].pageNumber
    pageCounts.set(page, (pageCounts.get(page) ?? 0) + 1)
  }
  const pageIndexes = new Map<number, number>()

  return (
    <>
      {groups.map((group, index) => {
        const quote = group.quotes[0]
        const page = quote.pageNumber
        const pageIndex = (pageIndexes.get(page) ?? 0) + 1
        pageIndexes.set(page, pageIndex)
        const pageCount = pageCounts.get(page) ?? 1
        return (
          <Marker
            key={quote.id}
            highlighted={hoveredResultId === quote.id}
            target={markerTarget(groups, index, viewBoxWidth, viewBoxScale)}
            scale={viewBoxScale}
            label={pageCount > 1
              ? t('timelineBar.bookmarkDuplicatePageAriaLabel', { page, index: pageIndex, total: pageCount })
              : t('timelineBar.bookmarkAriaLabel', { page })}
            onOpen={() => onOpen(quote.id)}
            onHoverChange={onHoverChange}
            preview={{ text: quote.selectedText, offsetPercent: group.offsetPercent }}
          />
        )
      })}
    </>
  )
}

export function SearchMatches({
  hoveredResultId,
  groups,
  onHoverChange,
  t,
  viewBoxWidth,
  viewBoxScale,
}: {
  hoveredResultId?: string | number | null
  groups: TimelineGroup<SearchOverviewMarker>[]
  onHoverChange: (preview: TimelinePreview | null) => void
  t: TranslateFn
  viewBoxWidth: number
  viewBoxScale: number
}) {
  return (
    <>
      {groups.map((group, index) => {
        const marker = group.quotes[0]
        const preview = { text: marker.previewText, offsetPercent: group.offsetPercent }
        return (
          <Marker
            key={marker.paragraphId}
            highlighted={hoveredResultId === marker.paragraphId}
            target={markerTarget(groups, index, viewBoxWidth, viewBoxScale)}
            scale={viewBoxScale}
            label={t('timelineBar.searchMatchAriaLabel', { page: marker.pageNumber, preview: marker.previewText })}
            onHoverChange={onHoverChange}
            preview={preview}
          />
        )
      })}
    </>
  )
}

function Marker({ highlighted, target, scale, label, onOpen, onHoverChange, preview }: {
  highlighted: boolean
  target: ReturnType<typeof markerTarget>
  scale: number
  label: string
  onOpen?: () => void
  onHoverChange: (preview: TimelinePreview | null) => void
  preview: TimelinePreview
}) {
  const height = MARKER_TRACK_HEIGHT * 0.6
  const width = 1 / scale
  return (
    <>
      <rect
        data-highlighted={highlighted || undefined}
        className={onOpen ? styles.bookmark : styles.searchMatch}
        x={target.left} width={target.width} y={TITLE_TRACK_HEIGHT} height={MARKER_TRACK_HEIGHT}
        role={onOpen ? 'button' : 'img'} tabIndex={0} aria-label={label}
        onClick={onOpen}
        onKeyDown={onOpen && activateOnEnterOrSpace(onOpen)}
        onMouseEnter={() => onHoverChange(preview)}
        onMouseLeave={() => onHoverChange(null)}
        onFocus={() => onHoverChange(preview)}
        onBlur={() => onHoverChange(null)}
      />
      <rect className={styles.marker} aria-hidden="true"
        x={target.x - width / 2} width={width} y={VIEWBOX_HEIGHT - height} height={height} />
    </>
  )
}
