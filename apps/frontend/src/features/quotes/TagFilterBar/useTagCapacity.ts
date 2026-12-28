import { useLayoutEffect, useRef, useState } from 'react'

export function fittingTags(width: number, widths: number[], gap: number, more: number) {
  let used = 0
  let fitting = 0
  for (const size of widths) {
    used += size + (used ? gap : 0)
    if (used > width) return fitting
    if (used + gap + more <= width) fitting++
  }
  // The counter needs no space when every tag fits.
  return widths.length
}

export function useTagCapacity(count: number) {
  const row = useRef<HTMLDivElement>(null)
  const [limit, setLimit] = useState(Infinity)
  const extra = Math.max(0, count - limit)

  useLayoutEffect(() => {
    const element = row.current
    if (!element) return
    function measure() {
      if (!element) return
      const width = element.getBoundingClientRect().width
      if (!width) return
      const sizes = Array.from(element.children, child => child.getBoundingClientRect().width)
      const more = sizes[count] ?? 0
      const gap = parseFloat(getComputedStyle(element).columnGap) || 0
      setLimit(fittingTags(width, sizes.slice(0, count), gap, more))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    for (const child of element.children) observer.observe(child)
    return () => observer.disconnect()
  }, [count, extra])

  return { row, limit: Math.min(count, limit) }
}
