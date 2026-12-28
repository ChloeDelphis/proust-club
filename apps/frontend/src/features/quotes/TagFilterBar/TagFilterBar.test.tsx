import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import TagFilterBar from './TagFilterBar'
import * as tagApi from '../../../api/tag'
import { ApiError } from '../../../api/client'
import ToastProvider from '../../../components/Toast/ToastProvider'

vi.mock('../../../api/tag')

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>{children}</ToastProvider>
    </QueryClientProvider>
  )
}

const COMBRAY_ID = '00000000-0000-4000-8000-000000000101'
const BALBEC_ID = '00000000-0000-4000-8000-000000000102'

const TAGS = [
  { id: COMBRAY_ID, name: 'Combray', colorIndex: 0 },
  { id: BALBEC_ID, name: 'Balbec', colorIndex: 1 },
]

function Filters() {
  const [ids, setIds] = useState<string[] | null>(null)
  return <TagFilterBar scope={ids ? 'saved' : 'corpus'} activeTagIds={ids ?? []}
    onSelectTags={setIds} onSelectCorpusScope={() => setIds(null)} />
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(tagApi.listTags).mockResolvedValue(TAGS)
})

async function openFilters() {
  const user = userEvent.setup()
  render(<Filters />, { wrapper })
  const trigger = screen.getByRole('button', { name: 'Filtrer par tag' })
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  await user.click(trigger)
  return { user, trigger }
}

async function openManager() {
  const { user, trigger } = await openFilters()
  await user.click(await screen.findByRole('checkbox', { name: 'Combray' }))
  await user.click(screen.getByRole('checkbox', { name: 'Balbec' }))
  await user.click(screen.getByRole('button', { name: 'Gérer mes tags' }))
  await screen.findByRole('dialog', { name: 'Mes tags' })
  return { user, trigger }
}

it('allows returning to the corpus with no tags', async () => {
  vi.mocked(tagApi.listTags).mockResolvedValue([])
  const { user, trigger } = await openFilters()
  expect(await screen.findByText('Vous n’avez pas encore de tags.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Voir les citations' }))
  await user.click(screen.getByRole('button', { name: 'Toutes mes citations' }))
  expect(trigger).toHaveAttribute('aria-expanded', 'false')
})

it('keeps saved scope after removing the last filter and restores focus on Escape', async () => {
  const { user, trigger } = await openFilters()
  await user.click(await screen.findByRole('checkbox', { name: 'Combray' }))
  await user.click(screen.getByRole('checkbox', { name: 'Balbec' }))
  expect(screen.getByText('Avec ces 2 tags à la fois')).toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(trigger).toHaveFocus()
  await user.click(screen.getByRole('button', { name: 'Retirer le filtre Balbec' }))
  await user.click(screen.getByRole('button', { name: 'Retirer le filtre Combray' }))
  expect(screen.getByRole('button', { name: 'Toutes mes citations' })).toHaveAttribute('aria-pressed', 'true')
})

it('filters by unaccented text and clears all tags', async () => {
  vi.mocked(tagApi.listTags).mockResolvedValue([...TAGS, ...Array.from({ length: 6 }, (_, id) =>
    ({ id: String(id), name: 'Été ' + id, colorIndex: 1 }))])
  const { user } = await openFilters()
  await user.type(await screen.findByRole('searchbox'), 'ete')
  expect(screen.getAllByRole('checkbox')).toHaveLength(6)
  for (const box of screen.getAllByRole('checkbox').slice(0, 3)) await user.click(box)
  await user.keyboard('{Escape}')
  expect(screen.getAllByRole('button', { name: /Retirer le filtre/ })).toHaveLength(3)
  await user.click(screen.getByRole('button', { name: 'Filtrer par tag' }))
  await user.click(await screen.findByRole('button', { name: 'Tout décocher' }))
  expect(screen.queryAllByRole('checkbox', { checked: true })).toHaveLength(0)
  await user.click(screen.getByRole('button', { name: 'Voir les citations' }))
  expect(screen.getByRole('button', { name: 'Toutes mes citations' })).toHaveAttribute('aria-pressed', 'true')
})

it('renames on Enter and retains the active tag', async () => {
  const { user } = await openManager()
  const renamed = { ...TAGS[0], name: 'Paris' }
  vi.mocked(tagApi.listTags).mockResolvedValue([renamed, TAGS[1]])
  vi.mocked(tagApi.renameTag).mockResolvedValue(renamed)
  await user.click(screen.getByRole('button', { name: 'Renommer Combray' }))
  await user.keyboard('Paris{Enter}')
  expect(tagApi.renameTag).toHaveBeenCalledWith(COMBRAY_ID, { name: 'Paris' })
  await screen.findByRole('button', { name: 'Renommer Paris' })
  await user.click(screen.getAllByRole('button', { name: 'Fermer' })[0])
  expect(await screen.findByRole('button', { name: 'Retirer le filtre Paris' })).toBeInTheDocument()
})

