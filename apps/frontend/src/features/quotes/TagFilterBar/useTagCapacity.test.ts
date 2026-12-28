import { fittingTags } from './useTagCapacity'

it('uses the whole row when every tag fits, including the last gap', () => {
  expect(fittingTags(316, [80, 120, 100], 8, 30)).toBe(3)
  expect(fittingTags(315, [80, 120, 100], 8, 30)).toBe(2)
})

it('reserves the counter and its gap when tags overflow', () => {
  expect(fittingTags(245, [80, 120, 100], 8, 30)).toBe(1)
  expect(fittingTags(100, [80, 120, 100], 8, 30)).toBe(0)
})
