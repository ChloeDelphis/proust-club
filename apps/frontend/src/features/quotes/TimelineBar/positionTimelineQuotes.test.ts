import { markerTarget } from './timelineSvgLayout'
import { describe, expect, it } from 'vitest'
import { positionTimelineQuotes } from './positionTimelineQuotes'
import type { TimelineQuote } from '../../../api/quote'
import { quoteId } from './timelineTestFixtures'

function quote(n: number, pageNumber: number): TimelineQuote {
  return { id: quoteId(n), paragraphId: n, pageNumber, volumeId: 1, selectedText: `quote ${n}`, comment: null, tags: [], createdAt: '2026-08-07T00:00:00Z' }
}

describe('positionTimelineQuotes', () => {
  it('places a quote at the start of the range at offset 0', () => {
    const groups = positionTimelineQuotes([quote(1, 1)], { minPage: 1, maxPage: 486 })
    expect(groups[0].offsetPercent).toBe(0)
  })

  it('places a quote at the end of the range at offset 100', () => {
    const groups = positionTimelineQuotes([quote(1, 486)], { minPage: 1, maxPage: 486 })
    expect(groups[0].offsetPercent).toBe(100)
  })

  it('clamps a page outside the given range instead of overflowing', () => {
    const groups = positionTimelineQuotes([quote(1, 500)], { minPage: 104, maxPage: 183 })
    expect(groups[0].offsetPercent).toBe(100)
  })

  it('sorts quotes by page regardless of input order', () => {
    const groups = positionTimelineQuotes([quote(2, 300), quote(1, 50)], { minPage: 1, maxPage: 486 })
    expect(groups.map((g) => g.quotes[0].id)).toEqual([quoteId(1), quoteId(2)])
  })

  it('keeps same-page quotes separate and gives them distinct bookmark positions', () => {
    const groups = positionTimelineQuotes([quote(1, 50), quote(2, 50)], { minPage: 1, maxPage: 486 })
    expect(groups).toHaveLength(2)
    expect(groups[0].offsetPercent).not.toBe(groups[1].offsetPercent)
    expect(Math.abs(groups[1].offsetPercent - groups[0].offsetPercent)).toBeCloseTo(1.6)
  })

  it('spreads same-page quotes inward at the range boundary without merging targets', () => {
    const groups = positionTimelineQuotes([quote(1, 1), quote(2, 1), quote(3, 1)], { minPage: 1, maxPage: 486 })

    expect(groups.map(group => group.offsetPercent)).toEqual([0, 1.6, 3.2])
  })

  it('keeps duplicate pages in order beside another dense page', () => {
    const groups = positionTimelineQuotes([quote(1, 1), quote(2, 1), quote(3, 2), quote(4, 2)], { minPage: 1, maxPage: 486 })
    const positions = groups.map(group => group.offsetPercent)
    expect(positions.every((x, i) => !i || x > positions[i - 1])).toBe(true)
  })

  it('splits nearby targets at their midpoint and caps isolated targets at 20 CSS pixels', () => {
    const groups = [0, 40, 41, 90, 100].map(offsetPercent => ({ offsetPercent }))
    const targets = groups.map((_, i) => markerTarget(groups, i, 500, 2))
    expect(targets[0]).toEqual({ x: 0, left: 0, width: 5 })
    expect(targets[1]).toEqual({ x: 200, left: 195, width: 7.5 })
    expect(targets[2]).toEqual({ x: 205, left: 202.5, width: 7.5 })
    expect(targets[3].width).toBe(10)
    expect(targets[4]).toEqual({ x: 500, left: 495, width: 5 })
  })

  it('returns an empty list for no quotes', () => {
    expect(positionTimelineQuotes([], { minPage: 1, maxPage: 486 })).toEqual([])
  })

  it('does not divide by zero for a single-page range', () => {
    const groups = positionTimelineQuotes([quote(1, 5)], { minPage: 5, maxPage: 5 })
    expect(groups[0].offsetPercent).toBe(0)
  })
})
