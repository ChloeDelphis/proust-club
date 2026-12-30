import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import TimelineBar from './TimelineBar'
import type { TimelineQuote } from '../../../api/quote'
import type { SearchOverviewResponse } from '../../../api/search'
import * as volumeApi from '../../../api/volume'
import ToastProvider from '../../../components/Toast/ToastProvider'
import { quoteId } from './timelineTestFixtures'

// TimelineBar is controlled (selectedVolumeId/onSelectVolume owned by the parent in real usage,
// SearchPage) — this feeds the prop back so tests can observe the effect of clicking a zone
// directly in the bar, same pattern as any other controlled-component test in this codebase.
function ControlledTimelineBar({ savedQuotes }: { savedQuotes: TimelineQuote[] }) {
  const [selectedVolumeId, setSelectedVolumeId] = useState<number | null>(null)
  const [selectedPartId, setSelectedPartId] = useState<number | null>(null)
  function selectVolume(id: number | null) {
    if (id === null) {
      setSelectedVolumeId(null)
      setSelectedPartId(null)
      return
    }

    if (selectedVolumeId === id && selectedPartId !== null) {
      setSelectedPartId(null)
      return
    }
    setSelectedVolumeId(current => current === id ? null : id)
    setSelectedPartId(null)
  }
  function selectPart(partId: number, volumeId: number) {
    setSelectedVolumeId(volumeId)
    setSelectedPartId(current => current === partId ? null : partId)
  }
  return <TimelineBar savedQuotes={savedQuotes} selectedVolumeId={selectedVolumeId} selectedPartId={selectedPartId} onSelectVolume={selectVolume} onSelectPart={selectPart} onOpenSearchMatch={vi.fn()} onOpenQuote={vi.fn()} />
}

vi.mock('../../../api/volume')

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>{children}</ToastProvider>
    </QueryClientProvider>
  )
}

const volumes: volumeApi.VolumeResponse[] = [
  { id: 1, title: 'Du Côté de Chez Swann', position: 1, minPage: 1, maxPage: 103, parts: [
    { id: 11, title: 'Combray', position: 1, startPage: 1 },
    { id: 12, title: 'Un amour de Swann', position: 2, startPage: 44 },
    { id: 13, title: 'Noms de pays : le nom', position: 3, startPage: 96 },
  ] },
  { id: 2, title: "À l'Ombre des Jeunes Filles en Fleurs", position: 2, minPage: 104, maxPage: 183, parts: [
    { id: 21, title: 'Autour de Mme Swann', position: 1, startPage: 104 },
  ] },
]

function makeQuote(n: number, pageNumber: number, volumeId: number, selectedText = `citation ${n}`): TimelineQuote {
  return { id: quoteId(n), paragraphId: n, pageNumber, volumeId, selectedText, comment: null, tags: [], createdAt: '2026-08-07T00:00:00Z' }
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(volumeApi.getVolumes).mockResolvedValue(volumes)
})

it('shows the corpus structure when no results are active', async () => {
  render(<TimelineBar selectedVolumeId={null} selectedPartId={null} onSelectPart={vi.fn()} onSelectVolume={vi.fn()} onOpenSearchMatch={vi.fn()} onOpenQuote={vi.fn()} />, { wrapper })

  expect(await screen.findByRole('group', { name: 'Structure des tomes de l’œuvre' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^Citation page/ })).not.toBeInTheDocument()
  expect(volumeApi.getVolumes).toHaveBeenCalledOnce()
})

it('shows a spinner while loading', () => {
  vi.mocked(volumeApi.getVolumes).mockReturnValueOnce(new Promise(() => {}))

  render(<TimelineBar selectedVolumeId={null} selectedPartId={null} onSelectPart={vi.fn()} onSelectVolume={vi.fn()} onOpenSearchMatch={vi.fn()} onOpenQuote={vi.fn()} />, { wrapper })

  expect(screen.getByRole('status')).toBeInTheDocument()
})

it('shows an error message when the request fails', async () => {
  vi.mocked(volumeApi.getVolumes).mockRejectedValueOnce(new Error('HTTP 500'))

  render(<TimelineBar selectedVolumeId={null} selectedPartId={null} onSelectPart={vi.fn()} onSelectVolume={vi.fn()} onOpenSearchMatch={vi.fn()} onOpenQuote={vi.fn()} />, { wrapper })

  expect(await screen.findByRole('alert')).toBeInTheDocument()
})

