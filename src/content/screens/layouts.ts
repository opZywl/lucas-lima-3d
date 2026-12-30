import { BOARD, Projection } from '../../ui/map/projection.ts'
import { Ink, type Picture, type Rect } from './ink'
import { isPaint, type Panel } from './panels'

export interface Art {
  picture: Picture | null
  map: Picture | null
}

type Form = 'strip' | 'wide' | 'square' | 'tall'

const M = 40

const formOf = ({ w, h }: Ink): Form => {
  const aspect = w / h
  return aspect > 2.5 ? 'strip' : aspect > 1.2 ? 'wide' : aspect > 0.8 ? 'square' : 'tall'
}

const top = (ink: Ink, left: string, right: string, y: number, size = 31, x = M, end = ink.w - M) => {
  const { theme } = ink
  ink.put(left, x, y + size * 0.72, { size, mono: true, weight: 600, color: theme.muted, track: 0.03 })
  ink.put(right, end, y + size * 0.72, { size, mono: true, weight: 600, color: theme.soft, align: 'right' })
  return y + size
}

function project(ink: Ink, panel: Panel, art: Art): Rect | null {
  const { w, h, theme } = ink
  const form = formOf(ink)
  const link = (x: number, y: number, room: number, size: number) => {
    if (!panel.meta) return
    const face = { size, mono: true, weight: 500, color: theme.muted }
    if (ink.width(panel.meta, face) > room) return
    ink.put(panel.meta, x, y, face)
  }
  if (form === 'strip') {
    const ph = h - M * 2
    const pw = Math.min(ph * 1.78, w * 0.32)
    ink.frame(M, M, pw, ph, 18)
    const rect = ink.picture(art.picture, M, M, pw, ph, 18)
    const x = M + pw + 56
    const room = w - x - M
    const { h: tall } = ink.chip(panel.mark, x, M - 4, 28)
    ink.put(panel.number, w - M, M + 32, { size: 38, mono: true, weight: 600, align: 'right', color: theme.soft })
    const { bottom } = ink.title(panel.title, x, M + tall + 26, room, h * 0.34, { most: 190 })
    ink.flow(panel.text, x, bottom + 30, room, { size: 42, lines: Math.max(1, Math.floor((h - M - bottom - 24) / 52)) })
    return rect
  }
  if (form === 'wide') {
    const foot = 228
    const ph = h - M - foot
    ink.frame(M, M, w - M * 2, ph, 20)
    const rect = ink.picture(art.picture, M, M, w - M * 2, ph, 20)
    const y = M + ph + 40
    ink.put(panel.number, w - M, y + 33, { size: 45, mono: true, weight: 600, align: 'right', color: theme.ink })
    ink.chip(panel.mark, w - M, y + 60, 24, 'right')
    const room = w - M * 2 - 250
    const { bottom } = ink.title(panel.title, M, y, room, 84, { most: 118 })
    ink.flow(panel.text, M, Math.max(bottom + 24, y + 92), room, { size: 34, lines: 2, leading: 1.18 })
    return rect
  }
  const tallForm = form === 'tall'
  const ph = tallForm ? w * 0.7 : h * 0.5
  ink.frame(M, M, w - M * 2, ph, 20)
  const rect = ink.picture(art.picture, M, M, w - M * 2, ph, 20)
  let y = M + ph + 44
  const { h: chip } = ink.chip(panel.mark, M, y, tallForm ? 30 : 27)
  ink.put(panel.number, w - M, y + chip * 0.72, { size: tallForm ? 44 : 38, mono: true, weight: 600, align: 'right' })
  y += chip + 40
  const { bottom } = ink.title(panel.title, M, y, w - M * 2, tallForm ? h * 0.2 : 118, { most: tallForm ? 150 : 128, lines: tallForm ? 3 : 1 })
  const size = tallForm ? 45 : 38
  const floor = h - M - (tallForm ? 64 : 0)
  ink.flow(panel.text, M, bottom + 34, w - M * 2, { size, lines: Math.max(1, Math.floor((floor - bottom - 34) / (size * 1.24))) })
  if (tallForm) {
    ink.rule(M, h - M - 52, w - M, h - M - 52)
    link(M, h - M - 6, w - M * 2 - 60, 31)
    ink.icon('external', w - M - 38, h - M - 36, 38, theme.soft, 2.2)
  }
  return rect
}

