import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import type { ReactNode } from 'react'
import SearchPage from './SearchPage'
import Header from '../../components/Header/Header'
import * as searchApi from '../../api/search'
import * as authApi from '../../api/auth'
import * as quoteApi from '../../api/quote'
import * as tagApi from '../../api/tag'
import * as paragraphApi from '../../api/paragraph'
import * as volumeApi from '../../api/volume'
import { ApiError } from '../../api/client'
import ToastProvider from '../../components/Toast/ToastProvider'
import { quoteId } from '../quotes/TimelineBar/timelineTestFixtures'
import GuestQuoteSaveProvider from './GuestQuoteSaveProvider'
import { GuestQuoteSaveContext } from './guestQuoteSaveContext'
import type { GuestQuoteSaveDraft } from './guestQuoteSaveContext'
import VolumeSelectionProvider from './VolumeSelectionProvider'

vi.mock('../../api/search')
vi.mock('../../api/auth')
vi.mock('../../api/quote')
vi.mock('../../api/tag')
vi.mock('../../api/paragraph')
vi.mock('../../api/volume')

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <GuestQuoteSaveProvider>
          <VolumeSelectionProvider>
            <ToastProvider>{children}</ToastProvider>
          </VolumeSelectionProvider>
        </GuestQuoteSaveProvider>
      </MemoryRouter>
    </QueryClientProvider>
  )
}

const mockHit: searchApi.SearchHit = {
  paragraphId: 1,
  text: 'Longtemps, je me suis couché de bonne heure.',
  startOffset: 0,
  endOffset: 9,
  volume: 'Du côté de chez Swann',
  part: 'Combray',
  pageNumber: 1,
}

const mockResponse: searchApi.SearchResponse = {
  results: [mockHit],
  total: 1,
  page: 0,
  size: 10,
}

const mockVolumes: volumeApi.VolumeResponse[] = [
  { id: 1, title: 'Du côté de chez Swann', position: 1, minPage: 1, maxPage: 103, parts: [
    { id: 11, title: 'Combray', position: 1, startPage: 1 },
    { id: 12, title: 'Un amour de Swann', position: 2, startPage: 44 },
    { id: 13, title: 'Noms de pays : le nom', position: 3, startPage: 96 },
  ] },
  { id: 2, title: 'À l’ombre des jeunes filles en fleurs', position: 2, minPage: 104, maxPage: 183, parts: [
    { id: 21, title: 'Autour de Mme Swann', position: 1, startPage: 104 },
  ] },
]

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(searchApi.getSearchOverview).mockResolvedValue({ total: 0, markers: [], volumeCounts: [], partCounts: [] })
  vi.mocked(authApi.getCurrentUser).mockRejectedValue(new ApiError(401))
  vi.mocked(volumeApi.getVolumes).mockResolvedValue(mockVolumes)
  vi.mocked(paragraphApi.getParagraphContext).mockResolvedValue({
    paragraphId: mockHit.paragraphId,
    before: [],
    after: [],
    hasMoreBefore: false,
    hasMoreAfter: false,
  })
})

