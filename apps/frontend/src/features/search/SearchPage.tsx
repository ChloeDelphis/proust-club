import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { SearchHit } from '../../api/search'
import type { QuoteSelectionResponse } from '../../api/quote'
import { useCurrentUser } from '../auth/useCurrentUser'
import SearchForm from './SearchForm/SearchForm'
import ResultList from './ResultList/ResultList'
import ParagraphCard from './ParagraphCard/ParagraphCard'
import TimelineBar from '../quotes/TimelineBar/TimelineBar'
import TagFilterBar from '../quotes/TagFilterBar/TagFilterBar'
import QuoteCard from '../quotes/QuoteCard/QuoteCard'
import QuoteDetailModal from '../quotes/QuoteDetailModal/QuoteDetailModal'
import type { QuoteDetailModalQuote } from '../quotes/QuoteDetailModal/QuoteDetailModal.types'
import SearchResultDetailModal from './SearchResultDetailModal/SearchResultDetailModal'
import { useTimeline } from '../quotes/useTimeline'
import Spinner from '../../components/Spinner/Spinner'
import ErrorMessage from '../../components/ErrorMessage/ErrorMessage'
import EmptyState from '../../components/EmptyState/EmptyState'
import styles from './SearchPage.module.css'
import { useCorpusSearchQuery } from './useCorpusSearchQuery'
import { SEARCH_PAGE_SIZE } from './searchConstants'
import { useCorpusSearchOverviewQuery } from './useCorpusSearchOverviewQuery'
import { useSavedQuotesQuery } from './useSavedQuotesQuery'
import { useGuestQuoteSave } from './useGuestQuoteSave'
import { useVolumeSelection } from './useVolumeSelection'
import WorkBreadcrumb from '../../components/WorkBreadcrumb/WorkBreadcrumb'
import { useVolumes } from '../quotes/useVolumes'

// The text filter takes priority over "no tag selected" in the message: a query present means the
// empty result is about the search, not about the (lack of a) tag filter.
function savedScopeEmptyStateKey(tagIds: string[], query: string): string {
  if (query) return 'searchPage.emptyStateNoTextMatch'
  if (!tagIds.length) return 'searchPage.emptyStateNoQuotes'
  return 'searchPage.emptyStateNoTagMatch'
}

export default function SearchPage() {
  const { searchRevision } = useVolumeSelection()
  return <SearchSession key={searchRevision} />
}

