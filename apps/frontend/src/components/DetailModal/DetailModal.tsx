import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MAX_PARAGRAPH_CONTEXT } from '../../api/paragraph'
import { Dialog } from '@base-ui/react/dialog'
import { useParagraphContext } from '../../hooks/useParagraphContext'
import Spinner from '../Spinner/Spinner'
import ErrorMessage from '../ErrorMessage/ErrorMessage'
import type { DetailModalProps } from './DetailModal.types'
import styles from './DetailModal.module.css'

export default function DetailModal({
  paragraphId,
  centerContent,
  sideContent,
  headerContent,
  ariaLabel,
  onOpenChange,
  contextTextClassName,
  closeDisabled,
  isDimmed = false,
  mobileReaderLayout = false,
}: DetailModalProps) {
  const { t } = useTranslation()
  const mainRef = useRef<HTMLDivElement>(null)

  // Resets the context window when a different paragraph opens, without a useEffect — same
  // reasoning as QuoteDetailModal's renderedQuoteId: this component can stay mounted across
  // openings, so a plain useState initializer would only apply on first mount.
  const [renderedParagraphId, setRenderedParagraphId] = useState<number | null>(null)
  const [before, setBefore] = useState(0)
  const [after, setAfter] = useState(0)
  if (paragraphId !== null && paragraphId !== renderedParagraphId) {
    setRenderedParagraphId(paragraphId)
    setBefore(0)
    setAfter(0)
  } else if (paragraphId === null && renderedParagraphId !== null) {
    setRenderedParagraphId(null)
  }

  const { data, isFetching, isError, refetch } = useParagraphContext(paragraphId, before, after)
  // keepPreviousData is useful when expanding context around the same paragraph, but its
  // placeholder can belong to the paragraph that was open before this one.
  const context = data?.paragraphId === paragraphId ? data : undefined
  const popupClassName = `${styles.popup} ${isDimmed ? styles.isDimmed : ''} ${mobileReaderLayout ? styles.mobileReaderPopup : ''}`
  const layoutClassName = `${styles.layout} ${mobileReaderLayout ? styles.mobileReaderLayout : ''}`

  return (
    <Dialog.Root open={paragraphId !== null} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className={styles.backdrop} />
        <Dialog.Popup className={popupClassName} aria-label={ariaLabel} initialFocus={mainRef}>
          <Dialog.Close className={styles.closeButton} aria-label={t('tagPicker.a11y.close')} disabled={closeDisabled}>×</Dialog.Close>

          {paragraphId !== null && (
            <div className={layoutClassName}>
              {headerContent && <div className={styles.readerHeader}>{headerContent}</div>}
              <div
                ref={mainRef}
                className={styles.main}
                data-reader-scroll={mobileReaderLayout ? '' : undefined}
                tabIndex={-1}
                aria-busy={isFetching}
              >
                <button
                  type="button"
                  className={styles.contextArrow}
                  disabled={isFetching || before >= MAX_PARAGRAPH_CONTEXT || !context?.hasMoreBefore}
                  onClick={() => setBefore(count => count + 1)}
                  aria-label={t('detailModal.a11y.showMoreBefore')}
                >
                  ▲
                </button>

                {context?.before.map(entry => (
                  <p key={entry.paragraphId} className={contextTextClassName ?? styles.contextParagraph}>{entry.text}</p>
                ))}

                <div className={styles.center}>{centerContent}</div>

                {isFetching && <Spinner />}
                {isError && (
                  <>
                    <ErrorMessage message={t('detailModal.contextLoadError')} />
                    <button type="button" className={styles.contextArrow} onClick={() => { void refetch() }}>
                      {t('detailModal.retryContext')}
                    </button>
                  </>
                )}

                {context?.after.map(entry => (
                  <p key={entry.paragraphId} className={contextTextClassName ?? styles.contextParagraph}>{entry.text}</p>
                ))}

                <button
                  type="button"
                  className={styles.contextArrow}
                  disabled={isFetching || after >= MAX_PARAGRAPH_CONTEXT || !context?.hasMoreAfter}
                  onClick={() => setAfter(count => count + 1)}
                  aria-label={t('detailModal.a11y.showMoreAfter')}
                >
                  ▼
                </button>
              </div>

              <aside className={styles.side}>{sideContent}</aside>
            </div>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
