import { useId, useState, type KeyboardEvent, type ReactNode } from 'react'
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

function markerId(source: TimelinePreview['source']) {
  return 'id' in source ? source.id : source.paragraphId
}

function useMarkerTabStop(groups: TimelineGroup<TimelinePreview['source']>[]) {
  const [lastFocused, setLastFocused] = useState<string | number | null>(null)
  const active = groups.some(group => markerId(group.quotes[0]) === lastFocused)
    ? lastFocused
    : groups.length ? markerId(groups[0].quotes[0]) : null
  return { active, setLastFocused }
}

function navigateMarkers(event: KeyboardEvent<SVGGElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  const buttons = Array.from(event.currentTarget.querySelectorAll<SVGRectElement>('[role="button"]'))
  const index = buttons.findIndex(button => button === event.target)
  if (index < 0) return
  event.preventDefault()
  switch (event.key) {
    case 'ArrowLeft': buttons[index - 1]?.focus(); break
    case 'ArrowRight': buttons[index + 1]?.focus(); break
    case 'Home': buttons[0].focus(); break
    case 'End': buttons.at(-1)?.focus(); break
  }
}

function MarkerToolbar({ label, children }: { label: string; children: ReactNode }) {
  const { t } = useTranslation()
  const hintId = useId()
  return (
    <g role="toolbar" aria-label={label} aria-describedby={hintId} onKeyDown={navigateMarkers}>
      <desc id={hintId}>{t('timelineBar.a11y.markerNavigationHint')}</desc>
      {children}
    </g>
  )
}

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
  const { active, setLastFocused } = useMarkerTabStop(groups)
  if (!groups.length) return null

  return (
    <MarkerToolbar label={t('timelineBar.a11y.savedMarkers')}>
      {groups.map((group, index) => {
        const quote = group.quotes[0]
        return (
          <Marker
            key={quote.id}
            tabIndex={active === quote.id ? 0 : -1}
            onFocus={() => setLastFocused(quote.id)}
            highlighted={hoveredResultId === quote.id}
            target={markerTarget(groups, index, viewBoxWidth, viewBoxScale)}
            scale={viewBoxScale}
            label={t('timelineBar.a11y.bookmark', { page: quote.pageNumber, index: index + 1, total: groups.length })}
            onOpen={() => onOpen(quote.id)}
            onHoverChange={onHoverChange}
            preview={{ source: quote, text: quote.selectedText }}
          />
        )
      })}
    </MarkerToolbar>
  )
}

export function SearchMatches({
  onOpen,
  hoveredResultId,
  groups,
  onHoverChange,
  t,
  viewBoxWidth,
  viewBoxScale,
}: {
  hoveredResultId?: string | number | null
  groups: TimelineGroup<SearchOverviewMarker>[]
  onOpen: (marker: SearchOverviewMarker) => void
  onHoverChange: (preview: TimelinePreview | null) => void
  t: TranslateFn
  viewBoxWidth: number
  viewBoxScale: number
}) {
  const { active, setLastFocused } = useMarkerTabStop(groups)
  if (!groups.length) return null
  return (
    <MarkerToolbar label={t('timelineBar.a11y.searchMarkers')}>
      {groups.map((group, index) => {
        const marker = group.quotes[0]
        const preview = { source: marker, text: marker.previewText }
        return (
          <Marker
            key={marker.paragraphId}
            tabIndex={active === marker.paragraphId ? 0 : -1}
            onFocus={() => setLastFocused(marker.paragraphId)}
            searchMatch
            highlighted={hoveredResultId === marker.paragraphId}
            target={markerTarget(groups, index, viewBoxWidth, viewBoxScale)}
            scale={viewBoxScale}
            label={t('timelineBar.a11y.searchMatch', {
              page: marker.pageNumber, index: index + 1, total: groups.length, preview: marker.previewText,
            })}
            onHoverChange={onHoverChange}
            onOpen={() => onOpen(marker)}
            preview={preview}
          />
        )
      })}
    </MarkerToolbar>
  )
}

function Marker({ searchMatch, highlighted, target, scale, label, onOpen, onHoverChange, preview, tabIndex, onFocus }: {
  tabIndex: number
  onFocus: () => void
  searchMatch?: boolean
  highlighted: boolean
  target: ReturnType<typeof markerTarget>
  scale: number
  label: string
  onOpen: () => void
  onHoverChange: (preview: TimelinePreview | null) => void
  preview: TimelinePreview
}) {
  const height = MARKER_TRACK_HEIGHT * 0.6
  const width = 1 / scale
  return (
    <>
      <rect
        data-highlighted={highlighted || undefined}
        className={searchMatch ? styles.searchMatch : styles.bookmark}
        x={target.left} width={target.width} y={TITLE_TRACK_HEIGHT} height={MARKER_TRACK_HEIGHT}
        role="button" tabIndex={tabIndex} aria-label={label}
        onClick={onOpen}
        onKeyDown={activateOnEnterOrSpace(onOpen)}
        onMouseEnter={() => onHoverChange({ ...preview, delayed: true })}
        onMouseLeave={() => onHoverChange(null)}
        onFocus={() => {
          onFocus()
          onHoverChange(preview)
        }}
        onBlur={() => onHoverChange(null)}
      />
      <rect className={styles.marker} aria-hidden="true"
        x={target.x - width / 2} width={width} y={VIEWBOX_HEIGHT - height} height={height} />
    </>
  )
}
