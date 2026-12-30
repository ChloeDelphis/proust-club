import type { TimelineQuote } from '../../../api/quote'
import type { SearchOverviewMarker, SearchOverviewResponse } from '../../../api/search'

export interface TimelineBarProps {
  savedQuotes?: TimelineQuote[]
  previewQuery?: string
  selectedVolumeId: number | null
  selectedPartId: number | null
  hoveredResultId?: number | string | null
  corpusSearchOverview?: SearchOverviewResponse
  onSelectVolume: (id: number | null) => void
  onSelectPart: (partId: number, volumeId: number) => void
  onOpenSearchMatch: (paragraphId: number, resultIndex: number) => void
  // The parent owns the detail modal (QuoteCard, in the results list, opens the same one) — a
  // bookmark click just reports which quote, rather than TimelineBar keeping its own instance.
  onOpenQuote: (id: string) => void
}

export type TimelinePreview = { source: TimelineQuote | SearchOverviewMarker; text: string; delayed?: boolean }