it('uses one tab stop for bookmarks and remembers the last focused bookmark', async () => {
  const user = userEvent.setup()
  const quotes = [makeQuote(1, 9, 1), makeQuote(2, 9, 1), makeQuote(3, 150, 2)]
  const onOpenQuote = vi.fn()
  render(
    <>
      <TimelineBar savedQuotes={quotes} selectedVolumeId={null} selectedPartId={null}
        onSelectVolume={vi.fn()} onSelectPart={vi.fn()} onOpenSearchMatch={vi.fn()} onOpenQuote={onOpenQuote} />
      <input type="search" />
    </>,
    { wrapper },
  )
  const [first, second, last] = await screen.findAllByRole('button', { name: /^Citation page/ })
  expect(screen.getByRole('toolbar', { name: 'Signets des citations enregistrées' }))
    .toHaveAccessibleDescription(/flèches gauche et droite.*Entrée/)
  expect(second).toHaveAccessibleName('Citation page 9, signet 2 sur 3')
  expect([first.tabIndex, second.tabIndex, last.tabIndex]).toEqual([0, -1, -1])
  await user.click(screen.getByRole('searchbox'))
  await user.tab({ shift: true })
  expect(first).toHaveFocus()
  await user.keyboard('{ArrowRight}')
  expect(second).toHaveFocus()
  expect(screen.getByRole('tooltip')).toHaveTextContent('citation 2')
  await user.keyboard(' ')
  expect(onOpenQuote).toHaveBeenCalledWith(quotes[1].id)
  await user.tab()
  expect(screen.getByRole('searchbox')).toHaveFocus()
  await user.tab({ shift: true })
  expect(second).toHaveFocus()
  await user.keyboard('{End}{ArrowRight}')
  expect(last).toHaveFocus()
  await user.keyboard('{ArrowLeft}')
  expect(second).toHaveFocus()
  await user.keyboard('{Home}{ArrowLeft}')
  expect(first).toHaveFocus()
})

it('renders one bookmark per saved quote', async () => {
  const quotes = [makeQuote(1, 9, 1), makeQuote(2, 150, 2)]

  render(<TimelineBar savedQuotes={quotes} selectedVolumeId={null} selectedPartId={null} onSelectPart={vi.fn()} onSelectVolume={vi.fn()} onOpenSearchMatch={vi.fn()} onOpenQuote={vi.fn()} />, { wrapper })

  expect(await screen.findByRole('button', { name: /Citation page 9,/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Citation page 150,/ })).toBeInTheDocument()
})

it('keeps multiple bookmarks on the same page independently clickable and identifiable', async () => {
  const quotes = [makeQuote(1, 9, 1), makeQuote(2, 9, 1)]
  const onOpenQuote = vi.fn()
  const user = userEvent.setup()

  render(<TimelineBar savedQuotes={quotes} selectedVolumeId={null} selectedPartId={null} onSelectPart={vi.fn()} onSelectVolume={vi.fn()} onOpenSearchMatch={vi.fn()} onOpenQuote={onOpenQuote} />, { wrapper })

  const firstBookmark = await screen.findByRole('button', { name: 'Citation page 9, signet 1 sur 2' })
  const secondBookmark = screen.getByRole('button', { name: 'Citation page 9, signet 2 sur 2' })
  expect(firstBookmark.getAttribute('x')).not.toBe(secondBookmark.getAttribute('x'))

  await user.click(firstBookmark)
  await user.click(secondBookmark)

  expect(onOpenQuote).toHaveBeenNthCalledWith(1, quoteId(1))
  expect(onOpenQuote).toHaveBeenNthCalledWith(2, quoteId(2))
})

it('zooming by clicking directly on a volume zone in the bar hides bookmarks from other volumes', async () => {
  const quotes = [makeQuote(1, 9, 1), makeQuote(2, 150, 2)]
  const user = userEvent.setup()

  render(<ControlledTimelineBar savedQuotes={quotes} />, { wrapper })
  await screen.findByRole('button', { name: /Citation page 150,/ })

  await user.click(screen.getByRole('button', { name: 'Filtrer les résultats sur Du Côté de Chez Swann et zoomer sur ce tome' }))

  expect(screen.getByRole('button', { name: /Citation page 9,/ })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Citation page 150,/ })).not.toBeInTheDocument()
})

