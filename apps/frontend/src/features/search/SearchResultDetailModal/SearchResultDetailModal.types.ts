import type { SearchHit } from '../../../api/search'
import type { GuestQuoteSaveDraft } from '../guestQuoteSaveContext'

export interface SearchResultDetailModalProps {
  hit: SearchHit | null
  unresolvedMarker?: { paragraphId: number; loading: boolean } | null
  onClose: () => void
  resumeDraft?: GuestQuoteSaveDraft | null
  searchContext?: Pick<GuestQuoteSaveDraft, 'query' | 'page' | 'volumeId' | 'partId'>
}
