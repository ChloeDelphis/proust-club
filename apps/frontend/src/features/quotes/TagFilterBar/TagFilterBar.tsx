import { useRef, useState, useSyncExternalStore } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import dialog from '../../../components/Dialog/Dialog.module.css'
import { useTranslation } from 'react-i18next'
import { useTags } from '../../../hooks/useTags'
import Spinner from '../../../components/Spinner/Spinner'
import ErrorMessage from '../../../components/ErrorMessage/ErrorMessage'
import TagManager from './TagManager'
import { TagSearch } from './TagSearch'
import { filteredTags } from './filteredTags'
import type { TagFilterBarProps } from './TagFilterBar.types'
import styles from './TagFilterBar.module.css'

const narrow = window.matchMedia?.('(width < 40rem)')

function subscribeToWidth(notify: () => void) {
  narrow?.addEventListener('change', notify)
  return () => narrow?.removeEventListener('change', notify)
}

export default function TagFilterBar({ scope, hasOtherFilters, activeTagIds, onSelectTags, onSelectCorpusScope }: TagFilterBarProps) {
  const { t } = useTranslation()
  const { data: tags = [], isPending, isError } = useTags()
  const [open, setOpen] = useState(false)
  const [managing, setManaging] = useState(false)
  const [search, setSearch] = useState('')
  const saved = scope === 'saved'
  const savedLabel = activeTagIds.length || hasOtherFilters ? 'tagFilterBar.myQuotes' : 'tagFilterBar.allQuotes'
  const trigger = useRef<HTMLButtonElement>(null)
  const isNarrow = useSyncExternalStore(subscribeToWidth, () => narrow?.matches)
  const limit = isNarrow ? 1 : 2
  const extra = activeTagIds.length - limit
  const visible = open ? filteredTags(tags, search) : []

  function toggle(id: string) {
    onSelectTags(activeTagIds.includes(id) ? activeTagIds.filter(value => value !== id) : [...activeTagIds, id])
  }

  function changeOpen(next: boolean) {
    if (next && !saved) onSelectTags([])
    setSearch('')
    setOpen(next)
  }

  return (
    <nav className={styles.root} aria-label={t('tagFilterBar.ariaLabel')}>
      <Dialog.Root open={open} onOpenChange={changeOpen}>
        <div className={styles.group} data-saved={saved}>
          <button type="button" className={styles.scope} aria-pressed={saved}
            title={saved ? t('tagFilterBar.returnToCorpus') : undefined}
            onClick={() => {
              changeOpen(false)
              if (saved) onSelectCorpusScope()
              else onSelectTags([])
            }}>
            {t(saved ? savedLabel : 'tagFilterBar.savedScopeFilter')}
          </button>
          <Dialog.Trigger ref={trigger} className={styles.trigger} aria-label={t('tagFilterBar.ariaLabel')}
            title={t('tagFilterBar.ariaLabel')} />
        </div>
        <Dialog.Portal>
          <Dialog.Backdrop className={dialog.backdrop} />
          <Dialog.Popup className={[dialog.popup, styles.panel].join(' ')} finalFocus={managing ? false : trigger}>
            <Dialog.Title className={dialog.title}>{t('tagFilterBar.ariaLabel')}</Dialog.Title>
            <Dialog.Close className={dialog.closeButton} aria-label={t('tagFilterBar.close')}>×</Dialog.Close>
            {isPending && <Spinner />}
            {isError && <ErrorMessage message={t('common.genericError')} />}
            <TagSearch value={search} onChange={setSearch} />
            {tags.length > 0 && (
              <div className={styles.filterHeading}>
                <span aria-live="polite">
                  {activeTagIds.length
                    ? t('tagFilterBar.hint', { count: activeTagIds.length })
                    : t(hasOtherFilters ? 'tagFilterBar.anyTag' : 'tagFilterBar.unfiltered')}
                </span>
                {activeTagIds.length > 0 && (
                  <button type="button" onClick={() => onSelectTags([])}>{t('tagFilterBar.clear')}</button>
                )}
              </div>
            )}
            {!isPending && !isError && !visible.length && (
              <p role="status">{t(tags.length ? 'tagFilterBar.noMatch' : 'tagFilterBar.noTags')}</p>
            )}
            <div className={styles.options}>
              {visible.map(tag => (
                <label key={tag.id}>
                  <input type="checkbox" checked={activeTagIds.includes(tag.id)} onChange={() => toggle(tag.id)} />
                  {tag.name}
                </label>
              ))}
            </div>
            <div className={styles.actions}>
              {tags.length > 0 && (
                <button type="button" onClick={() => { changeOpen(false); setManaging(true) }}>
                  {t('tagFilterBar.manage')}
                </button>
              )}
              <Dialog.Close className={styles.view}>{t('tagFilterBar.view')}</Dialog.Close>
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
      {activeTagIds.slice(0, limit).map(id => {
        const tag = tags.find(item => item.id === id)
        return tag && (
          <button type="button" key={id} title={tag.name} className={styles.chip} onClick={() => toggle(id)}
            aria-label={t('tagFilterBar.remove', { name: tag.name })}>
            <span>{tag.name}</span><span aria-hidden="true">×</span>
          </button>
        )
      })}
      {extra > 0 && (
        <button type="button" className={styles.more} onClick={() => changeOpen(true)}
          aria-label={t('tagFilterBar.more', { count: extra })}>
          {t('tagFilterBar.moreCount', { count: extra })}
        </button>
      )}
      {managing && (
        <TagManager tags={tags} trigger={trigger} onClose={() => setManaging(false)}
          onDeleted={id => { if (activeTagIds.includes(id)) toggle(id) }} />
      )}
    </nav>
  )
}
