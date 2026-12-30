import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { deleteQuote } from '../../../api/quote'
import ResultCard from '../../../components/ResultCard/ResultCard'
import cardStyles from '../../../components/ResultCard/ResultCard.module.css'
import { useToast } from '../../../components/Toast/useToast'
import type { QuoteCardProps } from './QuoteCard.types'
import styles from './QuoteCard.module.css'

export default function QuoteCard({ quote, onOpenDetail }: QuoteCardProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const showToast = useToast()

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteQuote(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['quotes'] })
    },
    onError: () => {
      showToast(t('quoteCard.deleteErrorToast'), { variant: 'error' })
    },
  })

  function handleDelete() {
    if (!window.confirm(t('quoteCard.deleteConfirm'))) return
    deleteMutation.mutate(quote.id)
  }

  const openDetail = () => onOpenDetail(quote)
  const footer = (
    <>
      {quote.tags.length > 0 && (
        <ul className={styles.tags}>
          {quote.tags.map(tag => (
            <li key={tag.id} className={styles.tag}>{tag.name}</li>
          ))}
        </ul>
      )}
      <button
        type="button"
        className={styles.deleteButton}
        onClick={handleDelete}
        disabled={deleteMutation.isPending}
      >
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 6h18M9 6V3h6v3M5 6l1 14h12l1-14m-9 4v6m4-6v6" />
        </svg>
        {t('quoteCard.deleteButton')}
      </button>
    </>
  )

  return (
    <ResultCard volume={quote.location.volume} part={quote.location.part} onOpenDetail={openDetail} footer={footer}>
      <button type="button" className={cardStyles.text} onClick={openDetail}>{quote.selectedText}</button>
    </ResultCard>
  )
}
