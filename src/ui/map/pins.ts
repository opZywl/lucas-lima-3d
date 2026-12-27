import { iconImage, type IconName } from '../icons'
import { figure, type Look as Shape } from './figures'
import type { Kind } from './marks'

export interface Look {
  icon: IconName
  size: number
  fill: string
  ink: string
  ring: string
  square?: boolean
  bare?: boolean
  blank?: boolean
}

export const INK = '#110f10'
export const PAPER = '#fafafa'

export const lookOf = (kind: Kind | 'crest', icon: IconName, tone: string): Look => {
  switch (kind) {
    case 'crest':
      return { icon, size: 24, fill: INK, ink: tone, ring: PAPER }
    case 'project':
      return { icon, size: 20, fill: '#9333ea', ink: '#fff', ring: INK }
    case 'contact':
      return { icon, size: 20, fill: PAPER, ink: '#18181b', ring: INK }
    case 'found':
      return { icon: 'pin', size: 17, fill: PAPER, ink: '#18181b', ring: INK, square: true }
    case 'unknown':
      return { icon: 'question', size: 14, fill: INK, ink: PAPER, ring: '#a1a1aa', square: true }
    case 'balloon':
      return { icon, size: 18, fill: tone, ink: INK, ring: INK }
    case 'ramp':
      return { icon, size: 16, fill: INK, ink: PAPER, ring: INK, square: true }
    case 'alive':
      return { icon, size: 20, fill: INK, ink: tone, ring: tone }
  }
}

export class Pins {
  onReady: () => void = () => {}
  #unit = 1
  #made = new Map<string, HTMLCanvasElement>()
  #icons = new Map<string, Promise<HTMLImageElement>>()

  scale(unit: number) {
    if (unit === this.#unit) return
    this.#unit = unit
    this.#made.clear()
  }

  get(look: Look): HTMLCanvasElement {
    const { icon, size, fill, ink, ring, square = false, bare = false, blank = false } = look
    const key = `${icon} ${size} ${fill} ${ink} ${ring} ${square} ${bare} ${blank}`
    let canvas = this.#made.get(key)
    if (canvas) return canvas
    canvas = document.createElement('canvas')
    this.#made.set(key, canvas)
    const side = Math.max(6, Math.round(size * this.#unit))
    const line = Math.max(1, side * 0.085)
    canvas.width = canvas.height = side
    const pen = canvas.getContext('2d')!
    if (!bare) {
      pen.beginPath()
      if (square) pen.roundRect(line / 2, line / 2, side - line, side - line, side * 0.26)
      else pen.arc(side / 2, side / 2, (side - line) / 2, 0, Math.PI * 2)
      pen.fillStyle = fill
      pen.fill()
      pen.lineWidth = line
      pen.strokeStyle = ring
      pen.stroke()
    }
    if (blank) return canvas
    void this.#icon(icon, ink).then((image) => {
      const wide = side * (bare ? 1 : 0.68)
      pen.drawImage(image, (side - wide) / 2, (side - wide) / 2, wide, wide)
      this.onReady()
    }, () => {})
    return canvas
  }

  drawn(shape: Shape, tone: string, size: number): HTMLCanvasElement {
    const key = `${shape} ${tone} ${size}`
    let canvas = this.#made.get(key)
    if (canvas) return canvas
    canvas = document.createElement('canvas')
    this.#made.set(key, canvas)
    const side = (canvas.width = canvas.height = Math.round(size * this.#unit))
    const image = new Image(side, side)
    image.src = `data:image/svg+xml,${encodeURIComponent(figure(shape, tone, side * 2))}`
    void image.decode().then(() => {
      canvas.getContext('2d')!.drawImage(image, 0, 0, side, side)
      this.onReady()
    }, () => {})
    return canvas
  }

  #icon(name: IconName, color: string) {
    const key = `${name} ${color}`
    let job = this.#icons.get(key)
    if (!job) this.#icons.set(key, (job = iconImage(name, { size: 72, color, stroke: 2.6 })))
    return job
  }
}
