import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import TagPickerPopup from './TagPickerPopup'
import * as tagApi from '../../../api/tag'
import { MAX_TAGS_PER_QUOTE } from '../../../api/quote'

vi.mock('../../../api/tag')

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}

const existingTags: tagApi.TagResponse[] = [
  { id: '00000000-0000-4000-8000-000000000101', name: 'Combray', colorIndex: 0 },
  { id: '00000000-0000-4000-8000-000000000102', name: 'Jalousie', colorIndex: 1 },
]

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(tagApi.listTags).mockResolvedValue(existingTags)
})

describe('TagPickerPopup', () => {
  it('lists the existing tags', async () => {
    render(<TagPickerPopup onSave={vi.fn()} onCancel={vi.fn()} isSaving={false} />, { wrapper })

    expect(await screen.findByText('Combray')).toBeInTheDocument()
    expect(screen.getByText('Jalousie')).toBeInTheDocument()
  })

  it('explains how to create the first tag when the user has none', async () => {
    vi.mocked(tagApi.listTags).mockResolvedValue([])
    render(<TagPickerPopup onSave={vi.fn()} onCancel={vi.fn()} isSaving={false} />, { wrapper })

    const hint = 'Aucun tag pour le moment. Saisissez un nom pour en créer un.'
    expect(await screen.findByText(hint)).toBeInTheDocument()

    await userEvent.type(screen.getByRole('textbox', { name: 'Chercher un tag' }), 'pluie{Enter}')
    expect(screen.queryByText(hint)).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Retirer pluie' }))
    expect(screen.getByText(hint)).toBeInTheDocument()
  })

  it('filters the list as the user types', async () => {
    render(<TagPickerPopup onSave={vi.fn()} onCancel={vi.fn()} isSaving={false} />, { wrapper })
    await screen.findByText('Combray')

    await userEvent.type(screen.getByRole('textbox', { name: 'Chercher un tag' }), 'comb')

    expect(screen.getByText('Combray')).toBeInTheDocument()
    expect(screen.queryByText('Jalousie')).not.toBeInTheDocument()
  })

  it('calls onSave with the checked tag names', async () => {
    const onSave = vi.fn()
    render(<TagPickerPopup onSave={onSave} onCancel={vi.fn()} isSaving={false} />, { wrapper })
    await screen.findByText('Combray')

    await userEvent.click(screen.getByRole('checkbox', { name: 'Combray' }))
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))

    expect(onSave).toHaveBeenCalledWith(['Combray'])
  })

  it('calls onSave with an empty array when nothing is checked', async () => {
    const onSave = vi.fn()
    render(<TagPickerPopup onSave={onSave} onCancel={vi.fn()} isSaving={false} />, { wrapper })
    await screen.findByText('Combray')

    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer sans tag' }))

    expect(onSave).toHaveBeenCalledWith([])
  })

  it('offers to create a new tag when the search matches nothing existing', async () => {
    render(<TagPickerPopup onSave={vi.fn()} onCancel={vi.fn()} isSaving={false} />, { wrapper })
    await screen.findByText('Combray')

    await userEvent.type(screen.getByRole('textbox', { name: 'Chercher un tag' }), 'Guermantes')

    expect(screen.getByRole('button', { name: 'Créer « Guermantes »' })).toBeInTheDocument()
  })

  it('does not offer to create a tag that already exists (case-insensitive)', async () => {
    render(<TagPickerPopup onSave={vi.fn()} onCancel={vi.fn()} isSaving={false} />, { wrapper })
    await screen.findByText('Combray')

    await userEvent.type(screen.getByRole('textbox', { name: 'Chercher un tag' }), 'combray')

    expect(screen.queryByRole('button', { name: /Créer/ })).not.toBeInTheDocument()
  })

  it('adds a newly created tag to the selection and includes it on Enregistrer', async () => {
    const onSave = vi.fn()
    render(<TagPickerPopup onSave={onSave} onCancel={vi.fn()} isSaving={false} />, { wrapper })
    await screen.findByText('Combray')

    await userEvent.type(screen.getByRole('textbox', { name: 'Chercher un tag' }), 'Guermantes')
    await userEvent.click(screen.getByRole('button', { name: 'Créer « Guermantes »' }))
    expect(screen.getByText('Guermantes')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))

    expect(onSave).toHaveBeenCalledWith(['Guermantes'])
  })

  it('creates the searched tag with Enter without saving the quote', async () => {
    const onSave = vi.fn()
    render(<TagPickerPopup onSave={onSave} onCancel={vi.fn()} isSaving={false} />, { wrapper })
    await screen.findByText('Combray')

    const search = screen.getByRole('textbox', { name: 'Chercher un tag' })
    await userEvent.type(search, 'Guermantes{Enter}')

    expect(screen.getByText('Guermantes')).toBeInTheDocument()
    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeEnabled()
  })

  it('prevents selecting or creating more than the maximum number of tags', async () => {
    const onSave = vi.fn()
    const tags = Array.from({ length: MAX_TAGS_PER_QUOTE + 1 }, (_, index) => ({
      id: `tag-${index + 1}`,
      name: `Tag ${index + 1}`,
      colorIndex: index % 10,
    }))
    vi.mocked(tagApi.listTags).mockResolvedValue(tags)
    render(<TagPickerPopup onSave={onSave} onCancel={vi.fn()} isSaving={false} />, { wrapper })

    for (const tag of tags.slice(0, MAX_TAGS_PER_QUOTE)) {
      await userEvent.click(await screen.findByRole('checkbox', { name: tag.name }))
    }

    expect(screen.getByRole('status')).toHaveTextContent(`Maximum : ${MAX_TAGS_PER_QUOTE} tags par citation.`)
    expect(screen.getByRole('checkbox', { name: `Tag ${MAX_TAGS_PER_QUOTE + 1}` })).toBeDisabled()

    await userEvent.click(screen.getByRole('button', { name: 'Retirer Tag 1' }))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: `Tag ${MAX_TAGS_PER_QUOTE + 1}` })).toBeEnabled()
    await userEvent.click(screen.getByRole('checkbox', { name: `Tag ${MAX_TAGS_PER_QUOTE + 1}` }))

    await userEvent.type(screen.getByRole('textbox', { name: 'Chercher un tag' }), 'Nouveau')
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Créer « Nouveau »' })).toBeDisabled()
    await userEvent.keyboard('{Enter}')
    expect(screen.queryByText('Nouveau')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }))

    expect(onSave).toHaveBeenCalledWith([
      ...tags.slice(1, MAX_TAGS_PER_QUOTE).map(tag => tag.name),
      tags[MAX_TAGS_PER_QUOTE].name,
    ])
  }, 10_000)

  it('removes a selected chip when its × is clicked', async () => {
    const onSave = vi.fn()
    render(<TagPickerPopup onSave={onSave} onCancel={vi.fn()} isSaving={false} />, { wrapper })
    await screen.findByText('Combray')

    await userEvent.click(screen.getByRole('checkbox', { name: 'Combray' }))
    await userEvent.click(screen.getByRole('button', { name: 'Retirer Combray' }))
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer sans tag' }))

    expect(onSave).toHaveBeenCalledWith([])
  })

  it('calls onCancel, not onSave, when the close button is clicked', async () => {
    const onSave = vi.fn()
    const onCancel = vi.fn()
    render(<TagPickerPopup onSave={onSave} onCancel={onCancel} isSaving={false} />, { wrapper })
    await screen.findByText('Combray')

    await userEvent.click(screen.getByRole('button', { name: 'Fermer' }))

    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onSave).not.toHaveBeenCalled()
  })

  it('offers an explicit cancel action in the tag picker', async () => {
    const onSave = vi.fn()
    const onCancel = vi.fn()
    render(<TagPickerPopup onSave={onSave} onCancel={onCancel} isSaving={false} />, { wrapper })
    await screen.findByText('Combray')

    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))

    expect(onCancel).toHaveBeenCalledOnce()
    expect(onSave).not.toHaveBeenCalled()
  })

  it('calls onCancel, not onSave, when clicking the backdrop outside the popup', async () => {
    const onSave = vi.fn()
    const onCancel = vi.fn()
    render(<TagPickerPopup onSave={onSave} onCancel={onCancel} isSaving={false} />, { wrapper })
    await screen.findByText('Combray')

    await userEvent.click(screen.getByTestId('tag-picker-backdrop'))

    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onSave).not.toHaveBeenCalled()
  })

  it('calls onCancel, not onSave, when Escape is pressed', async () => {
    const onSave = vi.fn()
    const onCancel = vi.fn()
    render(<TagPickerPopup onSave={onSave} onCancel={onCancel} isSaving={false} />, { wrapper })
    await screen.findByText('Combray')

    await userEvent.keyboard('{Escape}')

    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onSave).not.toHaveBeenCalled()
  })

  it('disables Enregistrer while a save is already in flight', async () => {
    render(<TagPickerPopup onSave={vi.fn()} onCancel={vi.fn()} isSaving={true} />, { wrapper })
    await screen.findByText('Combray')

    expect(screen.getByRole('button', { name: 'Enregistrer sans tag' })).toBeDisabled()
  })

  it('ignores Escape while a save is already in flight, instead of cancelling a request that cannot be aborted', async () => {
    const onCancel = vi.fn()
    render(<TagPickerPopup onSave={vi.fn()} onCancel={onCancel} isSaving={true} />, { wrapper })
    await screen.findByText('Combray')

    await userEvent.keyboard('{Escape}')

    expect(onCancel).not.toHaveBeenCalled()
  })

  it('ignores a backdrop click while a save is already in flight', async () => {
    const onCancel = vi.fn()
    render(<TagPickerPopup onSave={vi.fn()} onCancel={onCancel} isSaving={true} />, { wrapper })
    await screen.findByText('Combray')

    await userEvent.click(screen.getByTestId('tag-picker-backdrop'))

    expect(onCancel).not.toHaveBeenCalled()
  })

  it('disables the close button while a save is already in flight', async () => {
    render(<TagPickerPopup onSave={vi.fn()} onCancel={vi.fn()} isSaving={true} />, { wrapper })
    await screen.findByText('Combray')

    expect(screen.getByRole('button', { name: 'Fermer' })).toBeDisabled()
  })

  it('checking a tag and pressing Escape still cancels without saving it', async () => {
    const onSave = vi.fn()
    const onCancel = vi.fn()
    render(<TagPickerPopup onSave={onSave} onCancel={onCancel} isSaving={false} />, { wrapper })
    await screen.findByText('Combray')

    await userEvent.click(screen.getByRole('checkbox', { name: 'Combray' }))
    await userEvent.keyboard('{Escape}')

    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onSave).not.toHaveBeenCalled()
  })
})
