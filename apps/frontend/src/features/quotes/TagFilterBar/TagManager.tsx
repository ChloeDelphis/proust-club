import { useState, type RefObject } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { deleteTag, MAX_RENAMED_TAG_LENGTH, renameTag, type TagResponse } from '../../../api/tag'
import { ApiError } from '../../../api/client'
import dialog from '../../../components/Dialog/Dialog.module.css'
import { TagSearch } from './TagSearch'
import { filteredTags } from './filteredTags'
import styles from './TagFilterBar.module.css'

interface Props {
  tags: TagResponse[]
  trigger: RefObject<HTMLButtonElement | null>
  onClose: () => void
  onDeleted: (id: string) => void
}

type Action = { id: string; kind: 'delete' } | { id: string; kind: 'rename'; name: string }

export default function TagManager({ tags, trigger, onClose, onDeleted }: Props) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [search, setSearch] = useState('')
  const [action, setAction] = useState<Action | null>(null)
  const visible = filteredTags(tags, search)
  const mutation = useMutation({
    mutationFn: async (change: Action) => {
      if (change.kind === 'delete') await deleteTag(change.id)
      else await renameTag(change.id, { name: change.name.trim() })
    },
    onSuccess: (_, change) => {
      if (change.kind === 'delete') onDeleted(change.id)
      setAction(null)
      setSearch('')
      void client.invalidateQueries({ queryKey: ['tags'] })
      void client.invalidateQueries({ queryKey: ['quotes'] })
    },
  })

  function cancel() {
    mutation.reset()
    setAction(null)
  }

  return (
    <Dialog.Root open onOpenChange={(open, details) => {
      if (open || mutation.isPending) return
      if (action && details.reason === 'escape-key') cancel()
      else onClose()
    }}>
      <Dialog.Portal>
        <Dialog.Backdrop className={dialog.backdrop} />
        <Dialog.Popup className={dialog.popup} finalFocus={trigger}>
          <Dialog.Title className={dialog.title}>{t('tagFilterBar.title')}</Dialog.Title>
          <Dialog.Close className={dialog.closeButton} disabled={mutation.isPending} aria-label={t('tagFilterBar.close')}>×</Dialog.Close>
          <TagSearch value={search} onChange={value => {
            if (mutation.isPending) return
            cancel()
            setSearch(value)
          }} />
          {!visible.length && <p role="status">{t(tags.length ? 'tagFilterBar.noMatch' : 'tagFilterBar.noTags')}</p>}
          <ul className={styles.entries}>
            {visible.map(tag => (
              <li key={tag.id}>
                {action?.id === tag.id ? (
                  <TagAction tag={tag} action={action} onChange={value => { mutation.reset(); setAction(value) }} onCancel={cancel}
                    onSubmit={() => mutation.mutate(action)} pending={mutation.isPending} error={mutation.error} />
                ) : (
                  <div className={styles.actions}>
                    <span>{tag.name}</span>
                    <button type="button" disabled={mutation.isPending} aria-label={t('tagFilterBar.a11y.renameTag', { name: tag.name })}
                      onClick={() => { mutation.reset(); setAction({ kind: 'rename', id: tag.id, name: tag.name }) }}>
                      {t('tagFilterBar.rename')}
                    </button>
                    <button type="button" disabled={mutation.isPending} className={styles.danger}
                      aria-label={t('tagFilterBar.a11y.deleteTag', { name: tag.name })}
                      onClick={() => { mutation.reset(); setAction({ kind: 'delete', id: tag.id }) }}>
                      {t('tagFilterBar.delete')}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <Dialog.Close className={styles.back} disabled={mutation.isPending}>{t('tagFilterBar.close')}</Dialog.Close>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

interface ActionProps {
  tag: TagResponse
  action: Action
  onChange: (value: Action) => void
  onCancel: () => void
  onSubmit: () => void
  pending: boolean
  error: Error | null
}

function TagAction({ tag, action, onChange, onCancel, onSubmit, pending, error }: ActionProps) {
  const { t } = useTranslation()
  const deleting = action.kind === 'delete'
  const empty = !deleting && !action.name.trim()
  const message = error instanceof ApiError && error.status === 409
    ? 'tagFilterBar.duplicateNameError'
    : deleting ? 'tagFilterBar.deleteErrorToast' : 'tagFilterBar.renameErrorToast'

  return (
    <form onSubmit={event => { event.preventDefault(); if (!empty && !pending) onSubmit() }}>
      {deleting ? <p>{t('tagFilterBar.deleteConfirm', { name: tag.name })}</p> : (
        <input autoFocus onFocus={event => event.target.select()} className={styles.input}
          value={action.name} onChange={event => onChange({ ...action, name: event.target.value })}
          maxLength={MAX_RENAMED_TAG_LENGTH} disabled={pending} aria-label={t('tagFilterBar.a11y.renameTag', { name: tag.name })} />
      )}
      {(empty || error) && <p role="alert" className={styles.danger}>{t(empty ? 'tagFilterBar.emptyName' : message)}</p>}
      <div className={styles.actions}>
        <button type="button" autoFocus={deleting} disabled={pending} onClick={onCancel}>{t('tagFilterBar.cancel')}</button>
        <button type="submit" className={deleting ? styles.danger : undefined} disabled={pending || empty}>
          {t(deleting ? 'tagFilterBar.confirm' : 'tagFilterBar.save')}
        </button>
      </div>
    </form>
  )
}
