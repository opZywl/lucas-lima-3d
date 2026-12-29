import type { Closer } from './closer'
import { DEEP_SEA, type Fine } from './pictures'

export interface Window {
  left: number
  top: number
  across: number
  tall: number
  wide: number
  high: number
  ratio: number
}

export interface Print {
  under: ImageBitmap | null
  best: ImageBitmap | null
  share: number
  fine: Fine | null
  closer: Closer
}

export interface Line {
  points: ArrayLike<number>
  first: number
  count: number
  u: number
  v: number
  tone: string
  clock: number
}

const SHARP = 1.12
const FADE = 220
const CASING = '#110f10'
export const DASH = [13, 9]

export function paintSheet(pen: CanvasRenderingContext2D, { left, top, across, tall, wide, high, ratio }: Window, { under, best, share, fine, closer }: Print, now: number): boolean {
  pen.setTransform(ratio, 0, 0, ratio, 0, 0)
  pen.globalAlpha = 1
  pen.fillStyle = DEEP_SEA
  pen.fillRect(0, 0, wide, high)
  pen.imageSmoothingEnabled = true
  pen.imageSmoothingQuality = 'medium'
  const known = !!under && share < 1
  if (known) pen.drawImage(under, left, top, across, tall)
  if (best) {
    pen.globalAlpha = known ? share : 1
    pen.drawImage(best, left, top, across, tall)
    pen.globalAlpha = 1
  }
  if (!fine) return false
  const snap = (value: number) => Math.round(value * ratio) / ratio
  const veil = (born: number) => {
    const age = Math.min(1, (now - born) / FADE)
    if (age < 1) fading = true
    pen.globalAlpha = Math.max(0, age)
  }
  let fading = false
  let fresh = false
  for (const strip of fine.strips) {
    const north = snap(top + strip.top * tall)
    const south = snap(top + (strip.top + strip.high) * tall)
    if (south <= 0 || north >= high) continue
    if (!strip.born) {
      fading = true
      if (fresh) continue
      fresh = true
      strip.born = now
    }
    veil(strip.born)
    pen.drawImage(strip.picture, left, north, across, south - north)
  }
  pen.globalAlpha = 1
  if (across * ratio < fine.width * SHARP) return fading
  const { rows, columns } = closer
  const stepX = across / columns
  const stepY = tall / rows
  closer.begin()
  for (let row = Math.max(0, Math.floor(-top / stepY)); row <= Math.min(rows - 1, Math.floor((high - top) / stepY)); row++) {
    for (let column = Math.max(0, Math.floor(-left / stepX)); column <= Math.min(columns - 1, Math.floor((wide - left) / stepX)); column++) {
      const west = snap(left + column * stepX)
      const north = snap(top + row * stepY)
      const tile = closer.at(row, column, Math.hypot(west + stepX / 2 - wide / 2, north + stepY / 2 - high / 2))
      if (!tile?.picture) continue
      veil(tile.born)
      pen.drawImage(tile.picture, west, north, snap(left + (column + 1) * stepX) - west, snap(top + (row + 1) * stepY) - north)
    }
  }
  pen.globalAlpha = 1
  closer.end()
  return fading
}

export function paintLine(pen: CanvasRenderingContext2D, { left, top, across, tall }: Pick<Window, 'left' | 'top' | 'across' | 'tall'>, { points, first, count, u, v, tone, clock }: Line) {
  pen.beginPath()
  pen.moveTo(left + u * across, top + v * tall)
  for (let i = first; i < count; i++) pen.lineTo(left + points[i * 2] * across, top + points[i * 2 + 1] * tall)
  pen.lineCap = pen.lineJoin = 'round'
  pen.lineWidth = 9
  pen.strokeStyle = CASING
  pen.stroke()
  pen.setLineDash(DASH)
  pen.lineDashOffset = -clock
  pen.lineWidth = 4.6
  pen.strokeStyle = tone
  pen.stroke()
  pen.setLineDash([])
}
