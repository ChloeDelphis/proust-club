import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useTags } from '../../../hooks/useTags'
import { useTagSearch } from '../../../hooks/useTagSearch'
import { MAX_TAGS_PER_QUOTE } from '../../../api/quote'
import { MAX_TAG_NAME_LENGTH } from '../../../api/tag'
import Spinner from '../../../components/Spinner/Spinner'
import ErrorMessage from '../../../components/ErrorMessage/ErrorMessage'
import type { TagPickerContentProps } from './TagPickerContent.types'
import styles from './TagPickerContent.module.css'

// The tag search/select/create UI, with no opinion on how it's framed (own Dialog vs. embedded
// inline in another layout) — TagPickerPopup wraps this in its own Dialog for the QuoteSelection
// flow; a two-column detail modal's side panel embeds it directly instead.
export default function TagPickerContent({ onSave, onCancel, isSaving, initialNewListName, errorMessage }: TagPickerContentProps) {
  const { t } = useTranslation()
  const { data: tags, isPending, isError } = useTags(initialNewListName === undefined)
  const [search, setSearch] = useState('')
  const [selectedNames, setSelectedNames] = useState<Set<string>>(new Set())
  const [newListName, setNewListName] = useState(initialNewListName ?? '')
  const tagLimitReached = selectedNames.size >= MAX_TAGS_PER_QUOTE

  const { matches: filteredTags, canCreate } = useTagSearch(tags ?? [], search)

  function toggleTag(name: string) {
    setSelectedNames(current => {
      const next = new Set(current)
      if (next.has(name)) next.delete(name)
      else if (next.size < MAX_TAGS_PER_QUOTE) next.add(name)
      return next
    })
  }

  function createFromSearch() {
    const name = search.trim()
    setSelectedNames(current => {
      if (current.size >= MAX_TAGS_PER_QUOTE) return current
      return new Set(current).add(name)
    })
    setSearch('')
  }

  return (
    <>
      {initialNewListName !== undefined ? (
        <>
          <label className={styles.searchLabel}>
            {t('tagPicker.newListLabel')}
            <input
              type="text"
              value={newListName}
              onChange={event => setNewListName(event.target.value)}
              className={styles.searchInput}
              maxLength={MAX_TAG_NAME_LENGTH}
            />
          </label>
          {errorMessage && <ErrorMessage message={errorMessage} />}
          <button
            type="button"
            className={styles.saveButton}
            disabled={isSaving || newListName.trim().length === 0}
            onClick={() => onSave([], newListName.trim())}
          >
            {t('tagPicker.saveButton')}
          </button>
          <button type="button" className={styles.cancelButton} disabled={isSaving} onClick={onCancel}>
            {t('tagPicker.cancelButton')}
          </button>
        </>
      ) : (
        <>
      {selectedNames.size > 0 && (
        <ul className={styles.selectedList}>
          {Array.from(selectedNames).map(name => (
            <li key={name} className={styles.selectedChip}>
              {name}
              <button type="button" onClick={() => toggleTag(name)} aria-label={t('tagPicker.a11y.removeTag', { name })}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      {tagLimitReached && (
        <p className={styles.limitMessage} role="status" aria-live="polite">
          {t('tagPicker.maxTagsReached', { max: MAX_TAGS_PER_QUOTE })}
        </p>
      )}

      <input
        type="text"
        value={search}
        onChange={event => setSearch(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && canCreate && !tagLimitReached) {
            event.preventDefault()
            createFromSearch()
          }
        }}
        placeholder={t('tagPicker.searchPlaceholder')}
        className={styles.searchInput}
        aria-label={t('tagPicker.a11y.search')}
        maxLength={MAX_TAG_NAME_LENGTH}
      />

      {!isPending && !isError && tags?.length === 0 && selectedNames.size === 0 && search.trim().length === 0 && (
        <p className={styles.emptyState} role="status">{t('tagPicker.emptyState')}</p>
      )}

      {isPending ? (
        <Spinner />
      ) : (
        <>
          {isError && <ErrorMessage message={t('common.genericError')} />}
          <ul className={styles.tagList}>
            {filteredTags.map(tag => (
              <li key={tag.id}>
                <label className={styles.tagOption}>
                  <span>{tag.name}</span>
                  <input
                    type="checkbox"
                    checked={selectedNames.has(tag.name)}
                    disabled={!selectedNames.has(tag.name) && tagLimitReached}
                    onChange={() => toggleTag(tag.name)}
                  />
                </label>
              </li>
            ))}
          </ul>
        </>
      )}

      {canCreate && (
        <button type="button" className={styles.createButton} disabled={tagLimitReached} onClick={createFromSearch}>
          {t('tagPicker.createButton', { name: search.trim() })}
        </button>
      )}

      <button
        type="button"
        className={styles.saveButton}
        disabled={isSaving}
        onClick={() => onSave(Array.from(selectedNames))}
      >
        {selectedNames.size === 0 ? t('tagPicker.saveWithoutTagButton') : t('tagPicker.saveButton')}
      </button>
      <button type="button" className={styles.cancelButton} disabled={isSaving} onClick={onCancel}>
        {t('tagPicker.cancelButton')}
      </button>
        </>
      )}
    </>
  )
}