describe('SearchPage', () => {
  it('highlights a corpus marker without duplicating its preview on result hover', async () => {
    vi.mocked(searchApi.searchParagraphs).mockResolvedValue(mockResponse)
    vi.mocked(searchApi.getSearchOverview).mockResolvedValue({
      total: 1, volumeCounts: [], partCounts: [],
      markers: [{ paragraphId: 1, volumeId: 1, partId: 11, pageNumber: 1, previewText: 'Aperçu du passage' }],
    })
    const user = userEvent.setup()
    render(<SearchPage />, { wrapper })
    await user.type(screen.getByRole('searchbox'), 'Longtemps{Enter}')
    const marker = await screen.findByRole('button', { name: /Passage trouvé page 1/ })
    const card = await screen.findByText('Du côté de chez Swann · Combray')
    await user.hover(card)
    expect(marker).toHaveAttribute('data-highlighted')
    expect(screen.queryByText('Aperçu du passage')).not.toBeInTheDocument()
    await user.unhover(card)
    expect(marker).not.toHaveAttribute('data-highlighted')
    await user.click(marker)
    const dialog = await screen.findByRole('dialog', { name: 'Résultat de recherche' })
    expect(dialog).toHaveTextContent(mockHit.text)
    expect(searchApi.searchParagraphs).toHaveBeenCalledTimes(1)
  })

  it('shows an error instead of opening a different paragraph if the marker is missing', async () => {
    vi.mocked(searchApi.getSearchOverview).mockResolvedValueOnce({
      total: 1, volumeCounts: [], partCounts: [],
      markers: [{ paragraphId: 99, volumeId: 1, partId: 11, pageNumber: 9, previewText: 'Passage absent' }],
    })
    vi.mocked(searchApi.searchParagraphs).mockResolvedValueOnce(mockResponse)
    const user = userEvent.setup()
    render(<SearchPage />, { wrapper })
    await user.type(screen.getByRole('searchbox'), 'Longtemps{Enter}')
    await user.click(await screen.findByRole('button', { name: /Passage trouvé page 9/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Résultat de recherche' })
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument()
    expect(dialog).not.toHaveTextContent(mockHit.text)
  })

  it('opens a marker from another page by keyboard without replacing the current results', async () => {
    const markers = Array.from({ length: 11 }, (_, i) => ({
      paragraphId: i + 1, volumeId: 1, partId: 11, pageNumber: i + 1, previewText: 'Longtemps',
    }))
    const otherHit = { ...mockHit, paragraphId: 11, text: 'Longtemps encore.' }
    vi.mocked(searchApi.getSearchOverview).mockResolvedValueOnce({ markers, total: 11, volumeCounts: [], partCounts: [] })
    vi.mocked(searchApi.searchParagraphs).mockResolvedValueOnce({ ...mockResponse, total: 11 })
      .mockResolvedValueOnce({ ...mockResponse, total: 11, results: [otherHit], page: 1 })
    const user = userEvent.setup()
    render(<SearchPage />, { wrapper })
    await user.type(screen.getByRole('searchbox'), 'Longtemps{Enter}')
    const first = await screen.findByRole('button', { name: /^Passage trouvé page 1, signet 1 sur 11 :/ })
    act(() => first.focus())
    await user.keyboard('{End}')
    expect(screen.getByRole('button', { name: /Passage trouvé page 11, signet 11 sur 11/ })).toHaveFocus()
    await user.keyboard('{Enter}')
    const dialog = await screen.findByRole('dialog', { name: 'Résultat de recherche' })
    await waitFor(() => expect(dialog).toHaveTextContent(otherHit.text))
    expect(searchApi.searchParagraphs).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1, q: 'Longtemps' }), expect.any(AbortSignal),
    )
    await user.keyboard('{Escape}')
    expect(await screen.findByRole('article')).toHaveTextContent(mockHit.text)
  })

  it('restores the guest draft search, page, and volume after authentication', async () => {
    vi.mocked(searchApi.searchParagraphs).mockResolvedValue(mockResponse)
    const draft: GuestQuoteSaveDraft = {
      paragraphId: mockHit.paragraphId, start: 0, end: 9, selectedText: 'Longtemps', listName: 'Combray',
      query: 'Longtemps', page: 2, volumeId: 1, partId: null, scrollY: 0,
    }
    function resumeWrapper({ children }: { children: ReactNode }) {
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
      return (
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <GuestQuoteSaveContext.Provider value={{ draft, setDraft: vi.fn(), clearDraft: vi.fn() }}>
              <VolumeSelectionProvider>
                <ToastProvider>{children}</ToastProvider>
              </VolumeSelectionProvider>
            </GuestQuoteSaveContext.Provider>
          </MemoryRouter>
        </QueryClientProvider>
      )
    }

    render(<SearchPage />, { wrapper: resumeWrapper })

    expect(screen.getByRole('searchbox')).toHaveValue('Longtemps')
    await screen.findByRole('article')
    expect(searchApi.searchParagraphs).toHaveBeenCalledWith(
      { q: 'Longtemps', volumeId: 1, page: 2, size: 10 },
      expect.any(AbortSignal),
    )
  })

  it.each([/Longtemps/, /Du côté de chez Swann · Combray/])('ouvre le détail depuis %s', async name => {
    vi.mocked(searchApi.searchParagraphs).mockResolvedValue(mockResponse)

    render(<SearchPage />, { wrapper })

    await userEvent.type(screen.getByRole('searchbox'), 'Longtemps')
    await userEvent.click(screen.getByRole('button', { name: 'Chercher' }))

    expect(await screen.findByRole('article')).toBeInTheDocument()
    expect(screen.getByText(/Longtemps/)).toBeInTheDocument()
    const resultLocation = /Du côté de chez Swann · Combray/
    expect(screen.getByText(resultLocation)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name }))
    const detailModal = await screen.findByRole('dialog', { name: 'Résultat de recherche' })
    expect(within(detailModal).getByText('Du côté de chez Swann')).toBeInTheDocument()
    expect(within(detailModal).getByText('Combray')).toBeInTheDocument()
  })

  it('transmet les bons paramètres à searchParagraphs', async () => {
    vi.mocked(searchApi.searchParagraphs).mockResolvedValue(mockResponse)

    render(<SearchPage />, { wrapper })

    await userEvent.type(screen.getByRole('searchbox'), 'petite madeleine')
    await userEvent.click(screen.getByRole('button', { name: 'Chercher' }))

    await screen.findByRole('article')

    expect(searchApi.searchParagraphs).toHaveBeenCalledWith(
      { q: 'petite madeleine', page: 0, size: 10 },
      expect.any(AbortSignal),
    )
  })

  it('filtre la recherche du corpus par la partie sélectionnée dans la frise', async () => {
    vi.mocked(searchApi.searchParagraphs).mockResolvedValue(mockResponse)
    const user = userEvent.setup()

    render(<SearchPage />, { wrapper })
    await user.click(await screen.findByRole('button', { name: 'Filtrer les résultats sur Du côté de chez Swann et zoomer sur ce tome' }))
    await user.click(screen.getByRole('button', { name: 'Filtrer les résultats sur Un amour de Swann et zoomer sur cette partie' }))
    await user.type(screen.getByRole('searchbox', { name: 'Rechercher un passage' }), 'madeleine')
    await user.click(screen.getByRole('button', { name: 'Chercher' }))

    await screen.findByRole('article')
    expect(searchApi.searchParagraphs).toHaveBeenLastCalledWith(
      { q: 'madeleine', volumeId: 1, partId: 12, page: 0, size: 10 },
      expect.any(AbortSignal),
    )
  })

  it('affiche le spinner pendant le chargement', async () => {
    let settle = () => {}
    vi.mocked(searchApi.searchParagraphs).mockImplementation(
      () => new Promise(resolve => { settle = () => resolve(mockResponse) }),
    )

    render(<SearchPage />, { wrapper })

    await userEvent.type(screen.getByRole('searchbox'), 'Longtemps')
    await userEvent.click(screen.getByRole('button', { name: 'Chercher' }))

    expect(await screen.findByRole('status')).toBeInTheDocument()

    settle()
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument())
  })

  it('announces a result refresh while keeping prior results visible', async () => {
    let settleNextPage: ((response: searchApi.SearchResponse) => void) | undefined
    vi.mocked(searchApi.searchParagraphs)
      .mockResolvedValueOnce({ ...mockResponse, total: 11 })
      .mockImplementationOnce(
        () => new Promise(resolve => { settleNextPage = resolve }),
      )
    const user = userEvent.setup()

    render(<SearchPage />, { wrapper })
    await user.type(screen.getByRole('searchbox'), 'Longtemps')
    await user.click(screen.getByRole('button', { name: 'Chercher' }))
    await screen.findByRole('article')

    await user.click(screen.getByRole('button', { name: 'Page suivante' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Mise à jour des résultats…')
    expect(screen.getByText('Longtemps').closest('section')).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('article')).toBeInTheDocument()

    expect(settleNextPage).toBeDefined()
    settleNextPage?.({
      results: [{ ...mockHit, paragraphId: 2, text: 'La page suivante.' }],
      total: 11,
      page: 1,
      size: 10,
    })

    expect(await screen.findByText('La page s')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument())
    expect(screen.getByText('La page s').closest('section')).toHaveAttribute('aria-busy', 'false')
  })

  it("affiche un message d'erreur si l'API échoue", async () => {
    vi.mocked(searchApi.searchParagraphs).mockRejectedValue(new Error('HTTP 500'))

    render(<SearchPage />, { wrapper })

    await userEvent.type(screen.getByRole('searchbox'), 'Longtemps')
    await userEvent.click(screen.getByRole('button', { name: 'Chercher' }))

    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })

  it('affiche un état vide si aucun résultat', async () => {
    vi.mocked(searchApi.searchParagraphs).mockResolvedValue({
      results: [],
      total: 0,
      page: 0,
      size: 10,
    })

    render(<SearchPage />, { wrapper })

    await userEvent.type(screen.getByRole('searchbox'), 'xyzzy')
    await userEvent.click(screen.getByRole('button', { name: 'Chercher' }))

    expect(await screen.findByText(/Aucun résultat/)).toBeInTheDocument()
  })

  it('ne déclenche pas de requête tant que la saisie fait moins de 2 caractères', async () => {
    render(<SearchPage />, { wrapper })

    await userEvent.type(screen.getByRole('searchbox'), 'a')
    await userEvent.click(screen.getByRole('button', { name: 'Chercher' }))

    expect(await screen.findByText("Explorez l'oeuvre au fil des mots")).toBeInTheDocument()
    expect(searchApi.searchParagraphs).not.toHaveBeenCalled()
  })

  it('le bouton effacer vide la recherche', async () => {
    vi.mocked(searchApi.searchParagraphs).mockResolvedValue(mockResponse)
    const user = userEvent.setup()

    render(<SearchPage />, { wrapper })
    await user.type(screen.getByRole('searchbox'), 'Longtemps')
    await user.click(screen.getByRole('button', { name: 'Chercher' }))
    await screen.findByRole('article')

    await user.click(screen.getByRole('button', { name: 'Effacer la recherche' }))

    expect(screen.getByRole('searchbox')).toHaveValue('')
    expect(await screen.findByText("Explorez l'oeuvre au fil des mots")).toBeInTheDocument()
  })

  it("ouvre le détail d'un résultat sans proposer de tags pour un visiteur non connecté", async () => {
    vi.mocked(searchApi.searchParagraphs).mockResolvedValue(mockResponse)
    const user = userEvent.setup()

    render(<SearchPage />, { wrapper })
    await userEvent.type(screen.getByRole('searchbox'), 'Longtemps')
    await userEvent.click(screen.getByRole('button', { name: 'Chercher' }))
    await screen.findByRole('article')

    await user.click(screen.getByRole('button', { name: /Longtemps/ }))

    expect(await screen.findByRole('dialog', { name: 'Résultat de recherche' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Chercher un tag' })).not.toBeInTheDocument()
  })

  it('montre la frise et les tomes aux visiteurs sans charger leurs données personnelles', async () => {
    render(<SearchPage />, { wrapper })

    expect(await screen.findByText("Explorez l'oeuvre au fil des mots")).toBeInTheDocument()
    expect(await screen.findByRole('group', { name: 'Structure des tomes de l’œuvre' })).toBeInTheDocument()
    expect(await screen.findByRole('button', {
      name: 'Filtrer les résultats sur Du côté de chez Swann et zoomer sur ce tome',
    })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Filtrer par tag' })).not.toBeInTheDocument()
    expect(quoteApi.getQuoteTimeline).not.toHaveBeenCalled()
    expect(quoteApi.listQuotes).not.toHaveBeenCalled()
    expect(tagApi.listTags).not.toHaveBeenCalled()
  })

  it('applique le tome sélectionné dans la frise à la recherche anonyme', async () => {
    vi.mocked(searchApi.searchParagraphs).mockResolvedValue(mockResponse)
    const user = userEvent.setup()

    render(<SearchPage />, { wrapper })
    await user.click(await screen.findByRole('button', { name: /Filtrer les résultats sur Du côté de chez Swann/ }))
    await user.type(screen.getByRole('searchbox'), 'Longtemps')
    await user.click(screen.getByRole('button', { name: 'Chercher' }))

    expect(await screen.findByRole('article')).toBeInTheDocument()
    expect(searchApi.searchParagraphs).toHaveBeenCalledWith(
      { q: 'Longtemps', volumeId: 1, page: 0, size: 10 },
      expect.any(AbortSignal),
    )
  })
})

const connectedUser: authApi.UserResponse = {
  uuid: '11111111-1111-1111-1111-111111111111',
  username: 'marcel',
  email: 'marcel@example.com',
  role: 'USER',
  emailVerified: true,
}

const COMBRAY_TAG_ID = '00000000-0000-4000-8000-000000000101'

function makeQuote(n: number): quoteApi.QuoteSelectionListResponse['results'][number] {
  return {
    id: quoteId(n),
    paragraphId: 42,
    startOffset: 0,
    endOffset: 11,
    selectedText: `citation ${n}`,
    comment: null,
    tags: [],
    createdAt: '2026-08-05T00:00:00Z',
    location: { volumeId: 1, pageNumber: 1, volume: 'Du côté de chez Swann', part: 'Combray' },
  }
}

describe('connected', () => {
  beforeEach(() => {
    vi.mocked(authApi.getCurrentUser).mockResolvedValue(connectedUser)
    vi.mocked(tagApi.listTags).mockResolvedValue([{ id: COMBRAY_TAG_ID, name: 'Combray', colorIndex: 0 }])
    vi.mocked(quoteApi.getQuoteTimeline).mockResolvedValue({ volumes: [], quotes: [] })
  })

  it('returns to an empty corpus search when the reader activates the brand link', async () => {
    vi.mocked(quoteApi.listQuotes).mockResolvedValue({ results: [makeQuote(1)], total: 1, page: 0, size: 10 })
    const user = userEvent.setup()
    render(<><Header /><SearchPage /></>, { wrapper })
    await user.click(await screen.findByRole('button', { name: /Filtrer les résultats sur Du côté de chez Swann/ }))
    await user.click(screen.getByRole('button', { name: /Filtrer les résultats sur Un amour de Swann/ }))
    await user.click(screen.getByRole('button', { name: 'Filtrer par tag' }))
    await user.click(await screen.findByRole('checkbox', { name: 'Combray' }))
    await user.keyboard('{Escape}')
    await user.type(screen.getByRole('searchbox'), 'citation{Enter} brouillon')
    expect(await screen.findByRole('article')).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Proust Club' }))
    expect(screen.getByRole('searchbox')).toHaveValue('')
    expect(screen.getByRole('group', { name: 'Structure des tomes de l’œuvre' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mes citations enregistrées' })).toBeInTheDocument()
    expect(screen.getByText("Explorez l'oeuvre au fil des mots")).toBeInTheDocument()
    expect(screen.queryByRole('article')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Mes citations enregistrées' }))
    expect(quoteApi.listQuotes).toHaveBeenLastCalledWith(
      { tagId: undefined, q: undefined, volumeId: undefined, partId: undefined, page: 0, size: 10 },
      expect.any(AbortSignal),
    )
  })

  it('shows only the public structure on sign-in and for a one-character corpus query', async () => {
    const user = userEvent.setup()
    render(<SearchPage />, { wrapper })

    expect(await screen.findByRole('navigation', { name: 'Filtrer par tag' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mes citations enregistrées' })).toBeInTheDocument()
    expect(screen.getByText("Explorez l'oeuvre au fil des mots")).toBeInTheDocument()
    expect(await screen.findByRole('group', { name: 'Structure des tomes de l’œuvre' })).toBeInTheDocument()
    await user.type(screen.getByRole('searchbox'), 'a{Enter}')
    expect(screen.queryByRole('button', { name: /^Citation page/ })).not.toBeInTheDocument()
    expect(quoteApi.getQuoteTimeline).not.toHaveBeenCalled()
    expect(quoteApi.listQuotes).not.toHaveBeenCalled()
  })

  it('refreshes both bookmarks and cards when returning to saved citations within a minute', async () => {
    const quotes = [makeQuote(1), makeQuote(2)]
    const markers = quotes.map((quote, i) => ({ ...quote, volumeId: 1, pageNumber: i + 1 }))
    vi.mocked(quoteApi.listQuotes)
      .mockResolvedValueOnce({ results: quotes.slice(0, 1), total: 1, page: 0, size: 10 })
      .mockResolvedValueOnce({ results: quotes, total: 2, page: 0, size: 10 })
    vi.mocked(quoteApi.getQuoteTimeline)
      .mockResolvedValueOnce({ volumes: [], quotes: markers.slice(0, 1) })
      .mockResolvedValueOnce({ volumes: [], quotes: markers })
    const user = userEvent.setup()
    render(<SearchPage />, { wrapper })
    await user.click(await screen.findByRole('button', { name: 'Mes citations enregistrées' }))
    await screen.findByRole('button', { name: /Citation page 1,/ })
    await user.click(screen.getByRole('button', { name: 'Toutes mes citations' }))
    await user.click(screen.getByRole('button', { name: 'Mes citations enregistrées' }))
    expect(await screen.findByRole('button', { name: /Citation page 2,/ })).toBeInTheDocument()
    expect(screen.getAllByRole('article')).toHaveLength(2)
  })

  it('hides cached private results as soon as the session expires during a refresh', async () => {
    vi.mocked(quoteApi.listQuotes).mockResolvedValue({ results: [makeQuote(1)], total: 1, page: 0, size: 10 })
    const user = userEvent.setup()
    render(<SearchPage />, { wrapper })
    await user.click(await screen.findByRole('button', { name: 'Mes citations enregistrées' }))
    await user.type(screen.getByRole('searchbox'), 'citation{Enter}')
    await screen.findByRole('article')
    vi.mocked(authApi.getCurrentUser).mockRejectedValue(new ApiError(401))
    vi.mocked(quoteApi.listQuotes).mockReturnValueOnce(new Promise(() => {}))
    try {
      act(() => focusManager.setFocused(false))
      act(() => focusManager.setFocused(true))
      expect(await screen.findByText("Explorez l'oeuvre au fil des mots")).toBeInTheDocument()
      expect(screen.queryByRole('article')).not.toBeInTheDocument()
      expect(screen.getByRole('searchbox')).toHaveValue('')
      expect(searchApi.searchParagraphs).not.toHaveBeenCalled()
    } finally {
      focusManager.setFocused(undefined)
    }
  })

  it('shows saved bookmarks across pages only while saved citations are selected', async () => {
    const results = Array.from({ length: 11 }, (_, i) => makeQuote(i + 1))
    vi.mocked(quoteApi.listQuotes)
      .mockResolvedValueOnce({ results: results.slice(0, 10), total: 11, page: 0, size: 10 })
      .mockReturnValueOnce(new Promise(() => {}))
    vi.mocked(quoteApi.getQuoteTimeline).mockResolvedValue({
      volumes: [], quotes: results.map((quote, i) => ({ ...quote, volumeId: 1, pageNumber: i + 1 })),
    })
    const user = userEvent.setup()
    render(<SearchPage />, { wrapper })
    await user.click(await screen.findByRole('button', { name: 'Mes citations enregistrées' }))
    expect(await screen.findByRole('button', { name: 'Citation page 11, signet 11 sur 11' })).toBeInTheDocument()
    expect(screen.getAllByRole('article')).toHaveLength(10)
    await user.click(screen.getByRole('button', { name: 'Page suivante' }))
    expect(screen.getAllByRole('button', { name: /^Citation page/ })).toHaveLength(11)
    await user.click(screen.getByRole('button', { name: 'Toutes mes citations' }))
    expect(screen.queryByRole('button', { name: /^Citation page/ })).not.toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Structure des tomes de l’œuvre' })).toBeInTheDocument()
    expect(quoteApi.getQuoteTimeline).toHaveBeenCalledOnce()
  })

  it('does not fall back to personal bookmarks when a corpus search is cleared', async () => {
    vi.mocked(searchApi.searchParagraphs).mockResolvedValue(mockResponse)
    vi.mocked(searchApi.getSearchOverview).mockResolvedValue({
      total: 1, volumeCounts: [], partCounts: [],
      markers: [{ paragraphId: 1, volumeId: 1, partId: 11, pageNumber: 1, previewText: 'Longtemps' }],
    })
    const user = userEvent.setup()
    render(<SearchPage />, { wrapper })
    await screen.findByRole('button', { name: 'Mes citations enregistrées' })
    await user.type(screen.getByRole('searchbox'), 'Longtemps{Enter}')
    expect(await screen.findByRole('button', { name: /Passage trouvé page 1/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Effacer la recherche' }))
    expect(screen.queryByRole('button', { name: /Passage trouvé/ })).not.toBeInTheDocument()
    expect(quoteApi.getQuoteTimeline).not.toHaveBeenCalled()
  })

  it('keeps the frieze without stale bookmarks when a new filter returns no results', async () => {
    const quote = makeQuote(1)
    vi.mocked(quoteApi.listQuotes)
      .mockResolvedValueOnce({ results: [quote], total: 1, page: 0, size: 10 })
      .mockResolvedValueOnce({ results: [], total: 0, page: 0, size: 10 })
    vi.mocked(quoteApi.getQuoteTimeline)
      .mockResolvedValueOnce({ volumes: [], quotes: [{ ...quote, volumeId: 1, pageNumber: 1 }] })
      .mockReturnValueOnce(new Promise(() => {}))
    const user = userEvent.setup()
    render(<SearchPage />, { wrapper })
    await user.click(await screen.findByRole('button', { name: 'Mes citations enregistrées' }))
    const marker = await screen.findByRole('button', { name: /Citation page 1,/ })
    const track = marker.closest('svg')
    await user.type(screen.getByRole('searchbox'), 'guermantes{Enter}')
    await screen.findByText('Aucune citation ne correspond à cette recherche.')
    expect(track).toBeInTheDocument()
    expect(marker).not.toBeInTheDocument()
  })

  it('highlights only the hovered saved quote when two share a page', async () => {
    const results = [makeQuote(1), makeQuote(2)]
    vi.mocked(quoteApi.listQuotes).mockResolvedValue({ results, total: 2, page: 0, size: 10 })
    vi.mocked(quoteApi.getQuoteTimeline).mockResolvedValue({
      volumes: [], quotes: results.map(quote => ({ ...quote, volumeId: 1, pageNumber: 1 })),
    })
    const user = userEvent.setup()
    render(<SearchPage />, { wrapper })
    await user.click(await screen.findByRole('button', { name: 'Mes citations enregistrées' }))
    const card = await screen.findByText('citation 2')
    await user.hover(card)
    expect(screen.getByRole('button', { name: 'Citation page 1, signet 1 sur 2' })).not.toHaveAttribute('data-highlighted')
    const marker = screen.getByRole('button', { name: 'Citation page 1, signet 2 sur 2' })
    expect(marker).toHaveAttribute('data-highlighted')
    expect(screen.getAllByText('citation 2')).toHaveLength(1)
    await user.unhover(card)
    expect(marker).not.toHaveAttribute('data-highlighted')
  })

  it('switches to the saved-citations scope and lists them', async () => {
    vi.mocked(quoteApi.listQuotes).mockResolvedValue({ results: [makeQuote(1), makeQuote(2)], total: 2, page: 0, size: 10 })
    const user = userEvent.setup()

    render(<SearchPage />, { wrapper })
    await user.click(await screen.findByRole('button', { name: 'Mes citations enregistrées' }))

    expect(await screen.findByText('citation 1')).toBeInTheDocument()
    expect(screen.getByText('citation 2')).toBeInTheDocument()
    expect(screen.getAllByText('Du côté de chez Swann · Combray')).toHaveLength(2)
    expect(quoteApi.listQuotes).toHaveBeenCalledWith({ tagId: undefined, q: undefined, page: 0, size: 10 }, expect.anything())
  })

  it('filters saved citations by the selected part', async () => {
    vi.mocked(quoteApi.listQuotes).mockResolvedValue({ results: [makeQuote(1)], total: 1, page: 0, size: 10 })
    const user = userEvent.setup()
    const draft: GuestQuoteSaveDraft = {
      paragraphId: mockHit.paragraphId, start: 0, end: 9, selectedText: 'Longtemps', listName: 'Combray',
      query: '', page: 0, volumeId: 1, partId: 12, scrollY: 0,
    }
    function partFilterWrapper({ children }: { children: ReactNode }) {
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
      return (
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <GuestQuoteSaveContext.Provider value={{ draft, setDraft: vi.fn(), clearDraft: vi.fn() }}>
              <VolumeSelectionProvider>
                <ToastProvider>{children}</ToastProvider>
              </VolumeSelectionProvider>
            </GuestQuoteSaveContext.Provider>
          </MemoryRouter>
        </QueryClientProvider>
      )
    }

    render(<SearchPage />, { wrapper: partFilterWrapper })
    await user.click(await screen.findByRole('button', { name: 'Mes citations enregistrées' }))

    await waitFor(() => expect(quoteApi.listQuotes).toHaveBeenLastCalledWith(
      { tagId: undefined, q: undefined, volumeId: 1, partId: 12, page: 0, size: 10 },
      expect.anything(),
    ))
  })

  it('refetches the last valid page when saved citations shrink during pagination', async () => {
    vi.mocked(quoteApi.listQuotes)
      .mockResolvedValueOnce({ results: [makeQuote(1)], total: 11, page: 0, size: 10 })
      .mockResolvedValueOnce({ results: [], total: 1, page: 1, size: 10 })
      .mockResolvedValueOnce({ results: [makeQuote(5)], total: 1, page: 0, size: 10 })
    const user = userEvent.setup()

    render(<SearchPage />, { wrapper })
    await user.click(await screen.findByRole('button', { name: 'Mes citations enregistrées' }))
    expect(await screen.findByText('citation 1')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Page suivante' }))

    expect(await screen.findByText('citation 5')).toBeInTheDocument()
    await waitFor(() => expect(quoteApi.listQuotes).toHaveBeenCalledTimes(3))
    expect(quoteApi.listQuotes).toHaveBeenNthCalledWith(
      2,
      { tagId: undefined, q: undefined, page: 1, size: 10 },
      expect.anything(),
    )
    expect(quoteApi.listQuotes).toHaveBeenNthCalledWith(
      3,
      { tagId: undefined, q: undefined, page: 0, size: 10 },
      expect.anything(),
    )
  })

  it('opens a saved quote from its list even when the timeline request fails', async () => {
    vi.mocked(quoteApi.listQuotes).mockResolvedValue({ results: [makeQuote(3)], total: 1, page: 0, size: 10 })
    vi.mocked(quoteApi.getQuoteTimeline).mockRejectedValue(new Error('HTTP 500'))
    const user = userEvent.setup()

    render(<SearchPage />, { wrapper })
    await user.click(await screen.findByRole('button', { name: 'Mes citations enregistrées' }))
    await user.click(await screen.findByRole('button', { name: 'citation 3' }))

    const dialog = await screen.findByRole('dialog', { name: 'Citation' })
    expect(dialog).toBeInTheDocument()
    expect(within(dialog).getByText('citation 3')).toBeInTheDocument()
  })

  it('keeps the selected quote and comment draft when removing the active filter tag', async () => {
    const tag = { id: COMBRAY_TAG_ID, name: 'Combray', colorIndex: 0 }
    const savedQuote = { ...makeQuote(4), tags: [tag] }
    const timelineQuote: quoteApi.TimelineQuote = { ...savedQuote, pageNumber: 9, volumeId: 1 }
    let tagRemoved = false
    vi.mocked(quoteApi.listQuotes).mockImplementation((params = {}) => Promise.resolve({
      results: params.tagId?.includes(COMBRAY_TAG_ID) && tagRemoved ? [] : [savedQuote],
      total: tagRemoved && params.tagId?.includes(COMBRAY_TAG_ID) ? 0 : 1,
      page: 0,
      size: 10,
    }))
    vi.mocked(quoteApi.getQuoteTimeline).mockImplementation(({ tagId } = {}) => Promise.resolve(
      tagId?.includes(COMBRAY_TAG_ID) && tagRemoved
        ? { volumes: [], quotes: [] }
        : { volumes: [{ id: 1, title: 'Combray', position: 1, minPage: 1, maxPage: 20 }], quotes: [timelineQuote] },
    ))
    vi.mocked(quoteApi.removeTagFromQuote).mockImplementation(() => {
      tagRemoved = true
      return Promise.resolve(undefined)
    })
    const user = userEvent.setup()

    render(<SearchPage />, { wrapper })
    const tagFilters = await screen.findByRole('navigation', { name: 'Filtrer par tag' })
    await user.click(within(tagFilters).getByRole('button', { name: 'Filtrer par tag' }))
    await user.click(await screen.findByRole('checkbox', { name: 'Combray' }))
    await user.keyboard('{Escape}')
    await user.click(await screen.findByRole('button', { name: 'citation 4' }))
    const comment = screen.getByRole('textbox', { name: 'Commentaire personnel' })
    await user.type(comment, 'Brouillon à préserver')
    await user.click(screen.getByRole('button', { name: 'Retirer Combray' }))

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Retirer Combray' })).not.toBeInTheDocument())
    await waitFor(() => {
      const activeTagFetches = vi.mocked(quoteApi.listQuotes).mock.calls.filter(([params]) => params?.tagId?.includes(COMBRAY_TAG_ID))
      expect(activeTagFetches.length).toBeGreaterThanOrEqual(2)
    })
    expect(screen.getByRole('dialog', { name: 'Citation' })).toBeInTheDocument()
    expect(comment).toHaveValue('Brouillon à préserver')
  })

  it('shows an empty state with no saved citations at all', async () => {
    vi.mocked(quoteApi.listQuotes).mockResolvedValue({ results: [], total: 0, page: 0, size: 10 })
    const user = userEvent.setup()

    render(<SearchPage />, { wrapper })
    await user.click(await screen.findByRole('button', { name: 'Mes citations enregistrées' }))

    expect(await screen.findByText('Aucune citation sauvegardée pour le moment.')).toBeInTheDocument()
  })

  it('filters saved citations by text once a search is submitted in the saved scope', async () => {
    vi.mocked(quoteApi.listQuotes).mockResolvedValue({ results: [makeQuote(1)], total: 1, page: 0, size: 10 })
    const user = userEvent.setup()

    render(<SearchPage />, { wrapper })
    await user.click(await screen.findByRole('button', { name: 'Mes citations enregistrées' }))
    await user.type(screen.getByRole('searchbox', { name: 'Rechercher un passage' }), 'madeleine')
    await user.click(screen.getByRole('button', { name: 'Chercher' }))

    await waitFor(() =>
      expect(quoteApi.listQuotes).toHaveBeenLastCalledWith({ tagId: undefined, q: 'madeleine', page: 0, size: 10 }, expect.anything()),
    )
  })

  it('shows a text-match empty state (not the tag one) when no tag is active and a saved-scope search matches nothing', async () => {
    vi.mocked(quoteApi.listQuotes).mockResolvedValue({ results: [], total: 0, page: 0, size: 10 })
    const user = userEvent.setup()

    render(<SearchPage />, { wrapper })
    await user.click(await screen.findByRole('button', { name: 'Mes citations enregistrées' }))
    await user.type(screen.getByRole('searchbox', { name: 'Rechercher un passage' }), 'guermantes')
    await user.click(screen.getByRole('button', { name: 'Chercher' }))

    expect(await screen.findByText('Aucune citation ne correspond à cette recherche.')).toBeInTheDocument()
    expect(screen.queryByText('Aucune citation ne correspond à cette sélection de tags.')).not.toBeInTheDocument()
  })

  it('applies the same tags and text to saved citations and bookmarks', async () => {
    const tags = [
      { id: COMBRAY_TAG_ID, name: 'Combray', colorIndex: 0 },
      { id: '00000000-0000-4000-8000-000000000222', name: 'Balbec', colorIndex: 1 },
    ]
    vi.mocked(tagApi.listTags).mockResolvedValue(tags)
    vi.mocked(quoteApi.listQuotes).mockResolvedValue({ results: [], total: 0, page: 0, size: 10 })
    const user = userEvent.setup()
    render(<SearchPage />, { wrapper })
    await user.click(await screen.findByRole('button', { name: 'Filtrer par tag' }))
    for (const tag of tags) await user.click(await screen.findByRole('checkbox', { name: tag.name }))
    await user.keyboard('{Escape}')
    await user.type(screen.getByRole('searchbox'), 'pluie{Enter}')
    const filters = { tagId: tags.map(tag => tag.id), q: 'pluie' }
    await waitFor(() => {
      expect(quoteApi.listQuotes).toHaveBeenLastCalledWith(expect.objectContaining({ ...filters, page: 0 }), expect.anything())
      expect(quoteApi.getQuoteTimeline).toHaveBeenLastCalledWith(filters, expect.anything())
    })
  })

  it('returns to corpus search using the scope button', async () => {
    vi.mocked(quoteApi.listQuotes).mockResolvedValue({ results: [], total: 0, page: 0, size: 10 })
    const user = userEvent.setup()

    render(<SearchPage />, { wrapper })
    await user.click(await screen.findByRole('button', { name: 'Filtrer par tag' }))
    await user.click(await screen.findByRole('checkbox', { name: 'Combray' }))
    await user.click(screen.getByRole('button', { name: 'Voir les citations' }))
    await screen.findByText('Aucune citation ne correspond à cette sélection de tags.')

    await user.click(screen.getByRole('button', { name: 'Mes citations' }))

    expect(await screen.findByText("Explorez l'oeuvre au fil des mots")).toBeInTheDocument()
  })

  it('saves a search result with chosen tags from its detail modal, then closes it', async () => {
    vi.mocked(searchApi.searchParagraphs).mockResolvedValue(mockResponse)
    vi.mocked(quoteApi.createQuote).mockResolvedValue({} as quoteApi.QuoteSelectionResponse)
    const user = userEvent.setup()

    render(<SearchPage />, { wrapper })
    await screen.findByRole('button', { name: 'Mes citations enregistrées' })
    await user.type(screen.getByRole('searchbox'), 'Longtemps')
    await user.click(screen.getByRole('button', { name: 'Chercher' }))
    await user.click(await screen.findByRole('button', { name: /Longtemps/ }))

    const detailModal = screen.getByRole('dialog', { name: 'Résultat de recherche' })
    const paragraph = within(detailModal).getByText((_, element) =>
      element?.tagName === 'P' && element.textContent === mockHit.text,
    )
    const highlightedText = paragraph.querySelector('mark')?.firstChild
    expect(highlightedText).not.toBeNull()
    const range = document.createRange()
    range.setStart(highlightedText!, 0)
    range.setEnd(highlightedText!, highlightedText?.textContent?.length ?? 0)
    act(() => {
      const selection = window.getSelection()
      selection?.removeAllRanges()
      selection?.addRange(range)
      document.dispatchEvent(new Event('selectionchange'))
    })

    await user.click(await screen.findByRole('button', { name: 'Enregistrer ce passage' }))
    await user.click(await screen.findByRole('checkbox', { name: 'Combray' }))
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    expect(quoteApi.createQuote).toHaveBeenCalledWith({
      paragraphId: mockHit.paragraphId,
      startOffset: 0,
      endOffset: 10,
      selectedText: 'Longtemps,',
      tagNames: ['Combray'],
    })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Résultat de recherche' })).not.toBeInTheDocument())
  })
})
