import { BIOMES, type Lang } from '../types'
import { kilometres } from './amounts'
import { biomeIcons, type Chart, type Soul } from './chart'
import { h } from './dom'
import { kindOf } from './map/marks'
import { CRESTS } from './map/sites'
import { DEEP_SEA } from './map/pictures'
import { turning } from './map/figures'
import { INK, PAPER, Pins, lookOf } from './map/pins'
import type { Route } from './map/search'

const PACE = 1 / 20
const NEAR = 96
const FAST = 150
const SEA = 172
const RUSH = 38
const EASE = 1.1
const RIM = 0.4
const FLAP = 9
const DASH = [6.4, 5]
const CALL = 1.3
const NONE: number[] = []
const CLASH = CRESTS.find(({ id }) => id === 'clash')!
const GREAT = CRESTS.filter(({ id }) => id === 'sanctuary' || id === 'lair')

interface Pin {
  x: number
  z: number
  image: HTMLCanvasElement
  rank: number
}

interface Seat {
  x: number
  z: number
  image: HTMLCanvasElement | null
  weight: number
  angle: number
  gap: number
  on: boolean
  told: number
  text: string
  tone: string
}

const seat = (weight: number): Seat => ({ x: 0, z: 0, image: null, weight, angle: 0, gap: 0, on: false, told: -1, text: '', tone: PAPER })
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

export class Minimap {
  readonly element: HTMLElement
  still = false
  range = NEAR
  #canvas = h('canvas', { 'aria-hidden': 'true' })
  #context = this.#canvas.getContext('2d')!
  #chart: Chart | null = null
  #sprites = new Pins()
  #pins: Pin[] = []
  #souls = new Map<Soul, HTMLCanvasElement>()
  #seats: Seat[] = [...BIOMES.map(() => seat(1)), ...GREAT.map(() => seat(3)), seat(6)]
  #aim = this.#seats[this.#seats.length - 1]
  #edition = -1
  #size = 0
  #unit = 1
  #x = NaN
  #z = NaN
  #yaw = NaN
  #age = 0
  #time = 0
  #drawn = 0
  #dash = [1, 1]
  #font = ''
  #letter = ''
  #along = new Float32Array(0)
  #alongOf: Route | null = null
  #lang: Lang = 'en'