it('filters bookmarks by part and returns to the tome when the active part is selected again', async () => {
  const quotes = [makeQuote(1, 9, 1), makeQuote(2, 50, 1), makeQuote(3, 100, 1), makeQuote(4, 150, 2)]
  const user = userEvent.setup()

  render(<ControlledTimelineBar savedQuotes={quotes} />, { wrapper })
  await screen.findByRole('button', { name: /Citation page 150,/ })

  await user.click(screen.getByRole('button', { name: 'Filtrer les résultats sur Du Côté de Chez Swann et zoomer sur ce tome' }))
  await user.click(screen.getByRole('button', { name: 'Filtrer les résultats sur Un amour de Swann et zoomer sur cette partie' }))

  expect(screen.getByRole('button', { name: 'Citation page 50, signet 1 sur 1' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Citation page 9,/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Citation page 100,/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Citation page 150,/ })).not.toBeInTheDocument()

  await user.click(screen.getAllByRole('button', { name: 'Revenir au tome Du Côté de Chez Swann' })[0])

  expect(screen.getByRole('button', { name: /Citation page 9,/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Citation page 50,/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Citation page 100,/ })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Citation page 150,/ })).not.toBeInTheDocument()
})

it('keeps the selected volume zone reachable while hiding the others from the accessibility tree', async () => {
  const quotes = [makeQuote(1, 9, 1), makeQuote(2, 150, 2)]
  const user = userEvent.setup()

  const { container } = render(<ControlledTimelineBar savedQuotes={quotes} />, { wrapper })
  await screen.findByRole('button', { name: 'Filtrer les résultats sur Du Côté de Chez Swann et zoomer sur ce tome' })

  await user.click(screen.getByRole('button', { name: 'Filtrer les résultats sur Du Côté de Chez Swann et zoomer sur ce tome' }))

  // The selected zone stays reachable — its accessible name now reflects that clicking it again
  // zooms back out, not further in.
  expect(screen.getByRole('button', { name: 'Afficher les résultats de tous les tomes' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Filtrer les résultats sur Du Côté de Chez Swann et zoomer sur ce tome' })).not.toBeInTheDocument()

  // The other volume's zone is unreachable via role query — aria-hidden + tabIndex={-1}, not just
  // visually faded via CSS pointer-events. Note: `{ hidden: true }` does *not* help here — per the
  // ARIA spec aria-hidden removes the element's exposed role entirely, so role-based queries can't
  // find it even with that option; a direct DOM query is the only way to check it is still mounted.
  expect(screen.queryByRole('button', { name: "Filtrer les résultats sur À l'Ombre des Jeunes Filles en Fleurs et zoomer sur ce tome" })).not.toBeInTheDocument()
  // ...but still physically in the DOM (kept mounted on purpose, for the CSS opacity transition).
  expect(container.querySelector('[aria-label="Filtrer les résultats sur À l\'Ombre des Jeunes Filles en Fleurs et zoomer sur ce tome"]')).toBeInTheDocument()
})

it('returns to the full view when selectedVolumeId goes back to null', async () => {
  const quotes = [makeQuote(1, 9, 1), makeQuote(2, 150, 2)]

  const { rerender } = render(<TimelineBar savedQuotes={quotes} selectedVolumeId={1} selectedPartId={null} onSelectPart={vi.fn()} onSelectVolume={vi.fn()} onOpenSearchMatch={vi.fn()} onOpenQuote={vi.fn()} />, { wrapper })
  await screen.findByRole('button', { name: /Citation page 9,/ })
  expect(screen.queryByRole('button', { name: /Citation page 150,/ })).not.toBeInTheDocument()

  rerender(<TimelineBar savedQuotes={quotes} selectedVolumeId={null} selectedPartId={null} onSelectPart={vi.fn()} onSelectVolume={vi.fn()} onOpenSearchMatch={vi.fn()} onOpenQuote={vi.fn()} />)

  expect(screen.getByRole('button', { name: /Citation page 9,/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Citation page 150,/ })).toBeInTheDocument()
})

it('clicking a bookmark reports which quote to the parent, which owns the detail modal', async () => {
  const quotes = [makeQuote(1, 9, 1, 'Il y avait déjà bien des années')]
  const onOpenQuote = vi.fn()
  const user = userEvent.setup()

  render(<TimelineBar savedQuotes={quotes} selectedVolumeId={null} selectedPartId={null} onSelectPart={vi.fn()} onSelectVolume={vi.fn()} onOpenSearchMatch={vi.fn()} onOpenQuote={onOpenQuote} />, { wrapper })
  await user.click(await screen.findByRole('button', { name: /Citation page 9,/ }))

  expect(onOpenQuote).toHaveBeenCalledWith(quoteId(1))
})

it('hovering a bookmark shows a preview, leaving hides it', async () => {
  const quotes = [makeQuote(1, 9, 1, 'Il y avait déjà bien des années')]
  const user = userEvent.setup()

  render(<TimelineBar savedQuotes={quotes} selectedVolumeId={null} selectedPartId={null} onSelectPart={vi.fn()} onSelectVolume={vi.fn()} onOpenSearchMatch={vi.fn()} onOpenQuote={vi.fn()} />, { wrapper })
  const bookmark = await screen.findByRole('button', { name: /Citation page 9,/ })

  await user.hover(bookmark)
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  await user.unhover(bookmark)
  await user.hover(bookmark)
  expect(await screen.findByRole('tooltip')).toHaveTextContent('Il y avait déjà bien des années')

  await user.unhover(bookmark)
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
})

it('drops the preview when its bookmark disappears without a blur event', async () => {
  const props = {
    selectedVolumeId: null, selectedPartId: null, onSelectPart: vi.fn(), onSelectVolume: vi.fn(),
    onOpenSearchMatch: vi.fn(), onOpenQuote: vi.fn(),
  }
  const { rerender } = render(<TimelineBar {...props} savedQuotes={[makeQuote(1, 9, 1)]} />, { wrapper })
  fireEvent.focus(await screen.findByRole('button', { name: /Citation page 9,/ }))
  expect(screen.getByRole('tooltip')).toBeInTheDocument()
  rerender(<TimelineBar {...props} />)
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
})

it('shows corpus search markers, volume counts, and a preview', async () => {
  const overview: SearchOverviewResponse = {
    total: 3,
    markers: [
      { paragraphId: 101, volumeId: 1, partId: 11, pageNumber: 9, previewText: 'un premier passage' },
      { paragraphId: 102, volumeId: 1, partId: 12, pageNumber: 50, previewText: 'un passage au milieu' },
      { paragraphId: 201, volumeId: 2, partId: 21, pageNumber: 150, previewText: 'un dernier passage' },
    ],
    volumeCounts: [{ volumeId: 1, count: 2 }, { volumeId: 2, count: 1 }],
    partCounts: [{ partId: 11, count: 1 }, { partId: 12, count: 1 }, { partId: 21, count: 1 }],
  }

  render(
    <TimelineBar
      selectedVolumeId={null}
      selectedPartId={null}
      corpusSearchOverview={overview}
      onSelectPart={vi.fn()}
      onSelectVolume={vi.fn()}
      onOpenSearchMatch={vi.fn()}
      onOpenQuote={vi.fn()}
    />,
    { wrapper },
  )

  expect(await screen.findByRole('group', { name: 'Résultats de recherche dans les sept tomes' })).toBeInTheDocument()
  expect(screen.getByRole('toolbar', { name: 'Signets des résultats de recherche' }))
    .toHaveAccessibleDescription(/flèches gauche et droite.*Entrée/)
  expect(screen.getByRole('button', { name: 'Filtrer sur Du Côté de Chez Swann, 2 passages trouvés, et zoomer sur ce tome' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Passage trouvé page 50, signet 2 sur 3 : un passage au milieu' })).toBeInTheDocument()

  const marker = screen.getByRole('button', { name: 'Passage trouvé page 50, signet 2 sur 3 : un passage au milieu' })
  fireEvent.focus(marker)
  expect(screen.getByRole('tooltip')).toHaveTextContent('un passage au milieu')
  fireEvent.blur(marker)
  expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
})

it('filters corpus search markers to the selected part and announces its match count', async () => {
  const onOpenSearchMatch = vi.fn()
  const overview: SearchOverviewResponse = {
    total: 3,
    markers: [
      { paragraphId: 101, volumeId: 1, partId: 11, pageNumber: 9, previewText: 'Combray' },
      { paragraphId: 102, volumeId: 1, partId: 12, pageNumber: 50, previewText: 'Un amour de Swann' },
      { paragraphId: 103, volumeId: 1, partId: 13, pageNumber: 96, previewText: 'Noms de pays' },
    ],
    volumeCounts: [{ volumeId: 1, count: 3 }],
    partCounts: [{ partId: 11, count: 1 }, { partId: 12, count: 1 }, { partId: 13, count: 1 }],
  }

  render(
    <TimelineBar
      selectedVolumeId={1}
      selectedPartId={12}
      corpusSearchOverview={overview}
      onSelectPart={vi.fn()}
      onSelectVolume={vi.fn()}
      onOpenSearchMatch={onOpenSearchMatch}
      onOpenQuote={vi.fn()}
    />,
    { wrapper },
  )

  expect(await screen.findByRole('group', { name: '1 passages trouvés dans la partie Un amour de Swann du tome Du Côté de Chez Swann' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Passage trouvé page 50, signet 1 sur 1 : Un amour de Swann' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Passage trouvé page 9,/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Passage trouvé page 96,/ })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Passage trouvé page 50, signet 1 sur 1 : Un amour de Swann' }))
  expect(onOpenSearchMatch).toHaveBeenCalledWith(102, 0)
})
