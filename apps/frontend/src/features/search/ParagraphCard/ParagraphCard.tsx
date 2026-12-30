import type { SearchHit } from '../../../api/search'
import ResultCard from '../../../components/ResultCard/ResultCard'
import QuoteSelection from '../QuoteSelection/QuoteSelection'
import { createSearchExcerpt } from '../createSearchExcerpt'
import type { GuestQuoteSaveDraft } from '../guestQuoteSaveContext'

interface ParagraphCardProps {
  hit: SearchHit
  onOpenDetail: (hit: SearchHit) => void
  resumeDraft?: GuestQuoteSaveDraft | null
  searchContext?: Pick<GuestQuoteSaveDraft, 'query' | 'page' | 'volumeId' | 'partId'>
}

// The excerpt opens details on click, while an active native selection remains reserved for
// QuoteSelection's "Sauvegarder" flow.
export default function ParagraphCard({ hit, onOpenDetail, resumeDraft = null, searchContext = { query: '', page: 0, volumeId: null, partId: null } }: ParagraphCardProps) {
  const { paragraphId, text, startOffset, endOffset, volume, part } = hit
  const excerpt = createSearchExcerpt(text, { start: startOffset, end: endOffset })
  const excerptText = text.slice(excerpt.start, excerpt.end)
  const openDetail = () => onOpenDetail(hit)

  return (
    <ResultCard volume={volume} part={part} onOpenDetail={openDetail}>
      <QuoteSelection
        paragraphId={paragraphId}
        text={excerptText}
        highlightRange={{ start: startOffset - excerpt.start, end: endOffset - excerpt.start }}
        sourceOffset={excerpt.start}
        hasLeadingEllipsis={excerpt.hasLeadingEllipsis}
        hasTrailingEllipsis={excerpt.hasTrailingEllipsis}
        onOpenDetail={openDetail}
        resumeDraft={resumeDraft}
        searchContext={searchContext}
      />
    </ResultCard>
  )
}
