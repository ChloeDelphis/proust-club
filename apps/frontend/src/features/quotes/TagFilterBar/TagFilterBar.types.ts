export interface TagFilterBarProps {
  scope: 'corpus' | 'saved'
  hasOtherFilters?: boolean
  activeTagIds: string[]
  onSelectTags: (ids: string[]) => void
  onSelectCorpusScope: () => void
}
