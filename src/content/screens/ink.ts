import { icon, iconNames, type IconName } from '../../ui/icons'
import { balance } from '../texts/words'
import { mash } from '../random'
import { isPaint, type Style } from './panels'

export type Pen = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
export type Picture = ImageBitmap | HTMLCanvasElement | OffscreenCanvas
export type Rect = [number, number, number, number]

export interface Theme {
  back: string | null
  ink: string
  soft: string
  muted: string
  line: string
  faint: string
  mark: string
  markInk: string
  step: string
  alive: string
  fill: string
}

export const THEMES: Record<Style, Theme> = {
  led: { back: '#0d0b0c', ink: '#ffffff', soft: '#d9d9de', muted: '#a1a1aa', line: '#5b5b64', faint: '#303036', mark: '#9333ea', markInk: '#ffffff', step: '#a855f7', alive: '#00ff00', fill: '#1d1b1d' },
  black: { back: '#110f10', ink: '#fafafa', soft: '#d4d4d8', muted: '#a1a1aa', line: '#4a4a52', faint: '#2a2a2e', mark: '#9333ea', markInk: '#ffffff', step: '#a855f7', alive: '#38c94a', fill: '#1c1a1b' },
  paper: { back: '#e9e0cd', ink: '#1b1716', soft: '#2b2521', muted: '#4c433c', line: 'rgba(27,23,22,0.62)', faint: 'rgba(27,23,22,0.26)', mark: '#7628b8', markInk: '#f3ecdd', step: '#7628b8', alive: '#2f8a3a', fill: 'rgba(27,23,22,0.09)' },
  wood: { back: null, ink: '#f4e9d2', soft: 'rgba(244,233,210,0.95)', muted: 'rgba(244,233,210,0.84)', line: 'rgba(244,233,210,0.8)', faint: 'rgba(244,233,210,0.45)', mark: '#8a45cf', markInk: '#f4e9d2', step: '#a56be0', alive: '#7ddc6a', fill: 'rgba(244,233,210,0.14)' },
  stain: { back: null, ink: '#241912', soft: 'rgba(36,25,18,0.95)', muted: 'rgba(36,25,18,0.84)', line: 'rgba(36,25,18,0.78)', faint: 'rgba(36,25,18,0.42)', mark: '#7628b8', markInk: '#f6efe0', step: '#7628b8', alive: '#2f8a3a', fill: 'rgba(36,25,18,0.1)' }
}

const SANS = '"World Grotesk", "Space Grotesk", system-ui, sans-serif'
const MONO = 'ui-monospace, SFMono-Regular, Menlo, "Cascadia Mono", Consolas, "Liberation Mono", monospace'
const CAPS = 0.7

export interface Face {
  size: number
  weight?: number
  mono?: boolean
  color?: string
  align?: 'left' | 'center' | 'right'
  track?: number
}

export interface Fit {
  most: number
  lines?: number
  leading?: number
  track?: number
  align?: 'left' | 'center' | 'right'
  color?: string
}

const NODE = /<(path|circle|rect) ([^>]*?)\/>/g
const PAIR = /([\w-]+)="([^"]*)"/g

export class Ink {
  readonly pen: Pen
  readonly theme: Theme
  readonly style: Style
  w: number
  h: number

  constructor(pen: Pen, style: Style, w: number, h: number) {
    this.pen = pen
    this.style = style
    this.theme = THEMES[style]
    this.w = w
    this.h = h
    pen.textBaseline = 'alphabetic'
    pen.lineJoin = 'round'
    pen.lineCap = 'round'
    pen.imageSmoothingQuality = 'high'
  }

  inset(by: number) {
    this.pen.translate(by, by)
    this.w -= by * 2
    this.h -= by * 2
  }