function groups(ink: Ink, panel: Panel, x: number, y: number, w: number, h: number) {
  const { theme } = ink
  const list = panel.groups
  if (!list.length) return
  const plan = (size: number) =>
    list.map(({ label, lines }) => ({ label, rows: lines.map((line) => ink.break(line, w, { size, weight: 600 }, 2)) }))
  let size = 56
  let laid = plan(size)
  const tall = () => laid.reduce((sum, { rows }) => sum + size * 0.95 + rows.reduce((all, row) => all + row.length * size * 1.16 + size * 0.24, 0), 0) + (list.length - 1) * size * 0.9
  while (tall() > h && size > 22) {
    size *= 0.94
    laid = plan(size)
  }
  const spare = Math.max(0, (h - tall()) / Math.max(1, list.length))
  let at = y
  laid.forEach(({ label, rows }, i) => {
    if (i) {
      ink.rule(x, at - size * 0.42 - spare * 0.3, x + w, at - size * 0.42 - spare * 0.3, theme.faint, 3)
      at += size * 0.36 + spare * 0.3
    }
    ink.put(label, x, at + size * 0.62, { size: size * 0.68, mono: true, weight: 600, color: theme.muted })
    at += size * 0.95
    for (const row of rows) {
      for (const line of row) {
        ink.put(line, x, at + size * 0.86, { size, weight: 600, color: theme.ink })
        at += size * 1.16
      }
      at += size * 0.24
    }
    at += size * 0.54 + spare * 0.4
  })
}

function emblem(ink: Ink, x: number, y: number, size: number) {
  ink.icon('brace', x - size / 2, y - size / 2, size, ink.theme.ink, 1.7)
  ink.disc(x, y + size * 0.025, size * 0.095, ink.theme.step)
}

function now(ink: Ink, panel: Panel): Rect | null {
  const { w, h, theme } = ink
  const form = formOf(ink)
  const status = (x: number, y: number, room: number, size: number, lines: number) => {
    if (!panel.text) return y
    ink.disc(x + size * 0.3, y + size * 0.5, size * 0.24, theme.alive)
    return ink.flow(panel.text, x + size * 0.9, y, room - size * 0.9, { size, lines, color: theme.soft })
  }
  if (form === 'wide' || form === 'strip') {
    const left = form === 'strip' ? w * 0.26 : w * 0.385
    const { bottom } = ink.title(panel.lines, M, M + 6, left - M, h * 0.5, { most: 230, leading: 0.9 })
    const under = status(M, bottom + 44, left - M - 10, form === 'strip' ? 36 : 39, 4) + 24
    if (panel.meta) ink.put(panel.meta, M, h - M, { size: 32, mono: true, weight: 500, color: theme.muted })
    const free = h - M - (panel.meta ? 56 : 0) - under
    const side = Math.min(free, (left - M) * 0.76)
    if (side > 150) emblem(ink, (M + left) / 2, under + free / 2, side)
    ink.rule(left + 26, M, left + 26, h - M, theme.faint, 3)
    groups(ink, panel, left + 64, M, w - left - 64 - M, h - M * 2)
    return null
  }
  const { bottom } = ink.title(panel.lines, M, M + 4, w - M * 2, h * 0.25, { most: 250, leading: 0.9 })
  const y = status(M, bottom + 40, w - M * 2, 40, 2) + 46
  groups(ink, panel, M, y, w - M * 2, h - y - M)
  return null
}

function steps(ink: Ink, panel: Panel, x: number, y: number, w: number) {
  const { theme } = ink
  const list = panel.steps
  if (!list || list.labels.length < 2) return
  const gap = w / (list.labels.length - 1)
  ink.rule(x, y, x + w, y, theme.line, 4)
  list.labels.forEach((label, i) => {
    const here = i === list.at
    const px = x + gap * i
    if (here) {
      ink.disc(px, y, 24, theme.step)
      ink.disc(px, y, 10, theme.markInk)
    } else ink.disc(px, y, 12, i < list.at ? theme.soft : theme.muted)
    ink.put(label, px, y + 62, { size: 30, mono: true, weight: here ? 700 : 500, color: here ? theme.ink : theme.muted, align: i === 0 ? 'left' : i === list.labels.length - 1 ? 'right' : 'center' })
  })
}

