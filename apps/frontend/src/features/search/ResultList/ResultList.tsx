import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import Pagination from '../../../components/Pagination/Pagination'
import styles from './ResultList.module.css'

interface ResultListProps<T> {
  results: T[]
  getKey: (item: T) => string | number
  onHover?: (id: string | number | null) => void
  renderItem: (item: T) => ReactNode
  total: number
  page: number
  size: number
  isFetching: boolean
  onPageChange: (page: number) => void
}

// Card-agnostic on purpose — same "count + list + pagination" shape for corpus search results
// (ParagraphCard) and the saved-citations list (QuoteCard), the two real consumers.
export default function ResultList<T>({ results, getKey, onHover, renderItem, total, page, size, isFetching, onPageChange }: ResultListProps<T>) {
  const { t } = useTranslation()
  return (
    <>
      {isFetching && (
        <span className={styles.visuallyHidden} role="status">
          {t('resultList.a11y.refreshing')}
        </span>
      )}
      <section
        className={isFetching ? `${styles.root} ${styles.isFetching}` : styles.root}
        aria-busy={isFetching}
      >
        <p className={styles.count}>
          {t('resultList.resultCount', { count: total })}
        </p>
        <ul className={styles.list}>
          {results.map(item => (
            <li key={getKey(item)}
              onMouseEnter={() => onHover?.(getKey(item))}
              onMouseLeave={() => onHover?.(null)}>
              {renderItem(item)}
            </li>
          ))}
        </ul>
        <Pagination page={page} size={size} total={total} onPageChange={onPageChange} />
      </section>
    </>
  )
}
