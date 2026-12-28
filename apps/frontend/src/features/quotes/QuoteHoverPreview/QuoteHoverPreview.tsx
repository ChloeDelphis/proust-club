import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { QuoteHoverPreviewProps } from './QuoteHoverPreview.types'
import styles from './QuoteHoverPreview.module.css'

const MAX_LENGTH = 120
const HOVER_DELAY = 300

function excerpt(text: string, query: string) {
  const normalize = (value: string) => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('’', "'")
  const index = query ? normalize(text).indexOf(normalize(query)) : -1
  const context = Math.max(0, Math.floor((MAX_LENGTH - query.length) / 2))
  let start = Math.max(0, Math.min(text.length - MAX_LENGTH, index - context))
  if (start > 0 && !/\s/.test(text[start - 1])) {
    const boundary = text.indexOf(' ', start)
    if (boundary >= start && boundary < index) start = boundary + 1
  }
  let end = start + MAX_LENGTH
  if (end < text.length && !/\s/.test(text[end])) {
    const boundary = text.lastIndexOf(' ', end)
    if (boundary > start && boundary >= index + query.length) end = boundary
  }
  return (
    <>
      {start > 0 && '… '}
      {index < 0 ? text.slice(start, end) : (
        <>
          {text.slice(start, index)}
          <mark>{text.slice(index, Math.min(end, index + query.length))}</mark>
          {text.slice(index + query.length, end)}
        </>
      )}
      {end < text.length && '…'}
    </>
  )
}

export default function QuoteHoverPreview({ text, query = '', delayed, hasBreadcrumb }: QuoteHoverPreviewProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  const visible = !delayed || ready

  useEffect(() => {
    if (!delayed) return
    const timer = window.setTimeout(() => setReady(true), HOVER_DELAY)
    return () => window.clearTimeout(timer)
  }, [delayed])

  useLayoutEffect(() => {
    const preview = ref.current
    const bar = preview?.parentElement
    if (!preview || !bar) return
    const place = () => {
      // The unzoomed timeline has an empty breadcrumb row above the track.
      const track = preview.previousElementSibling
      const room = track?.getBoundingClientRect().top ?? bar.getBoundingClientRect().top
      preview.classList.toggle(styles.isBelow, hasBreadcrumb || room < preview.offsetHeight)
    }
    place()
    window.addEventListener('scroll', place, { passive: true })
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place)
      window.removeEventListener('resize', place)
    }
  }, [visible, hasBreadcrumb])

  if (!visible) return null
  return (
    <div ref={ref} className={styles.root} role="tooltip">
      <span>{excerpt(text.normalize('NFC'), query.trim().normalize('NFC'))}</span>
    </div>
  )
}