  constructor() {
    this.element = h('button', { type: 'button', class: 'minimap', tabindex: '-1' }, this.#canvas)
    this.#sprites.onReady = () => this.redraw()
    new ResizeObserver(([entry]) => {
      const ratio = Math.min(devicePixelRatio, 2)
      const size = Math.round(entry.contentRect.width * ratio)
      if (!size || size === this.#size) return
      this.#canvas.width = this.#canvas.height = this.#size = size
      this.#unit = ratio * Math.max(0.74, Math.min(1.2, entry.contentRect.width / 188))
      this.#font = `700 ${Math.round(13.5 * this.#unit)}px 'Space Grotesk', sans-serif`
      this.#letter = `700 ${Math.round(12 * this.#unit)}px 'Space Grotesk', sans-serif`
      this.#sprites.scale(this.#unit)
      this.#souls.clear()
      this.#edition = -1
      this.redraw()
    }).observe(this.element)
  }

  setLang(lang: Lang) {
    this.#lang = lang
    for (const one of this.#seats) one.told = -1
    this.redraw()
  }

  setChart(chart: Chart) {
    this.#chart = chart
    this.#edition = -1
    this.redraw()
  }

  redraw() {
    this.#x = NaN
  }

  update(dt: number, x: number, z: number, yaw: number, speed = 0, afloat = false) {
    this.#age += dt
    this.#time += dt
    const chart = this.#chart
    if (!chart || !this.#size || this.#age < PACE) return
    const wide = Math.max(afloat ? SEA : NEAR, NEAR + (FAST - NEAR) * Math.min(1, Math.max(0, Math.abs(speed) - 8) / RUSH))
    const range = this.range + (wide - this.range) * (1 - Math.exp(-this.#age * EASE))
    const moved = !(Math.abs(x - this.#x) < 0.2 && Math.abs(z - this.#z) < 0.2 && Math.abs(yaw - this.#yaw) < 0.006 && Math.abs(range - this.#drawn) < 0.25)
    this.range = range
    this.#age = 0
    if (!moved && chart.edition === this.#edition && !this.#lively(chart, x, z)) return
    if (chart.edition !== this.#edition) this.#gather(chart)
    this.#x = x
    this.#z = z
    this.#yaw = yaw
    this.#drawn = range
    this.#draw(chart, x, z, yaw)
  }

  #lively({ souls, duel }: Chart, x: number, z: number) {
    if (duel && !this.still && this.#sees(CLASH, x, z)) return true
    for (const soul of souls) if (soul.on && this.#sees(soul, x, z)) return true
    return false
  }

  #sees(one: { x: number; z: number }, x: number, z: number) {
    return (one.x - x) ** 2 + (one.z - z) ** 2 < this.range ** 2
  }

  #gather(chart: Chart) {
    this.#edition = chart.edition
    const { places, hidden, goal } = chart
    this.#pins = []
    for (const mark of chart.marks) {
      const kind = kindOf(mark, places)
      if (kind === 'crest' || kind === 'region' || hidden.has(kind) || goal?.id === mark.id) continue
      const single = mark.id.startsWith('stop:')
      const look = lookOf(kind, mark.icon, mark.tone)
      this.#pins.push({ x: mark.x, z: mark.z, image: this.#sprites.get(single ? { ...look, size: 9, blank: true } : look), rank: single ? 9 : mark.rank })
    }
    for (const crest of CRESTS) if (!GREAT.includes(crest) && goal?.id !== crest.id) this.#pins.push({ x: crest.x, z: crest.z, image: this.#sprites.get(lookOf('crest', crest.icon, crest.tone)), rank: 0 })
    this.#pins.sort((a, b) => b.rank - a.rank)
    BIOMES.forEach((id, i) => {
      const { x, z } = chart.world.biomes[id]
      Object.assign(this.#seats[i], { x, z, on: true, image: this.#sprites.get({ icon: biomeIcons[id], size: 24, fill: INK, ink: PAPER, ring: INK }) })
    })
    GREAT.forEach(({ id, x, z, icon, tone }, i) => {
      Object.assign(this.#seats[BIOMES.length + i], { x, z, on: goal?.id !== id, image: this.#sprites.get({ icon, size: 29, fill: INK, ink: tone, ring: tone }) })
    })
    const aim = this.#aim
    aim.on = goal !== null
    aim.told = -1
    if (goal) {
      const crest = CRESTS.find(({ id }) => id === goal.id)
      const mark = chart.marks.find(({ id }) => id === goal.id)
      const icon = crest?.icon ?? goal.soul?.icon ?? (mark && kindOf(mark, places) !== 'unknown' ? mark.icon : 'question')
      Object.assign(aim, { x: goal.x, z: goal.z, tone: goal.tone, image: this.#sprites.get({ icon, size: 27, fill: goal.tone, ink: INK, ring: INK }) })
    }
  }

  #draw(chart: Chart, x: number, z: number, yaw: number) {
    const context = this.#context
    const size = this.#size
    const half = size / 2
    const zoom = half / this.range
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.fillStyle = DEEP_SEA
    context.fillRect(0, 0, size, size)
    context.translate(half, half)
    context.rotate(yaw)
    const picture = chart.pictures.top
    if (picture) {
      const { wide, sheet } = chart.top
      const scale = picture.width / wide
      const reach = this.range * 1.42
      context.imageSmoothingQuality = 'medium'
      context.drawImage(picture, (x - reach - sheet.west) * scale, (z - reach - sheet.north) * scale, reach * 2 * scale, reach * 2 * scale, -reach * zoom, -reach * zoom, reach * 2 * zoom, reach * 2 * zoom)
    } else this.#roads(chart, x, z, zoom)
    this.#way(chart, x, z, zoom)
    const cos = Math.cos(yaw)
    const sin = Math.sin(yaw)
    const edge = half * 0.95
    for (const pin of this.#pins) {
      const dx = (pin.x - x) * zoom
      const dy = (pin.z - z) * zoom
      if (dx * dx + dy * dy < edge * edge) this.#stamp(pin.image, half + dx * cos - dy * sin, half + dx * sin + dy * cos, 1)
    }
    if (!chart.hidden.has('alive')) this.#life(chart, x, z, yaw, zoom, edge)
    this.#north(yaw)
    this.#around(chart, x, z, yaw, zoom)
    this.#car()
  }

  #stamp(image: HTMLCanvasElement, x: number, y: number, grow: number) {
    const side = image.width * grow
    this.#context.setTransform(1, 0, 0, 1, x, y)
    this.#context.drawImage(image, -side / 2, -side / 2, side, side)
  }

  #roads({ world }: Chart, x: number, z: number, zoom: number) {
    const context = this.#context
    context.strokeStyle = PAPER
    context.lineCap = context.lineJoin = 'round'
    for (const { points, width } of world.roads) {
      context.beginPath()
      for (let i = 0; i < points.length; i++) context.lineTo((points[i][0] - x) * zoom, (points[i][2] - z) * zoom)
      context.lineWidth = Math.max(2, width * zoom)
      context.stroke()
    }
  }

  #way(chart: Chart, x: number, z: number, zoom: number) {
    const { route } = chart
    if (!route || route.count < 2) return
    const context = this.#context
    const { points, count, first } = route
    context.beginPath()
    context.moveTo(0, 0)
    const far = (this.range * 1.5) ** 2
    let outside = 0
    for (let i = first; i < count; i++) {
      const dx = points[i * 2] - x
      const dz = points[i * 2 + 1] - z
      context.lineTo(dx * zoom, dz * zoom)
      outside = dx * dx + dz * dz > far ? outside + 1 : 0
      if (outside > 6) break
    }
    context.lineCap = context.lineJoin = 'round'
    context.lineWidth = this.#unit * 7.6
    context.strokeStyle = INK
    context.stroke()
    const ahead = Math.min(first, count - 1)
    this.#dash[0] = DASH[0] * zoom
    this.#dash[1] = DASH[1] * zoom
    context.setLineDash(this.#dash)
    context.lineDashOffset = (this.#measured(route)[ahead] - Math.hypot(points[ahead * 2] - x, points[ahead * 2 + 1] - z)) * zoom
    context.lineCap = 'butt'
    context.lineWidth = this.#unit * 4
    context.strokeStyle = chart.goal?.tone ?? PAPER
    context.stroke()
    context.setLineDash(NONE)
  }

  #measured(route: Route) {
    if (this.#alongOf === route) return this.#along
    this.#alongOf = route
    const { points, count } = route
    const along = (this.#along = new Float32Array(count))
    for (let i = 1; i < count; i++) along[i] = along[i - 1] + Math.hypot(points[i * 2] - points[i * 2 - 2], points[i * 2 + 1] - points[i * 2 - 1])
    return along
  }

  #life({ souls, duel }: Chart, x: number, z: number, yaw: number, zoom: number, edge: number) {
    const cos = Math.cos(yaw)
    const sin = Math.sin(yaw)
    const half = this.#size / 2
    if (duel && this.#sees(CLASH, x, z)) {
      const dx = (CLASH.x - x) * zoom
      const dy = (CLASH.z - z) * zoom
      this.#call(half + dx * cos - dy * sin, half + dx * sin + dy * cos)
    }
    for (const soul of souls) {
      if (!soul.on) continue
      const dx = (soul.x - x) * zoom
      const dy = (soul.z - z) * zoom
      if (dx * dx + dy * dy > edge * edge) continue
      this.#beast(soul, half + dx * cos - dy * sin, half + dx * sin + dy * cos, yaw - soul.yaw)
    }
  }

  #beast(soul: Soul, x: number, y: number, turn: number) {
    const context = this.#context
    const { look, tone, size, order } = soul
    const flies = turning(look)
    let image = this.#souls.get(soul)
    if (!image) this.#souls.set(soul, (image = this.#sprites.drawn(look, tone, Math.round(size * (look === 'shade' ? 0.56 : flies ? 0.66 : 0.86)))))
    const side = image.width
    const beat = this.still ? 0 : Math.sin(this.#time * FLAP * (look === 'shade' ? 0.62 : look === 'cub' ? 1.35 : 1) + order * 2)
    if (flies) {
      const wide = 0.86 + beat * 0.17
      context.setTransform(Math.cos(turn) * wide, Math.sin(turn) * wide, -Math.sin(turn), Math.cos(turn), x, y)
    } else context.setTransform(look === 'ship' && Math.sin(turn) < 0 ? -1 : 1, 0, 0, 1, x, y + beat * this.#unit * 0.8)
    context.drawImage(image, -side / 2, -side / 2)
  }

  #call(x: number, y: number) {
    const context = this.#context
    const share = this.still ? 0.4 : (this.#time % CALL) / CALL
    context.setTransform(1, 0, 0, 1, x, y)
    context.beginPath()
    context.arc(0, 0, (13 + share * 17) * this.#unit, 0, Math.PI * 2)
    context.globalAlpha = 1 - share
    context.lineWidth = 3 * this.#unit
    context.strokeStyle = CLASH.tone
    context.stroke()
    context.globalAlpha = 1
  }

  #north(yaw: number) {
    const context = this.#context
    const half = this.#size / 2
    const reach = half - this.#unit * 13
    context.setTransform(1, 0, 0, 1, half + Math.sin(yaw) * reach, half - Math.cos(yaw) * reach)
    context.font = this.#letter
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.lineJoin = 'round'
    context.lineWidth = this.#unit * 4
    context.strokeStyle = INK
    context.strokeText('N', 0, 0)
    context.fillStyle = PAPER
    context.fillText('N', 0, 0)
  }

  #around(chart: Chart, x: number, z: number, yaw: number, zoom: number) {
    const half = this.#size / 2
    const seats = this.#seats
    const lost = chart.goal ? null : chart.beacon
    const aim = this.#aim
    if (chart.goal?.soul) {
      aim.x = chart.goal.x
      aim.z = chart.goal.z
    }
    if (!chart.goal) {
      aim.on = lost !== null
      if (lost && (aim.x !== lost.x || aim.z !== lost.z)) {
        aim.x = lost.x
        aim.z = lost.z
        aim.tone = lost.color
        aim.told = -1
        aim.image = this.#sprites.get({ icon: 'balloon', size: 27, fill: lost.color, ink: INK, ring: INK })
      }
    }
    for (const one of seats) {
      if (!one.on) continue
      one.gap = Math.sqrt((one.x - x) ** 2 + (one.z - z) ** 2)
      one.angle = Math.atan2(one.z - z, one.x - x) + yaw
    }
    const inner = this.range * 0.86
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < seats.length; i++) {
        const a = seats[i]
        if (!a.on || a.gap < inner) continue
        for (let j = i + 1; j < seats.length; j++) {
          const b = seats[j]
          if (!b.on || b.gap < inner) continue
          const turn = wrap(b.angle - a.angle)
          const short = RIM - Math.abs(turn)
          if (short <= 0) continue
          const way = turn < 0 ? -1 : 1
          const share = b.weight / (a.weight + b.weight)
          a.angle -= way * short * share
          b.angle += way * short * (1 - share)
        }
      }
    }
    for (const one of seats) {
      if (!one.on || !one.image) continue
      const rim = half - one.image.width * 0.5 - this.#size * 0.012
      const away = one.gap >= inner
      if (!away && one.weight === 1) continue
      const reach = away ? rim : Math.min(rim, one.gap * zoom)
      const px = half + Math.cos(one.angle) * reach
      const py = half + Math.sin(one.angle) * reach
      this.#stamp(one.image, px, py, 1)
      if (one === aim) this.#tell(one, reach, away, chart.goal && chart.route ? chart.left : one.gap)
    }
  }

  #tell(one: Seat, reach: number, away: boolean, far: number) {
    const context = this.#context
    const size = this.#size
    const step = Math.round(far / 10)
    if (step !== one.told) {
      one.told = step
      one.text = step < 100 ? `${step * 10} m` : kilometres(step / 100, this.#lang)
    }
    const inset = size * (0.13 + 0.095 * Math.abs(Math.cos(one.angle)))
    const share = away ? Math.max(0.2, (reach - inset) / Math.max(1, reach)) : 1
    const wide = size * 0.13
    const half = size / 2
    const px = Math.min(size - wide - size * 0.05, Math.max(wide + size * 0.05, half + Math.cos(one.angle) * reach * share))
    const py = half + Math.sin(one.angle) * reach * (away ? share : 1) + (away ? 0 : size * 0.12)
    context.setTransform(1, 0, 0, 1, px, py)
    context.font = this.#font
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.lineJoin = 'round'
    context.lineWidth = size * 0.032
    context.strokeStyle = INK
    context.strokeText(one.text, 0, 0)
    context.fillStyle = PAPER
    context.fillText(one.text, 0, 0)
  }

  #car() {
    const context = this.#context
    const unit = this.#unit * 9.5
    context.setTransform(1, 0, 0, 1, this.#size / 2, this.#size / 2)
    context.beginPath()
    context.moveTo(0, -unit * 1.25)
    context.lineTo(unit * 0.85, unit)
    context.lineTo(0, unit * 0.55)
    context.lineTo(-unit * 0.85, unit)
    context.closePath()
    context.lineJoin = 'round'
    context.lineWidth = unit * 0.62
    context.strokeStyle = INK
    context.stroke()
    context.fillStyle = PAPER
    context.fill()
  }
}