function SearchSession() {
  const { t } = useTranslation()
  const { draft, clearDraft } = useGuestQuoteSave()
  const { selectedVolumeId, selectedPartId, selectionRevision, selectVolume, selectPart } = useVolumeSelection()
  const { data: volumes } = useVolumes()
  const { data: currentUser } = useCurrentUser()
  const selectedVolume = volumes?.find(volume => volume.id === selectedVolumeId) ?? null
  const selectedPart = selectedVolume?.parts.find(part => part.id === selectedPartId) ?? null
  const isConnected = currentUser !== null && currentUser !== undefined
  const [query, setQuery] = useState(() => draft?.query ?? '')
  const isQueryValid = query.trim().length >= 2
  const [scope, setScope] = useState<'corpus' | 'saved'>('corpus')
  const [tagIds, setTagIds] = useState<string[]>([])
  const [pagination, setPagination] = useState(() => ({ selectionRevision, page: draft?.page ?? 0 }))
  const page = pagination.selectionRevision === selectionRevision ? pagination.page : 0
  const resultsAnchorRef = useRef<HTMLDivElement>(null)
  const shouldScrollToResultsRef = useRef(false)
  // The selected quote is a snapshot owned by the modal, not a pointer into a filtered query.
  // It must remain available if removing a tag makes the quote disappear from the frieze/list, or
  // if the frieze request fails after a quote was opened from the saved-citations list.
  const [selectedDetailQuote, setSelectedDetailQuote] = useState<{ userId: string; quote: QuoteDetailModalQuote } | null>(null)
  const savedActive = scope === 'saved' && isConnected
  const corpusActive = scope === 'corpus' && isQueryValid
  const timelineQuery = useTimeline(tagIds, query, savedActive)
  const [hoveredResult, setHoveredResult] = useState<string | number | null>(null)
  const [detailHit, setDetailHit] = useState<SearchHit | null>(null)
  const [markerDetail, setMarkerDetail] = useState<{ paragraphId: number; page: number } | null>(null)

  function setPage(nextPage: number) {
    setPagination({ selectionRevision, page: nextPage })
  }

  function handlePageChange(nextPage: number) {
    shouldScrollToResultsRef.current = true
    setPage(nextPage)
  }

  useEffect(() => {
    if (!shouldScrollToResultsRef.current) return
    shouldScrollToResultsRef.current = false
    resultsAnchorRef.current?.scrollIntoView({ behavior: 'auto', block: 'start' })
  }, [page])

  function handleSearch(q: string) {
    setQuery(q)
    setPage(0)
  }

  function selectScope(nextScope: 'corpus' | 'saved', nextTagIds: string[] = []) {
    setScope(nextScope)
    setTagIds(nextTagIds)
    setPage(0)
  }

  // Discard the private search on session expiry without submitting it to the corpus.
  if (scope === 'saved' && !isConnected) {
    selectScope('corpus')
    setQuery('')
    setSelectedDetailQuote(null)
  }

  function handleSelectVolume(id: number | null) {
    selectVolume(id)
    setPage(0)
  }

  function handleSelectPart(partId: number, volumeId: number) {
    selectPart(partId, volumeId)
    setPage(0)
  }

  function handleOpenQuote(quoteId: string) {
    const quote = timelineQuery.data?.quotes.find(item => item.id === quoteId)
    if (quote && currentUser) setSelectedDetailQuote({ userId: currentUser.uuid, quote })
  }

  function handleOpenSavedQuote(quote: QuoteSelectionResponse) {
    if (!currentUser) return
    setSelectedDetailQuote({
      userId: currentUser.uuid,
      quote: timelineQuery.data?.quotes.find(item => item.id === quote.id) ?? quote,
    })
  }

  function handleDetailTagsChange(tags: QuoteDetailModalQuote['tags']) {
    if (!currentUser) return
    setSelectedDetailQuote(current => current?.userId === currentUser.uuid
      ? { ...current, quote: { ...current.quote, tags } }
      : current)
  }

  const corpusQuery = useCorpusSearchQuery({
    query,
    volumeId: selectedVolumeId,
    partId: selectedPartId,
    page,
    enabled: corpusActive,
  })
  const corpusOverviewQuery = useCorpusSearchOverviewQuery(query, corpusActive)
  const markerQuery = useCorpusSearchQuery({
    query,
    volumeId: selectedVolumeId,
    partId: selectedPartId,
    page: markerDetail?.page ?? page,
    enabled: markerDetail !== null && markerDetail.page !== page,
  })
  const markerHit = markerDetail && !markerQuery.isPlaceholderData
    ? markerQuery.data?.results.find(hit => hit.paragraphId === markerDetail.paragraphId)
    : null
  const resumedDetailHit = draft?.resumeInDetail
    ? corpusQuery.data?.results.find(hit => hit.paragraphId === draft.paragraphId) ?? null
    : null

  const savedQuery = useSavedQuotesQuery({
    tagIds,
    query,
    volumeId: selectedVolumeId,
    partId: selectedPartId,
    page,
    enabled: savedActive,
  })

  // Disabled queries can still expose cached results from the other scope.
  const showBookmarks = savedActive && savedQuery.isSuccess && savedQuery.data.total > 0 && timelineQuery.isSuccess
  const showMatches = corpusActive && corpusQuery.isSuccess && corpusQuery.data.total > 0

  const activeSelectedQuote = selectedDetailQuote && selectedDetailQuote.userId === currentUser?.uuid
    ? selectedDetailQuote.quote
    : null
  const detailQuote = activeSelectedQuote
  const detailVolumeTitle = detailQuote && 'volumeId' in detailQuote
    ? timelineQuery.data?.volumes.find(v => v.id === detailQuote.volumeId)?.title
    : undefined

  let content: ReactNode = null

  if (!savedActive) {
    if (!isQueryValid) {
      content = (
        <div className={styles.searchPrompt}>
          <p className={styles.searchPromptMessage}>{t('searchPage.typeToSearch')}</p>
        </div>
      )
    } else if (corpusQuery.isPending) {
      content = <Spinner />
    } else if (corpusQuery.isError) {
      content = <ErrorMessage message={t('common.genericError')} />
    } else if (corpusQuery.data.results.length === 0) {
      content = <EmptyState message={t('searchPage.emptyState', { query })} />
    } else {
      content = (
        <ResultList
          results={corpusQuery.data.results}
          onHover={setHoveredResult}
          getKey={hit => hit.paragraphId}
          renderItem={hit => (
            <ParagraphCard
              hit={hit}
              onOpenDetail={setDetailHit}
              resumeDraft={draft?.paragraphId === hit.paragraphId && !draft.resumeInDetail ? draft : null}
              searchContext={{ query, page, volumeId: selectedVolumeId, partId: selectedPartId }}
            />
          )}
          total={corpusQuery.data.total}
          page={corpusQuery.data.page}
          size={corpusQuery.data.size}
          isFetching={corpusQuery.isFetching}
          onPageChange={handlePageChange}
        />
      )
    }
  } else if (savedQuery.isPending) {
    content = <Spinner />
  } else if (savedQuery.isError) {
    content = <ErrorMessage message={t('common.genericError')} />
  } else if (savedQuery.data.results.length === 0) {
    content = <EmptyState message={t(savedScopeEmptyStateKey(tagIds, query))} />
  } else {
    content = (
      <ResultList
        results={savedQuery.data.results}
        onHover={setHoveredResult}
        getKey={quote => quote.id}
        renderItem={quote => <QuoteCard quote={quote} onOpenDetail={handleOpenSavedQuote} />}
        total={savedQuery.data.total}
        page={savedQuery.data.page}
        size={savedQuery.data.size}
        isFetching={savedQuery.isFetching}
        onPageChange={handlePageChange}
      />
    )
  }

  return (
    <main className={styles.root}>
      <TimelineBar
        savedQuotes={showBookmarks ? timelineQuery.data.quotes : undefined}
        previewQuery={query}
        selectedVolumeId={selectedVolumeId}
        selectedPartId={selectedPartId}
        hoveredResultId={hoveredResult}
        corpusSearchOverview={showMatches ? corpusOverviewQuery.data : undefined}
        onSelectVolume={handleSelectVolume}
        onSelectPart={handleSelectPart}
        onOpenQuote={handleOpenQuote}
        onOpenSearchMatch={(paragraphId, resultIndex) => {
          // The filtered overview and the paginated results share the same reading order.
          setMarkerDetail({ paragraphId, page: Math.floor(resultIndex / SEARCH_PAGE_SIZE) })
        }}
      />
      {savedActive && timelineQuery.isError && <ErrorMessage message={t('timelineBar.loadError')} />}
      <div className={styles.searchContent}>
        <div className={styles.mobileBreadcrumb}>
          {selectedVolume && (
            <WorkBreadcrumb
              volume={selectedVolume}
              part={selectedPart ?? null}
              onSelectAllWork={() => handleSelectVolume(null)}
              onSelectVolume={() => handleSelectVolume(selectedVolume.id)}
              onSelectPart={(partId, volumeId) => handleSelectPart(partId, volumeId)}
            />
          )}
        </div>
        <SearchForm key={query} initialValue={query} onSubmit={handleSearch} />
        {isConnected && (
          <TagFilterBar
            scope={scope}
            hasOtherFilters={Boolean(query.trim() || selectedVolumeId || selectedPartId)}
            activeTagIds={tagIds}
            onSelectTags={ids => selectScope('saved', ids)}
            onSelectCorpusScope={() => selectScope('corpus')}
          />
        )}
        <div ref={resultsAnchorRef} className={styles.resultsAnchor}>
          {content}
        </div>
      </div>
      {isConnected && (
        <QuoteDetailModal
          quote={detailQuote}
          volumeTitle={detailVolumeTitle}
          onTagsChange={handleDetailTagsChange}
          onClose={() => setSelectedDetailQuote(null)}
        />
      )}
      <SearchResultDetailModal
        hit={markerHit ?? detailHit ?? resumedDetailHit}
        unresolvedMarker={markerDetail && !markerHit
          ? { paragraphId: markerDetail.paragraphId, loading: markerQuery.isFetching }
          : null}
        onClose={() => {
          setDetailHit(null)
          setMarkerDetail(null)
          if (draft?.resumeInDetail) clearDraft()
        }}
        resumeDraft={draft?.resumeInDetail ? draft : null}
        searchContext={{ query, page: markerDetail?.page ?? page, volumeId: selectedVolumeId, partId: selectedPartId }}
      />
    </main>
  )
}