function job(ink: Ink, panel: Panel): Rect | null {
  const { w, h, theme } = ink
  const form = formOf(ink)
  const low = form === 'strip' || !panel.steps
  const start = top(ink, panel.mark, panel.number, M, form === 'tall' ? 34 : 33) + 48
  const foot = low ? h - M : h - M - 92
  const size = form === 'strip' ? 46 : form === 'tall' ? 60 : 52
  const fit = { most: form === 'tall' ? 230 : 168, lines: form === 'strip' ? 1 : form === 'tall' ? 4 : 2, leading: 0.94 }
  const most = (foot - start) * (form === 'strip' ? 0.5 : 0.56)
  const plan = ink.fit(panel.title, w - M * 2, most, fit)
  const block = plan.size * (0.7 + (plan.rows.length - 1) * fit.leading) + 82 + size * 1.4
  const y = start + (form === 'tall' ? Math.max(0, foot - start - block) * 0.36 : 0)
  const { bottom } = ink.title(panel.title, M, y, w - M * 2, most, fit)
  const next = ink.flow(panel.text, M, bottom + 38, w - M * 2, { size, weight: 600, lines: form === 'strip' ? 1 : 2, color: theme.soft })
  ink.put(panel.meta, M, next + 44, { size: 38, mono: true, weight: 600, color: theme.muted })
  if (!low) steps(ink, panel, M + 24, h - M - 72, w - M * 2 - 48)
  return null
}

function tags(ink: Ink, items: string[], x: number, y: number, w: number, h: number) {
  const { theme, style } = ink
  if (!items.length || h < 30) return
  const lay = (size: number) => {
    const rows: { text: string; w: number }[][] = [[]]
    let used = 0
    for (const text of items) {
      const own = ink.width(text, { size, weight: 600 }) + size * 1.1
      if (used && used + own > w) {
        rows.push([])
        used = 0
      }
      rows[rows.length - 1].push({ text, w: own })
      used += own + size * 0.42
    }
    return rows
  }
  let size = 78
  let rows = lay(size)
  while (size > 18 && (rows.length * size * 2.08 - size * 0.4 > h || rows.some((row) => row.some((tag) => tag.w > w)))) {
    size *= 0.95
    rows = lay(size)
  }
  rows.forEach((row, i) => {
    let at = x
    const line = y + i * size * 2.08
    for (const tag of row) {
      ink.box(at, line, tag.w, size * 1.68, size * 0.4, isPaint(style) ? null : theme.fill, theme.line, 3)
      ink.put(tag.text, at + size * 0.55, line + size * 1.19, { size, weight: 600, color: theme.ink })
      at += tag.w + size * 0.42
    }
  })
}

function stack(ink: Ink, panel: Panel): Rect | null {
  const { w, h, theme } = ink
  if (formOf(ink) === 'strip') {
    const left = w * 0.27
    ink.put(panel.mark, M, M + 24, { size: 32, mono: true, weight: 600, color: theme.muted, track: 0.03 })
    const { bottom } = ink.title(panel.title, M, M + 62, left - M, h * 0.42, { most: 210, lines: 2, leading: 0.94 })
    ink.put(panel.text, M, bottom + 58, { size: 38, mono: true, weight: 600, color: theme.soft })
    tags(ink, panel.items, left + 60, M + 2, w - left - 60 - M, h - M * 2)
    return null
  }
  const y = top(ink, panel.mark, panel.number, M, 33) + 46
  const { bottom } = ink.title(panel.title, M, y, w - M * 2, h * 0.19, { most: 176, lines: 2, leading: 0.94 })
  ink.put(panel.text, M, bottom + 56, { size: 38, mono: true, weight: 600, color: theme.soft })
  tags(ink, panel.items, M, bottom + 96, w - M * 2, h - M - bottom - 96)
  return null
}