it('keeps a conflicting name editable and cancels with Escape', async () => {
  vi.mocked(tagApi.renameTag).mockRejectedValue(new ApiError(409, 'Conflict'))
  const { user } = await openManager()
  await user.click(screen.getByRole('button', { name: 'Renommer Combray' }))
  await user.keyboard('Balbec{Enter}')
  expect(await screen.findByRole('alert')).toHaveTextContent('Ce nom de tag est déjà utilisé.')
  await user.keyboard('{Escape}')
  expect(screen.getByRole('button', { name: 'Renommer Combray' })).toBeInTheDocument()
})

it('confirms deletion and removes only the deleted filter', async () => {
  const { user } = await openManager()
  await user.click(screen.getByRole('button', { name: 'Supprimer Combray' }))
  await user.click(screen.getByRole('button', { name: 'Annuler' }))
  expect(tagApi.deleteTag).not.toHaveBeenCalled()
  vi.mocked(tagApi.listTags).mockResolvedValue([TAGS[1]])
  await user.click(screen.getByRole('button', { name: 'Supprimer Combray' }))
  await user.click(screen.getByRole('button', { name: 'Confirmer la suppression' }))
  expect(tagApi.deleteTag).toHaveBeenCalledWith(COMBRAY_ID)
  await user.click(screen.getAllByRole('button', { name: 'Fermer' })[0])
  expect(await screen.findByRole('button', { name: 'Retirer le filtre Balbec' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Retirer le filtre Combray' })).not.toBeInTheDocument()
})

it('prevents duplicate deletes and preserves both filters after a failed request', async () => {
  let fail!: (error: Error) => void
  vi.mocked(tagApi.deleteTag).mockReturnValueOnce(new Promise<void>((_, reject) => { fail = reject }))
  const { user } = await openManager()
  await user.click(screen.getByRole('button', { name: 'Supprimer Combray' }))
  const confirm = screen.getByRole('button', { name: 'Confirmer la suppression' })
  await user.dblClick(confirm)
  expect(confirm).toBeDisabled()
  expect(tagApi.deleteTag).toHaveBeenCalledTimes(1)
  await act(async () => { fail(new ApiError(500)) })
  expect(await screen.findByRole('alert')).toHaveTextContent("Le tag n'a pas pu être supprimé.")
  await user.click(screen.getByRole('button', { name: 'Annuler' }))
  await user.click(screen.getAllByRole('button', { name: 'Fermer' })[0])
  expect(await screen.findByRole('button', { name: 'Retirer le filtre Balbec' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Retirer le filtre Combray' })).toBeInTheDocument()
})

it('rejects blank names and cancels an unsubmitted rename without changing the tag', async () => {
  const { user } = await openManager()
  await user.click(screen.getByRole('button', { name: 'Renommer Combray' }))
  await user.keyboard('   {Enter}')
  expect(screen.getByRole('alert')).toHaveTextContent('Saisissez un nom de tag.')
  expect(screen.getByRole('button', { name: 'Valider' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Annuler' }))
  expect(tagApi.renameTag).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: 'Renommer Combray' })).toBeInTheDocument()
})

it('offers search even for two tags without filtering the quotes until a box is checked', async () => {
  const { user } = await openFilters()
  const search = await screen.findByRole('searchbox', { name: 'Rechercher un tag…' })
  await user.type(search, 'Bal')
  expect(screen.getByRole('checkbox', { name: 'Balbec' })).not.toBeChecked()
  expect(screen.queryByRole('checkbox', { name: 'Combray' })).not.toBeInTheDocument()
  await user.click(screen.getByRole('checkbox', { name: 'Balbec' }))
  await user.click(screen.getByRole('button', { name: 'Effacer la recherche de tags' }))
  expect(search).toHaveFocus()
  expect(search).toHaveValue('')
  expect(screen.getByRole('checkbox', { name: 'Balbec' })).toBeChecked()
  expect(screen.getByRole('checkbox', { name: 'Combray' })).not.toBeChecked()
})

it('switches scope independently from opening the filter panel with the keyboard', async () => {
  const user = userEvent.setup()
  render(<Filters />, { wrapper })
  const scope = screen.getByRole('button', { name: 'Mes citations enregistrées' })
  await user.click(scope)
  expect(scope).toHaveTextContent('Toutes mes citations')
  expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  await user.tab()
  await user.keyboard('{Enter}')
  await user.click(await screen.findByRole('checkbox', { name: 'Combray' }))
  expect(scope).toHaveTextContent(/^Mes citations$/)
  await user.keyboard('{Escape}')
  await user.click(scope)
  expect(scope).toHaveTextContent('Mes citations enregistrées')
  expect(screen.queryByRole('button', { name: 'Retirer le filtre Combray' })).not.toBeInTheDocument()
})