  #face({ size, weight = 700, mono = false, track }: Face) {
    const { pen } = this
    pen.font = `${isPaint(this.style) ? Math.min(700, weight + 100) : weight} ${size}px ${mono ? MONO : SANS}`
    const spacing = track ?? (mono ? 0 : weight > 600 ? -0.018 : 0)
    if ('letterSpacing' in pen) pen.letterSpacing = `${(spacing * size).toFixed(2)}px`
  }

  width(text: string, face: Face) {
    this.#face(face)
    return this.pen.measureText(text).width
  }

  put(text: string, x: number, y: number, face: Face) {
    if (!text) return
    const { pen, theme } = this
    this.#face(face)
    pen.textAlign = face.align ?? 'left'
    pen.fillStyle = face.color ?? theme.ink
    pen.fillText(text, x, y)
  }

  fit(text: string | string[], w: number, h: number, { most, lines = 1, leading = 0.96, track }: Fit) {
    const unit = (line: string) => this.width(line, { size: 100, track }) / 100
    const choose = (rows: string[]) => {
      const widest = rows.reduce((max, row) => Math.max(max, unit(row)), 0.001)
      return { rows, size: Math.min(most, w / widest, h / (CAPS + (rows.length - 1) * leading)) }
    }
    if (Array.isArray(text)) return choose(text)
    let best = choose([text])
    for (let count = 2; count <= lines; count++) {
      const next = choose(balance(text, count, unit))
      if (next.rows.length > 1 && next.size > best.size * 1.12) best = next
    }
    return best
  }

  title(text: string | string[], x: number, y: number, w: number, h: number, fit: Fit) {
    const { leading = 0.96, align = 'left', color, track } = fit
    const { rows, size } = this.fit(text, w, h, fit)
    const at = align === 'center' ? x + w / 2 : align === 'right' ? x + w : x
    rows.forEach((row, i) => this.put(row, at, y + size * (CAPS + i * leading), { size, align, color, track }))
    return { bottom: y + size * (CAPS + (rows.length - 1) * leading), size, rows: rows.length }
  }

  break(text: string, w: number, face: Face, limit: number) {
    this.#face(face)
    const { pen } = this
    const rows: string[] = []
    let row = ''
    for (const word of text.split(/\s+/)) {
      const longer = row ? `${row} ${word}` : word
      if (row && pen.measureText(longer).width > w) {
        rows.push(row)
        row = word
      } else row = longer
    }
    if (row) rows.push(row)
    if (rows.length <= limit) return rows.length > 1 ? this.#even(text, rows.length, w) : rows
    const kept = rows.slice(0, limit)
    let last = `${kept[limit - 1]} ${rows[limit]}`
    while (last.length > 2 && pen.measureText(`${last}…`).width > w) last = last.replace(/\s*\S+$/, '') === last ? last.slice(0, -1) : last.replace(/\s*\S+$/, '')
    kept[limit - 1] = `${last.replace(/[\s,;:.–-]+$/, '')}…`
    return kept
  }

  #even(text: string, count: number, w: number) {
    const { pen } = this
    const unit = (line: string) => pen.measureText(line).width
    const rows = balance(text, count, unit)
    return rows.length === count && rows.every((row) => unit(row) <= w) ? rows : this.#fill(text, w)
  }

  #fill(text: string, w: number) {
    const { pen } = this
    const rows: string[] = []
    for (const word of text.split(/\s+/)) {
      const longer = rows.length ? `${rows[rows.length - 1]} ${word}` : word
      if (rows.length && pen.measureText(longer).width <= w) rows[rows.length - 1] = longer
      else rows.push(word)
    }
    return rows
  }

  flow(text: string, x: number, y: number, w: number, face: Face & { lines?: number; leading?: number }) {
    if (!text) return y
    const { size, leading = 1.24, lines = 2, align = 'left' } = face
    const full = { weight: 500, color: this.theme.soft, ...face }
    const at = align === 'center' ? x + w / 2 : align === 'right' ? x + w : x
    const rows = this.break(text, w, full, lines)
    rows.forEach((row, i) => this.put(row, at, y + size * (0.76 + i * leading), full))
    return y + size * (1 + (rows.length - 1) * leading)
  }

  round(x: number, y: number, w: number, h: number, r: number) {
    const { pen } = this
    pen.beginPath()
    pen.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2))
  }

  box(x: number, y: number, w: number, h: number, r: number, fill: string | null, line: string | null = null, thick = 3) {
    const { pen } = this
    this.round(x, y, w, h, r)
    if (fill) {
      pen.fillStyle = fill
      pen.fill()
    }
    if (!line) return
    pen.strokeStyle = line
    pen.lineWidth = thick
    pen.stroke()
  }

  frame(x: number, y: number, w: number, h: number, r: number) {
    this.box(x - 9, y - 9, w + 18, h + 18, r + 9, null, this.theme.line, 3.2)
    this.box(x - 1.5, y - 1.5, w + 3, h + 3, r + 1.5, null, this.theme.faint, 3)
  }

  picture(image: Picture | null, x: number, y: number, w: number, h: number, r: number, focus = 0.42): Rect {
    const { pen, theme } = this
    pen.save()
    this.round(x, y, w, h, r)
    pen.clip()
    if (image) {
      const scale = Math.max(w / image.width, h / image.height)
      const iw = image.width * scale
      const ih = image.height * scale
      pen.drawImage(image, x + (w - iw) / 2, y + (h - ih) * focus, iw, ih)
    } else {
      pen.fillStyle = theme.fill
      pen.fillRect(x, y, w, h)
      pen.strokeStyle = theme.faint
      pen.lineWidth = 3
      for (let ring = 1; ring < 16; ring++) {
        pen.beginPath()
        pen.arc(x + w * 0.5, y + h * 0.5, ring * 46, 0, Math.PI * 2)
        pen.stroke()
      }
    }
    pen.restore()
    return [x, y, w, h]
  }

  chip(text: string, x: number, y: number, size: number, align: 'left' | 'right' | 'center' = 'left', purple = true) {
    const { theme, style } = this
    const face: Face = { size, weight: 700, mono: true, track: 0.04 }
    const inner = this.width(text, face)
    const w = inner + size * 1.3
    const h = size * 1.72
    const left = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x
    if (purple) this.box(left, y, w, h, size * 0.42, theme.mark)
    else this.box(left, y, w, h, size * 0.42, null, theme.line, 3)
    this.put(text, left + size * 0.65, y + h * 0.5 + size * 0.34, { ...face, color: purple ? theme.markInk : isPaint(style) ? theme.ink : theme.soft })
    return { w, h }
  }

  icon(name: string, x: number, y: number, size: number, color = this.theme.ink, stroke = 2) {
    const { pen } = this
    const known = iconNames.includes(name as IconName) ? (name as IconName) : 'link'
    pen.save()
    pen.translate(x, y)
    pen.scale(size / 24, size / 24)
    pen.strokeStyle = pen.fillStyle = color
    pen.lineWidth = stroke
    for (const [, tag, body] of icon(known).matchAll(NODE)) {
      const values = Object.fromEntries([...body.matchAll(PAIR)].map(([, key, value]) => [key, value]))
      const path = new Path2D(tag === 'path' ? values.d : undefined)
      if (tag === 'circle') path.arc(Number(values.cx), Number(values.cy), Number(values.r), 0, Math.PI * 2)
      if (tag === 'rect') path.roundRect(Number(values.x), Number(values.y), Number(values.width), Number(values.height), Number(values.rx || 0))
      if (values.fill === 'currentColor') pen.fill(path, values['fill-rule'] === 'evenodd' ? 'evenodd' : 'nonzero')
      else pen.stroke(path)
    }
    pen.restore()
  }

  rule(x0: number, y0: number, x1: number, y1: number, color = this.theme.faint, thick = 3) {
    const { pen } = this
    pen.strokeStyle = color
    pen.lineWidth = thick
    pen.beginPath()
    pen.moveTo(x0, y0)
    pen.lineTo(x1, y1)
    pen.stroke()
  }

  disc(x: number, y: number, r: number, color: string) {
    const { pen } = this
    pen.fillStyle = color
    pen.beginPath()
    pen.arc(x, y, r, 0, Math.PI * 2)
    pen.fill()
  }

  rings(x: number, y: number, first: number, step: number, count: number, color: string, thick = 3) {
    const { pen } = this
    pen.save()
    pen.beginPath()
    pen.rect(0, 0, this.w, this.h)
    pen.clip()
    pen.strokeStyle = color
    pen.lineWidth = thick
    for (let i = 0; i < count; i++) {
      pen.beginPath()
      pen.arc(x, y, first + i * step, 0, Math.PI * 2)
      pen.stroke()
    }
    pen.restore()
  }

  sheet(seed: number) {
    const { pen, theme } = this
    const by = 30
    const w = this.w - by * 2
    const h = this.h - by * 2
    const edge = (length: number, side: number) => {
      const steps = Math.max(6, Math.round(length / 34))
      return Array.from({ length: steps }, (_, i) => [((i + 0.5) / steps) * length, (mash(i + side * 91.7, seed) - 0.5) * 5.2] as const)
    }
    pen.beginPath()
    pen.moveTo(by, by)
    for (const [t, d] of edge(w, 1)) pen.lineTo(by + t, by + d)
    pen.lineTo(by + w, by + 2)
    for (const [t, d] of edge(h, 2)) pen.lineTo(by + w + d, by + t)
    pen.lineTo(by + w - 1, by + h)
    for (const [t, d] of edge(w, 3)) pen.lineTo(by + w - t, by + h + d)
    pen.lineTo(by + 1, by + h)
    for (const [t, d] of edge(h, 4)) pen.lineTo(by + d, by + h - t)
    pen.closePath()
    pen.save()
    pen.shadowColor = 'rgba(0,0,0,0.62)'
    pen.shadowBlur = 15
    pen.shadowOffsetY = 6
    pen.fillStyle = theme.back!
    pen.fill()
    pen.restore()
    pen.save()
    pen.clip()
    for (let i = 0; i < 26; i++) {
      const x = by + mash(i, seed) * w
      const y = by + mash(i, seed + 4) * h
      const r = 60 + mash(i, seed + 9) * 240
      const stain = pen.createRadialGradient(x, y, 0, x, y, r)
      const dark = i % 3 === 0
      stain.addColorStop(0, dark ? 'rgba(120,86,48,0.085)' : 'rgba(255,250,236,0.12)')
      stain.addColorStop(1, dark ? 'rgba(120,86,48,0)' : 'rgba(255,250,236,0)')
      pen.fillStyle = stain
      pen.fillRect(by, by, w, h)
    }
    pen.lineWidth = 16
    pen.strokeStyle = 'rgba(116,82,44,0.16)'
    pen.strokeRect(by, by, w, h)
    pen.restore()
    this.inset(by)
  }

  nails(seed: number) {
    const { pen, w, h } = this
    const off = 26
    for (const [i, [x, y]] of [[off, off], [w - off, off], [off, h - off], [w - off, h - off]].entries()) {
      const px = x + (mash(i, seed) - 0.5) * 8
      const py = y + (mash(i, seed + 2) - 0.5) * 8
      pen.save()
      pen.shadowColor = 'rgba(0,0,0,0.7)'
      pen.shadowBlur = 6
      pen.shadowOffsetX = 2
      pen.shadowOffsetY = 4
      this.disc(px, py, 9.5, '#4b423b')
      pen.restore()
      this.disc(px - 2.4, py - 2.8, 3.6, '#a89b8d')
    }
  }
}