function certificate(ink: Ink, panel: Panel): Rect | null {
  const { w, h, theme } = ink
  const by = ink.style === 'paper' ? 40 : 26
  ink.box(by, by, w - by * 2, h - by * 2, 10, null, theme.line, 4)
  ink.box(by + 13, by + 13, w - by * 2 - 26, h - by * 2 - 26, 6, null, theme.faint, 3)
  const x = by + 60
  const room = w - x * 2
  const seal = Math.min(150, h * 0.18)
  ink.put(panel.mark, w / 2, by + 82, { size: 33, mono: true, weight: 600, align: 'center', color: theme.muted, track: 0.1 })
  const start = by + 126
  const foot = h - by - seal - 60
  const fit = { most: w > h ? 122 : 146, lines: w > h ? 3 : 5, leading: 1.02, align: 'center' as const }
  const plan = ink.fit(panel.title, room, foot - start - 82, fit)
  const block = plan.size * (0.7 + (plan.rows.length - 1) * fit.leading) + 92
  const y = start + Math.max(0, foot - start - block) * 0.45
  const { bottom } = ink.title(panel.title, x, y, room, foot - start - 82, fit)
  ink.flow(panel.text, x, bottom + 40, room, { size: 45, weight: 600, lines: 1, align: 'center' })
  const cy = h - by - seal / 2 - 40
  ink.rule(x, cy, w / 2 - seal * 0.75, cy, theme.faint, 3)
  ink.rule(w / 2 + seal * 0.75, cy, w - x, cy, theme.faint, 3)
  ink.icon('certificate', w / 2 - seal / 2, cy - seal / 2, seal, theme.mark, 1.6)
  ink.put(panel.number, w - x, cy + 48, { size: 28, mono: true, weight: 600, align: 'right', color: theme.muted })
  return null
}

function download(ink: Ink, panel: Panel): Rect | null {
  const { w, h, theme } = ink
  const form = formOf(ink)
  if (form === 'wide' || form === 'strip') {
    const side = h - M * 2
    const room = Math.min(side, w * 0.34)
    ink.box(M, M, room, side, 26, isPaint(ink.style) ? null : theme.fill, theme.line, 4)
    ink.icon('download', M + room * 0.22, M + (side - room * 0.56) / 2, room * 0.56, theme.ink, 1.7)
    const x = M + room + 56
    top(ink, panel.mark, panel.number, M, 31, x)
    const { bottom } = ink.title(panel.title, x, M + 82, w - x - M, h * 0.32, { most: 150, lines: form === 'strip' ? 1 : 2, leading: 0.94 })
    ink.flow(panel.text, x, bottom + 34, w - x - M, { size: 41, lines: form === 'strip' ? 1 : 3 })
    ink.put(panel.meta, x, h - M, { size: 30, mono: true, color: theme.muted, weight: 500 })
    return null
  }
  const y = top(ink, panel.mark, panel.number, M, 34) + 44
  const side = Math.min(w - M * 2, h * 0.36)
  ink.box(M, y, w - M * 2, side, 26, isPaint(ink.style) ? null : theme.fill, theme.line, 4)
  ink.icon('download', w / 2 - side * 0.32, y + side * 0.18, side * 0.64, theme.ink, 1.6)
  const { bottom } = ink.title(panel.title, M, y + side + 50, w - M * 2, h * 0.17, { most: 158, lines: 3, leading: 0.94 })
  ink.flow(panel.text, M, bottom + 34, w - M * 2, { size: 43, lines: Math.max(1, Math.floor((h - M - 60 - bottom - 34) / 54)) })
  ink.rule(M, h - M - 50, w - M, h - M - 50)
  const face = { size: 29, mono: true, color: theme.muted, weight: 500 }
  if (ink.width(panel.meta, face) < w - M * 2) ink.put(panel.meta, M, h - M - 4, face)
  return null
}

function social(ink: Ink, panel: Panel): Rect | null {
  const { w, h, theme } = ink
  const form = formOf(ink)
  const face = { mono: true, weight: 500, color: theme.muted } as const
  if (form === 'wide' || form === 'strip') {
    const size = Math.min(h - M * 3, w * 0.36)
    ink.icon(panel.icon, M + 20, (h - size) / 2, size, theme.ink, 1.7)
    const x = M + size + 90
    const { bottom } = ink.title(panel.title, x, h * 0.3, w - x - M, h * 0.24, { most: 190 })
    ink.flow(panel.text, x, bottom + 34, w - x - M, { size: 48, lines: 1 })
    ink.put(panel.meta, x, bottom + 140, { size: 36, ...face })
    return null
  }
  const size = Math.min(w * 0.56, h * 0.4)
  const block = size + (form === 'tall' ? 360 : 290)
  const y = Math.max(M, (h - block) / 2)
  ink.icon(panel.icon, (w - size) / 2, y, size, theme.ink, 1.6)
  const { bottom } = ink.title(panel.title, M, y + size + 64, w - M * 2, 130, { most: 172, align: 'center' })
  const next = ink.flow(panel.text, M, bottom + 40, w - M * 2, { size: 52, lines: 2, align: 'center', weight: 600 })
  let small = 40
  while (small > 18 && ink.width(panel.meta, { size: small, ...face }) > w - M * 2) small -= 2
  ink.put(panel.meta, w / 2, next + 56, { size: small, align: 'center', ...face })
  return null
}

