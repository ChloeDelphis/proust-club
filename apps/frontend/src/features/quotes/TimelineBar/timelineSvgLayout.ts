// The horizontal range follows the rendered aspect ratio so the track fills its container
// without distorting text or markers.
export const VIEWBOX_WIDTH = 1000
export const VIEWBOX_HEIGHT = 100
export const TITLE_TRACK_HEIGHT = 64
export const MARKER_TRACK_HEIGHT = VIEWBOX_HEIGHT - TITLE_TRACK_HEIGHT
export const PREVIEW_WIDTH = 110
export const PREVIEW_HEIGHT = 45
export function percentToX(percent: number, viewBoxWidth: number): number {
  return percent * (viewBoxWidth / 100)
}

export function snapSvgXToDevicePixelCenter(x: number, scale: number, trackLeft: number): number {
  // Responsive viewBox coordinates can land between device pixels and rasterize with uneven weight.
  const devicePixelRatio = window.devicePixelRatio || 1
  const deviceX = (trackLeft + x * scale) * devicePixelRatio
  const snappedDeviceX = Math.round(deviceX - 0.5) + 0.5
  return (snappedDeviceX / devicePixelRatio - trackLeft) / scale
}

// Adjacent targets meet halfway, with at most ten CSS pixels on either side.
export function markerTarget(groups: { offsetPercent: number }[], index: number, width: number, scale: number) {
  const x = percentToX(groups[index].offsetPercent, width)
  const previous = index ? percentToX(groups[index - 1].offsetPercent, width) : 0
  const next = index + 1 < groups.length ? percentToX(groups[index + 1].offsetPercent, width) : width
  const radius = 10 / scale
  const left = Math.max(x - radius, index ? (previous + x) / 2 : 0)
  const right = Math.min(x + radius, index + 1 < groups.length ? (x + next) / 2 : width)
  return { x, left, width: right - left }
}