function map(ink: Ink, panel: Panel, art: Art): Rect | null {
  const { w, h, theme, pen } = ink
  const by = ink.style === 'paper' ? 34 : 0
  const sheet = new Projection(BOARD)
  const across = Math.max(w - by * 2, (h - by * 2) * sheet.aspect)
  const x0 = (w - across) / 2
  const y0 = (h - across / sheet.aspect) / 2
  pen.save()
  ink.round(by, by, w - by * 2, h - by * 2, ink.style === 'paper' ? 4 : 0)
  pen.clip()
  pen.fillStyle = theme.fill
  pen.fillRect(0, 0, w, h)
  if (art.map) pen.drawImage(art.map, x0, y0, across, across / sheet.aspect)
  pen.restore()
  const spot = (x: number, y: number, z: number): [number, number] => [x0 + sheet.u(x) * across, y0 + (sheet.v(y, z) * across) / sheet.aspect]
  const halo = '#110f10'
  const label = (text: string, x: number, y: number, size: number, track = 0.02) => {
    ink.width(text, { size, weight: 700, track })
    pen.save()
    pen.textAlign = 'center'
    pen.strokeStyle = halo
    pen.lineWidth = Math.min(15, size * 0.3)
    pen.strokeText(text, x, y)
    pen.restore()
    ink.put(text, x, y, { size, weight: 700, align: 'center', color: '#ffffff', track })
  }
  const pin = panel.here && spot(...panel.here)
  const { rows, size: big } = ink.fit(panel.title, w * 0.52, 62, { most: 86 })
  const banner = ink.width(rows[0], { size: big, track: -0.01 })
  const below = by + 52 + big
  for (const { text, x: east, top, z } of panel.places) {
    const [x, y] = spot(east, top, z)
    const size = 40
    const reach = ink.width(text, { size, weight: 700, track: 0.02 }) / 2
    const crossed = pin && Math.abs(pin[0] - x) < reach + 34 && Math.abs(pin[1] - y) < 96
    const px = Math.max(by + reach + 18, x)
    const py = y + (crossed ? (pin[1] - y > 40 ? -40 : 116 + pin[1] - y) : 12)
    label(text, px, px - reach < by + 72 + banner ? Math.max(py, below + size) : py, size)
  }
  if (pin) {
    const [x, y] = pin
    pen.save()
    pen.translate(x, y)
    pen.beginPath()
    pen.moveTo(0, 0)
    pen.bezierCurveTo(-10, -22, -27, -32, -27, -54)
    pen.arc(0, -54, 27, Math.PI, 0)
    pen.bezierCurveTo(27, -32, 10, -22, 0, 0)
    pen.closePath()
    pen.strokeStyle = halo
    pen.lineWidth = 12
    pen.stroke()
    pen.fillStyle = '#ffffff'
    pen.fill()
    pen.restore()
    ink.disc(x, y - 54, 10.5, halo)
    const reach = ink.width(panel.text, { size: 33, weight: 700, track: 0.01 }) / 2 + by + 26
    label(panel.text, Math.min(w - reach, Math.max(reach, x)), y > h * 0.9 ? y - 96 : y + 40, 33, 0.01)
  }
  label(rows[0], by + 36 + banner / 2, by + 38 + big * 0.7, big, -0.01)
  const cx = w - by - 92
  const cy = h - by - 96
  const point = (angle: number, long: number, wide: number, color: string) => {
    pen.save()
    pen.translate(cx, cy)
    pen.rotate(angle)
    pen.fillStyle = color
    pen.beginPath()
    pen.moveTo(0, -long)
    pen.lineTo(wide, -wide)
    pen.lineTo(0, 0)
    pen.lineTo(-wide, -wide)
    pen.closePath()
    pen.strokeStyle = halo
    pen.lineWidth = 7
    pen.stroke()
    pen.fill()
    pen.restore()
  }
  for (let i = 0; i < 4; i++) point(i * (Math.PI / 2), i ? 46 : 60, 11, '#ffffff')
  label('N', cx, cy - 70, 30, 0)
  if (ink.style === 'paper') ink.box(by, by, w - by * 2, h - by * 2, 4, null, theme.line, 4)
  return null
}

function photo(ink: Ink, panel: Panel, art: Art): Rect | null {
  const { w, h, theme } = ink
  const printed = ink.style === 'paper'
  const by = printed ? 34 : 0
  const foot = panel.title ? 92 : by
  const rect = ink.picture(art.picture, by, by, w - by * 2, h - by - foot, printed ? 3 : 0, 0.3)
  if (printed) ink.box(by, by, w - by * 2, h - by - foot, 3, null, theme.faint, 2.4)
  if (panel.title) ink.flow(panel.title, by + 6, h - 74, w - by * 2 - 12, { size: 42, weight: 600, lines: 1 })
  return rect
}

const LILAC = { back: '#b8a4f4', ring: '#a48bec', ink: '#1a1024', soft: '#372553' }

function section(ink: Ink, panel: Panel): Rect | null {
  const { w, h, theme, pen, style } = ink
  const form = formOf(ink)
  const lilac = panel.purple && (style === 'led' || style === 'black')
  if (lilac) {
    pen.fillStyle = LILAC.back
    pen.fillRect(0, 0, w, h)
  }
  const color = lilac ? LILAC.ink : theme.ink
  const reach = Math.max(w, h)
  ink.rings(w * 0.86, h * 0.16, 70, 74, Math.ceil(reach / 60), lilac ? LILAC.ring : theme.faint, lilac ? 5 : 3.4)
  const icon = form === 'strip' ? 0 : 104
  if (icon) ink.icon(panel.icon, w * 0.86 - icon / 2, h * 0.16 - icon / 2, icon, color, 1.9)
  const foot = 74
  const room = form === 'strip' ? w * 0.7 : w - M * 2
  const lines = form === 'strip' ? [panel.lines.join('')] : panel.lines
  const { rows, size } = ink.fit(lines, room, h * (form === 'tall' ? 0.42 : form === 'strip' ? 0.56 : 0.56), { most: 460, leading: 0.88, track: -0.035 })
  const tall = size * (0.7 + (rows.length - 1) * 0.88)
  rows.forEach((row, i) => ink.put(row, M, h - M - foot - tall + size * (0.7 + i * 0.88), { size, color, track: -0.035 }))
  ink.put(panel.text, M + 4, h - M - 2, { size: 40, mono: true, weight: 600, color: lilac ? LILAC.soft : theme.soft })
  return null
}

function name(ink: Ink, panel: Panel): Rect | null {
  const { w, h, theme } = ink
  const size = Math.min(w, h) * 0.3
  const lines = formOf(ink) === 'strip' || formOf(ink) === 'wide' ? [panel.title] : panel.lines
  const { rows, size: letters } = ink.fit(lines, w - M * 2, h * 0.34, { most: 260, leading: 0.92 })
  const tall = letters * (0.7 + (rows.length - 1) * 0.92)
  const y = (h - size - 60 - tall - 90) / 2
  ink.icon(panel.icon, (w - size) / 2, y, size, theme.ink, 1.7)
  rows.forEach((row, i) => ink.put(row, w / 2, y + size + 60 + letters * (0.7 + i * 0.92), { size: letters, align: 'center' }))
  ink.put(panel.text, w / 2, y + size + 60 + tall + 78, { size: 40, mono: true, weight: 500, align: 'center', color: theme.muted })
  return null
}

const LAYOUTS: Record<Panel['kind'], (ink: Ink, panel: Panel, art: Art) => Rect | null> = { project, now, job, stack, certificate, download, social, map, photo, section, name }

export function compose(ink: Ink, panel: Panel, art: Art, seed: number): Rect | null {
  const { pen, theme, style } = ink
  const { w, h } = ink
  let origin = 0
  if (style === 'paper') {
    ink.sheet(seed)
    origin = 30
  } else if (theme.back) {
    pen.fillStyle = theme.back
    pen.fillRect(0, 0, w, h)
  }
  const rect = LAYOUTS[panel.kind](ink, panel, art)
  if (style === 'paper') ink.nails(seed)
  return rect && [(rect[0] + origin) / w, (rect[1] + origin) / h, rect[2] / w, rect[3] / h]
}
