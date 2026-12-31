import { rest } from '../../core/rest'
import { clamp, type Device } from '../../input/mapping'
import { heading as compass } from '../../progress/places'
import { BIOMES, type Text } from '../../types'
import type { Chart } from '../chart'
import { drawing, h } from '../dom'
import { icon } from '../icons'
import { L, biomes } from '../labels'
import type { Shell } from '../shell'
import { W, winds } from '../words'
import { Cross, type Aim } from './cross'
import type { Box } from './labels'
import { ARROW, arrange, growOf, isFar, isSmall, mannerOf, type Badge, type Naming } from './layout'
import { Livings } from './livings'
import { KINDS, kindOf, legend, regionMark, type Kind, type Mark } from './marks'
import type { Fine } from './pictures'
import { TEMPLE, liftOf, riseOf, sideOf, tailed } from './pose'
import type { Route } from './search'
import { paintLine, paintSheet, type Line, type Window } from './sheet'
import { NAMES } from './sites'
import { M, tally, tidy, way } from './words'

const MAX_ZOOM = 7
const GLIDE = 11
const SNAP = 0.0006
const FADE = 320
const RELAY = 0.14
const TAP = 5
const DOUBLE = 320
const BAR = 46
const MARCH = 14
const SHEET = 0.55
const FINGER = 12
const VEILED = 0.15
const SHADE = 20
const CLEAR = 30
const CROWN = 30
const CHIP = 58
const LONG = 28
const REST = 110
const PINS = 2
const SAMPLE: Line = { points: [0.4, 0.4, 0.5, 0.5, 0.6, 0.4], first: 1, count: 3, u: 0.3, v: 0.5, tone: '#fafafa', clock: 0 }
const SETTLED = 3
const CLOSER = 4.4
const CLOSE = 2.6
const BRIEF = 0.24
const CLEARLY = 0.5
const STEPS: Record<string, readonly [x: number, y: number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] }

interface Piece {
  node: HTMLElement
  shown: boolean
}

interface Pin extends Badge, Piece {
  mark: Mark
  look: string
  name: Name | null
}

interface Name extends Naming, Piece {
  dx: number
  dy: number
  sizes: (readonly [wide: number, high: number])[]
}

const brief = (name: string) => (name.length > LONG ? name.split(/ \(|, /)[0] : name)

const under = ({ node, shown }: Piece, { clientX: x, clientY: y }: PointerEvent) => {
  const { left, right, top, bottom } = node.getBoundingClientRect()
  return shown && x > left - FINGER && x < right + FINGER && y > top - FINGER && y < bottom + FINGER
}

const show = (piece: Piece, on: boolean) => {
  if (piece.shown === on) return
  piece.shown = on
  piece.node.hidden = !on
}

export class Atlas {
  readonly node: HTMLElement
  onPick: (mark: Mark | null) => void = () => {}
  onAim: () => void = () => {}
  onGo: (mark: Mark) => void = () => {}
  onSettled: () => void = () => {}
  onDevice: (device: Device) => void = () => {}
  #shell: Shell
  #chart: Chart
  #canvas = h('canvas', { 'aria-hidden': 'true' })
  #pen = this.#canvas.getContext('2d')!
  #layer = h('div', { class: 'map-layer' })
  #frame: HTMLElement
  #card = h('div', { class: 'map-card frame', hidden: true })
  #legend: HTMLElement
  #trip = h('div', { class: 'map-trip frame', hidden: true })
  #car = h('i', { class: 'map-car', 'aria-hidden': 'true' }, h('i', { class: 'map-ping' }), h('b', null))
  #at = { u: 0, v: 0, yaw: NaN }
  #pins: Pin[] = []
  #held = new Map<string, Pin>()
  #areas: Name[]
  #regions: Pin[]
  #names: Name[] = []
  #marks: readonly Mark[] = []
  #found = 0
  #fresh = true
  #phase = 0
  #boxes: Box[] = []
  #heads: Box[] = []
  #livings: Livings
  #cross: Cross
  #lit: HTMLElement | null = null
  #device: Device | null = null
  #duel: HTMLElement | null = null
  #picked: Pin | null = null
  #wide = 0
  #high = 0
  #over = 0
  #under = 0
  #bar = BAR
  #ratio = 1
  #base = 1
  #zoom = 1
  #u = 0.5
  #v = 0.5
  #nextZoom = 1
  #nextU = 0.5
  #nextV = 0.5
  #laid = 0
  #laidU = NaN
  #laidV = NaN
  #still = 0
  #dirty = true
  #placed = false
  #moved = false
  #clock = 0
  #edition = -1
  #since = -Infinity
  #told = 0
  #print: ImageBitmap | null = null
  #older: ImageBitmap | null = null
  #fine: Fine | null = null
  #way: Float32Array | null = null
  #wayOf: Route | null = null
  #asked = false
  #loop = 0
  #watch = new ResizeObserver(() => this.#fit())
  #pointers = new Map<number, { x: number; y: number }>()

  constructor(shell: Shell) {
    this.#shell = shell
    this.#chart = shell.chart!
    const { t } = shell.locale
    this.#legend = h(
      'div',
      { class: 'map-legend', role: 'group', 'aria-label': t(M.legend) },
      ...KINDS.map((kind) => {
        const { name, icon: mark } = legend[kind]
        const button = h('button', { type: 'button', class: `map-chip is-${kind}`, 'aria-pressed': String(!this.#chart.hidden.has(kind)), 'aria-label': t(name), title: t(name) }, h('i', null, drawing(icon(mark, { size: 13, stroke: 2.6 }))), h('span', { text: t(name) }))
        button.addEventListener('click', () => {
          const on = this.#chart.hidden.has(kind)
          this.#chart.show(kind, on)
          button.setAttribute('aria-pressed', String(on))
          if (!on && this.#picked && this.#picked.kind === kind) this.pick(null)
          this.#relay()
        })
        return button
      })
    )
    this.#frame = h('div', { class: 'map-frame' }, this.#canvas, this.#layer)
    const tool = (name: 'plus' | 'minus' | 'locate', label: Text, run: () => void) => h('button', { type: 'button', class: 'tile', 'aria-label': t(label), onclick: run }, drawing(icon(name, { size: 20 })))
    this.node = h(
      'div',
      { class: 'map-stage' },
      this.#frame,
      this.#legend,
      this.#trip,
      h('div', { class: 'map-tools' }, tool('plus', L.zoomIn, () => this.#step(1.6)), tool('minus', L.zoomOut, () => this.#step(1 / 1.6)), tool('locate', L.locate, () => this.#find())),
      this.#card
    )
    this.#livings = new Livings(this.#layer, this.#chart, shell.locale, { place: (u, v) => this.#onto(u, v), names: () => this.#boxes, heads: () => this.#heads, still: () => shell.settings.reduced })
    this.#livings.onPick = (id) => this.#tap(id)
    const { view, world } = this.#chart
    const lands = BIOMES.map((id) => regionMark(id, world.biomes[id], biomes[id]))
    this.#areas = lands.map(({ id, name, biome, x, z }) => {
      const spot = NAMES[biome]
      return this.#title(id, `${t(name)}.`, 'is-biome', { badge: null, u: view.u(spot.x), v: view.v(spot.top, spot.z), heart: { u: view.u(x), v: view.v(0, z) }, from: 0, until: CLOSE, tag: { rank: 1, firm: true } })
    })
    this.#regions = this.#areas.map((name, i) => ({ id: name.tag.id, look: '', mark: lands[i], kind: 'region', rank: 0, name, node: name.node, u: name.u, v: name.v, shown: true }))
    this.#cross = new Cross(t(M.cross), {
      size: () => ({ wide: this.#wide, high: this.#high, unit: this.#base * this.#zoom, aspect: view.aspect }),
      place: (u, v) => this.#onto(u, v),
      home: () => this.#start(),
      look: (u, v, factor) => this.#go(this.#nextZoom * factor, u, v),
      nearest: (x, y, reach) => this.#nearest(x, y, reach),
      picked: () => (this.#picked ? this.#aimAt(this.#picked) : null),
      pick: (id) => {
        const pin = id ? this.#pinOf(id) : null
        this.pick(pin?.mark ?? null, !!pin)
      },
      light: (id) => this.#light(id)
    })
    this.#layer.append(this.#car, this.#cross.node)
    this.#touch()
  }

  get picked() {
    return this.#picked?.mark ?? null
  }

  async prepare() {
    for (const mark of [...this.#chart.marks]) {
      const pause = rest()
      if (pause) await pause
      this.#dress(mark)
    }
  }

  rehearse() {
    this.#sync()
    this.#fit()
    this.#phase = PINS - 1
    for (let phase = PINS; phase <= SETTLED; phase++) this.#tick(0, performance.now())
    paintLine(this.#pen, { left: 0, top: 0, across: this.#wide, tall: this.#high }, SAMPLE)
    return this.#livings.rehearse()
  }

  shelve() {
    if (this.node.isConnected) return
    this.node.remove()
    this.#canvas.width = this.#canvas.height = this.#wide = 0
  }

  open(again = false) {
    if (!again) this.#home()
    this.#sync()
    this.#fit()
    this.#room(true)
    if (!again && this.#bar > this.#high * VEILED) this.#go(1, 0.5, 0.5 + (this.#bar * this.#chart.view.aspect) / (2 * this.#base), true)
    if (this.#picked) this.#write(this.#picked.mark)
    this.#phase = again ? PINS : 0
    this.#layer.hidden = !again
    this.#watch.observe(this.#frame)
    const { pictures } = this.#chart
    pictures.show()
    this.#print = pictures.best
    this.#older = null
    this.#dirty = true
    pictures.closer.onChange = () => (this.#dirty = true)
    let before = performance.now()
    const run = (now: number) => {
      this.#loop = requestAnimationFrame(run)
      this.#tick(Math.min(0.05, (now - before) / 1000), now)
      before = now
    }
    this.#loop = requestAnimationFrame(run)
  }

  close() {
    cancelAnimationFrame(this.#loop)
    this.#watch.disconnect()
    this.#pointers.clear()
    this.#cross.rest()
    this.#chart.pictures.closer.clear()
  }

  key(code: string) {
    const cross = this.#cross
    if (cross.steering) return true
    const step = STEPS[code]
    if (step && (code.startsWith('Key') || !(cross.tapping || document.activeElement?.closest('.map-list')))) {
      cross.nudge(step[0], step[1])
      return true
    }
    switch (code) {
      case 'Equal':
      case 'NumpadAdd':
        this.#step(1.5)
        return true
      case 'Minus':
      case 'NumpadSubtract':
        this.#step(1 / 1.5)
        return true
      default:
        return false
    }
  }

  see(id: string) {
    const pin = this.#pins.find(({ mark }) => mark.place === id || mark.id === id)
    if (!pin) return
    if (this.#chart.hidden.has(pin.kind as Kind)) {
      this.#chart.show(pin.kind as Kind, true)
      this.#legend.querySelector(`.is-${pin.kind}`)?.setAttribute('aria-pressed', 'true')
    }
    this.#go(Math.max(this.#nextZoom, pin.mark.from ? CLOSER : CLOSE), pin.u, pin.v)
    this.pick(pin.mark, true)
    this.node.scrollIntoView({ block: 'nearest' })
  }

  pick(mark: Mark | null, focus = false) {
    this.#picked?.node.classList.remove('is-picked')
    this.#picked = mark ? this.#pinOf(mark.id) : null
    this.#picked?.node.classList.add('is-picked')
    this.#card.hidden = !this.#picked
    if (this.#picked) this.#seat(this.#picked)
    if (mark) this.#write(mark)
    this.#guide()
    this.#room()
    if (this.#picked) this.#keep(this.#picked)
    this.#relay()
    this.onPick(mark)
    if (focus) this.#card.querySelector<HTMLElement>('.button')?.focus({ preventScroll: true })
  }

  #tap(id: string) {
    if (this.#moved) return
    const pin = this.#pinOf(id)
    this.pick(pin && this.#picked?.mark.id !== pin.mark.id ? pin.mark : null)
  }

  fold() {
    if (!this.#picked) return false
    this.pick(null)
    return true
  }

  #pinOf(id: string): Pin | null {
    const { view, height } = this.#chart
    const same = ({ mark }: Pin) => mark.id === id
    const pin = this.#pins.find(same) ?? this.#regions.find(same)
    if (pin) return pin
    const soul = this.#chart.soulOf(id)
    if (!soul) return null
    const { x, y, z, icon, name, line, tone } = soul
    return { id, look: '', name: null, rank: 0, mark: { id, kind: 'alive', x, y, z, icon, name, line, tone, rank: 0, biome: this.#shell.spot.biome ?? 'lucas', reach: 34 }, kind: 'alive', node: this.#livings.nodeOf(soul), u: view.u(x), v: view.peek(x, Math.max(0, y), z, height), shown: true }
  }

  #aimAt(pin: Pin): Aim {
    const { x, y } = this.#onto(pin.u, pin.v)
    return { id: pin.mark.id, name: this.#shell.locale.t(pin.kind === 'unknown' ? W.unknown : pin.mark.name), x, y: y - (pin.kind === 'alive' ? 0 : this.#lift(pin)) }
  }

  #nearest(x: number, y: number, reach: number): Aim | null {
    let best: Aim | null = null
    let least = reach
    for (const pin of this.#pins) {
      if (!pin.shown) continue
      const spot = this.#onto(pin.u, pin.v)
      const away = Math.hypot(spot.x - x, spot.y - this.#lift(pin) - y)
      if (away >= least) continue
      least = away
      best = this.#aimAt(pin)
    }
    const soul = this.#livings.nearest(x, y, least)
    return soul ? { id: soul.id, name: this.#shell.locale.t(soul.soul.name), x: soul.x, y: soul.y } : best
  }

  #light(id: string | null) {
    this.#lit?.classList.remove('is-aimed')
    this.#lit = (id && this.#pinOf(id)?.node) || null
    this.#lit?.classList.add('is-aimed')
    this.#lit?.dispatchEvent(new Event('pointerenter'))
  }

  #start() {
    const unit = this.#base * this.#zoom
    const { u, v } = this.#at
    if (this.#picked) {
      const { x, y } = this.#aimAt(this.#picked)
      return { u: this.#u + (x - this.#wide / 2) / unit, v: this.#v + ((y - this.#high / 2) * this.#chart.view.aspect) / unit }
    }
    return this.#sees(u, v) ? { u, v } : { u: this.#u, v: this.#v }
  }

  #seat({ u, v }: Pin) {
    const across = this.#base * this.#nextZoom
    this.#card.dataset.side = (u - this.#nextU) * across < 0 ? 'right' : 'left'
    this.#card.dataset.end = v < this.#nextV ? 'bottom' : 'top'
  }

  #room(now = false) {
    const card = this.#card
    const tall = !card.hidden && card.offsetWidth > this.#wide * SHEET ? card.offsetHeight + SHADE : 0
    this.#over = card.dataset.end === 'top' ? tall : 0
    this.#under = tall - this.#over
    if (this.#wide) this.#go(this.#nextZoom, this.#nextU, this.#nextV, now)
  }

  #keep({ v }: Pin) {
    const tall = (this.#base * this.#nextZoom) / this.#chart.view.aspect
    const y = this.#high / 2 + (v - this.#nextV) * tall
    const away = y - clamp(y, this.#over + CLEAR, Math.max(this.#over + CLEAR, this.#high - this.#under - CLEAR))
    if (away) this.#go(this.#nextZoom, this.#nextU, this.#nextV + away / tall)
  }

  #write(mark: Mark) {
    const { t } = this.#shell.locale
    const chart = this.#chart
    const { places, goal } = chart
    const kind = kindOf(mark, places)
    const place = mark.place ? places?.get(mark.place) : null
    const region = kind === 'region'
    const followed = goal?.id === mark.id
    const line = kind === 'unknown' ? place!.hint : mark.id === 'clash' && chart.duel ? M.duel : (mark.line ?? tally(mark.request, this.#shell.portfolio))
    const arrival = kind === 'alive' || region ? null : chart.arrivalOf(mark)
    const button = (text: Text, run: () => void, look = '', ...inside: Element[]) => h('button', { type: 'button', class: `button${look}`, onclick: run }, ...inside, h('span', { text: t(text) }))
    const aim = (on: boolean) => () => {
      this.#asked = on
      chart.aim(on ? mark : null)
      this.#write(mark)
      this.#guide()
      this.onAim()
    }
    const held = this.#card.contains(document.activeElement)
    this.#card.style.setProperty('--tone', mark.tone)
    this.#card.replaceChildren(
      h('button', { type: 'button', class: 'map-card-close', 'aria-label': t(L.close), onclick: () => this.pick(null) }, drawing(icon('close', { size: 14, stroke: 2.6 }))),
      h('b', { class: 'caps', text: kind === 'unknown' ? t(W.unknown) : t(mark.name) }),
      h('p', { text: line ? t(line) : '', hidden: !line }),
      h('p', { class: 'mono', text: this.#far(mark) }),
      h(
        'div',
        { class: 'map-card-do' },
        ...(region
          ? []
          : followed
          ? [button(M.drive, () => this.#shell.close(), ' solid'), button(M.stop, aim(false))]
          : [button(M.route, aim(true), ' solid', drawing(icon('route', { size: 16, stroke: 2.4 })))]),
        (region || arrival) &&
          button(M.go, () => {
            this.onGo(mark)
            this.#shell.travel(mark.biome, arrival?.id)
          }, region ? ' solid' : ''),
        mark.request && !followed ? button(M.open, () => this.#shell.open(mark.request!)) : null
      )
    )
    if (held) this.#card.querySelector<HTMLElement>('.button')?.focus({ preventScroll: true })
  }

  #guide() {
    const { locale } = this.#shell
    const { t } = locale
    const { goal, marks } = this.#chart
    const trip = this.#trip
    trip.hidden = !goal || !!this.#picked
    if (!goal) return
    const mark = marks.find(({ id }) => id === goal.id)
    const secret = mark && kindOf(mark, this.#chart.places) === 'unknown'
    trip.style.setProperty('--tone', goal.tone)
    trip.replaceChildren(
      h('button', { type: 'button', class: 'map-trip-go', onclick: () => this.see(goal.id) }, drawing(icon('route', { size: 17, stroke: 2.4 })), h('b', { class: 'caps', text: t(secret ? W.unknown : goal.name) }), h('span', { class: 'mono', text: this.#left() })),
      h('button', { type: 'button', class: 'map-trip-stop', 'aria-label': t(M.stop), onclick: () => this.#drop() }, drawing(icon('close', { size: 14, stroke: 2.6 })))
    )
  }

  #left() {
    const { left } = this.#chart
    return left ? `${tidy(left)} m` : ''
  }

  #drop() {
    this.#chart.aim(null)
    this.#guide()
    this.onAim()
    if (this.#picked) this.#write(this.#picked.mark)
  }

  #home() {
    this.#picked?.node.classList.remove('is-picked')
    this.#picked = null
    this.#card.hidden = true
    this.#zoom = this.#nextZoom = 1
    this.#u = this.#nextU = this.#v = this.#nextV = 0.5
    this.#wayOf = null
  }

  #sync() {
    const chart = this.#chart
    const { marks, places, goal } = chart
    const found = places?.found ?? 0
    this.#edition = chart.edition
    if (marks !== this.#marks || found !== this.#found) {
      this.#marks = marks
      this.#found = found
      this.#pins = marks.map((mark) => this.#dress(mark))
      const kept = new Set(this.#pins)
      for (const pin of this.#held.values()) if (!kept.has(pin)) this.#shed(pin)
      this.#names = [...this.#areas, ...this.#pins.flatMap(({ name }) => name ?? [])]
      this.#duel = this.#held.get('clash')?.node ?? null
      this.#fresh = true
      if (this.#picked) {
        this.#picked = this.#pinOf(this.#picked.id)
        this.#picked?.node.classList.add('is-picked')
        this.#card.hidden = !this.#picked
      }
    }
    for (const { id, node } of this.#pins) node.classList.toggle('is-followed', goal?.id === id)
    this.#guide()
    this.#relay()
  }

  #dress(mark: Mark): Pin {
    const { view, places, height } = this.#chart
    const { id, rank, tip, from, until } = mark
    const kind = kindOf(mark, places)
    const label = this.#shell.locale.t(kind === 'unknown' ? W.unknown : mark.name)
    const look = `${kind} ${mark.icon} ${mark.tone} ${label}`
    const own = { mark, kind, rank, tip, from, until, u: view.u(mark.x), v: view.peek(mark.x, mark.y, mark.z, height) }
    const known = this.#held.get(id)
    if (known?.look === look) {
      if (known.name) Object.assign(known.name, { u: own.u, v: own.v })
      return Object.assign(known, own)
    }
    if (known) this.#shed(known)
    const great = id === TEMPLE ? ' is-temple' : ''
    const node = h(
      'span',
      { class: `map-pin is-${kind}${tailed(kind) ? ' has-tail' : ''}${great}`, 'aria-hidden': 'true', hidden: true, style: `--tone:${mark.tone}` },
      h('i', null, drawing(icon(kind === 'found' ? 'pin' : mark.icon, { size: Math.round(sideOf({ id, kind }) * 0.62), stroke: 2.5 })))
    )
    const pin: Pin = { id, look, node, shown: false, name: null, ...own }
    node.addEventListener('click', () => this.#tap(id))
    node.addEventListener('pointerenter', () => node.append(h('span', { class: 'tip' }, h('b', { text: label }))), { once: true })
    this.#layer.append(node)
    if (kind !== 'unknown' && kind !== 'ramp') pin.name = this.#title(id, brief(label), `is-${kind}${great}`, { badge: pin, u: pin.u, v: pin.v, ...mannerOf(pin) })
    this.#held.set(id, pin)
    return pin
  }

  #shed(pin: Pin) {
    pin.node.remove()
    pin.name?.node.remove()
    this.#held.delete(pin.id)
  }

  #title(id: string, text: string, look: string, own: Omit<Naming, 'tag'> & { tag: Pick<Naming['tag'], 'rank' | 'gap' | 'foot' | 'firm'> }): Name {
    const node = h('span', { class: `map-name ${look}`, 'aria-hidden': 'true', hidden: true, text, onclick: () => this.#tap(id) })
    this.#layer.append(node)
    return { ...own, tag: { id, x: 0, y: 0, wide: 0, high: 0, ...own.tag }, node, shown: false, dx: 0, dy: 0, sizes: [] }
  }

  #steer() {
    const { spot } = this.#shell
    const { view, height } = this.#chart
    const at = this.#at
    const u = view.u(spot.x)
    const v = view.v(Math.max(0, height(spot.x, spot.z)), spot.z)
    if (Math.abs(u - at.u) + Math.abs(v - at.v) > 0.0002) {
      at.u = u
      at.v = v
      this.#placed = false
      this.#dirty = true
    }
    if (Math.abs(spot.yaw - at.yaw) < 0.01) return
    at.yaw = spot.yaw
    const ahead = Math.atan2(-Math.cos(spot.yaw) * view.sin, -Math.sin(spot.yaw)) + Math.PI / 2
    this.#car.style.setProperty('--turn', `${ahead.toFixed(3)}rad`)
  }

  #fit() {
    const { clientWidth, clientHeight } = this.#frame
    if (!clientWidth || !clientHeight) return
    const narrow = isSmall(clientWidth)
    if (this.#livings.small !== narrow || !this.node.dataset.narrow) {
      this.node.dataset.narrow = String(narrow)
      this.#livings.small = narrow
      this.#fresh = true
    }
    const ratio = Math.min(devicePixelRatio, 2)
    const bar = Math.max(0, clientHeight - this.#legend.offsetTop)
    const same = clientWidth === this.#wide && clientHeight === this.#high && ratio === this.#ratio && bar === this.#bar
    if (same && !this.#fresh) return
    if (this.#fresh) this.#measure(Number(narrow))
    this.#fresh = false
    if (!same) {
      this.#wide = clientWidth
      this.#high = clientHeight
      this.#ratio = ratio
      this.#bar = bar
      this.#base = Math.min(clientWidth, clientHeight * this.#chart.view.aspect)
      this.#canvas.width = Math.round(clientWidth * ratio)
      this.#canvas.height = Math.round(clientHeight * ratio)
      this.#dirty = true
      this.#room(true)
    }
    this.#relay()
  }

  #measure(size: number) {
    const strange = this.#names.filter(({ sizes }) => !sizes[size])
    if (strange.length) {
      const { hidden } = this.#layer
      this.#layer.hidden = false
      for (const { node } of strange) node.hidden = false
      for (const { node, sizes } of strange) sizes[size] = [node.offsetWidth, node.offsetHeight]
      for (const { node, shown } of strange) node.hidden = !shown
      this.#layer.hidden = hidden
    }
    for (const { tag, sizes } of this.#names) [tag.wide, tag.high] = sizes[size]
  }

  #go(zoom: number, u: number, v: number, now = false) {
    const { aspect } = this.#chart.view
    this.#nextZoom = clamp(zoom, 1, MAX_ZOOM)
    const tall = (this.#base * this.#nextZoom) / aspect
    const low = this.#over
    const high = this.#high - this.#under
    const spareU = Math.max(0, 0.5 - this.#wide / (2 * this.#base * this.#nextZoom))
    const middle = tall < high - low ? (low + high) / 2 : clamp(this.#high / 2 - (v - 0.5) * tall, Math.min(high, this.#high - this.#bar) - tall / 2, low + tall / 2)
    this.#nextU = clamp(u, 0.5 - spareU, 0.5 + spareU)
    this.#nextV = 0.5 + (this.#high / 2 - middle) / tall
    if (!now && !this.#shell.settings.reduced) return
    this.#zoom = this.#nextZoom
    this.#u = this.#nextU
    this.#v = this.#nextV
    this.#dirty = true
    this.#placed = false
  }

  #zoomAt(factor: number, clientX: number, clientY: number, now = false) {
    const box = this.#frame.getBoundingClientRect()
    const px = clientX - box.left - box.width / 2
    const py = clientY - box.top - box.height / 2
    const { aspect } = this.#chart.view
    const zoom = clamp(this.#nextZoom * factor, 1, MAX_ZOOM)
    const shift = 1 / (this.#base * this.#nextZoom) - 1 / (this.#base * zoom)
    this.#go(zoom, this.#nextU + px * shift, this.#nextV + py * shift * aspect, now)
  }

  #step(factor: number) {
    if (this.#cross.on) return this.#go(this.#nextZoom * factor, this.#cross.u, this.#cross.v)
    const box = this.#frame.getBoundingClientRect()
    this.#zoomAt(factor, box.left + box.width / 2, box.top + box.height / 2)
  }

  #find() {
    this.#go(Math.max(this.#nextZoom, 3), this.#at.u, this.#at.v)
  }

  #touch() {
    const frame = this.#frame
    const pointers = this.#pointers
    let last = 0
    let lastX = 0
    let lastY = 0
    frame.addEventListener('wheel', (event) => {
      event.preventDefault()
      this.#zoomAt(Math.exp(-clamp(event.deltaY, -200, 200) * 0.0026), event.clientX, event.clientY)
    }, { passive: false })
    frame.addEventListener('pointerdown', (event) => {
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      this.#moved = false
    })
    frame.addEventListener('pointermove', (event) => {
      const point = pointers.get(event.pointerId)
      if (!point) return
      const dx = event.clientX - point.x
      const dy = event.clientY - point.y
      if (!this.#moved && Math.hypot(dx, dy) < TAP) return
      if (!this.#moved) frame.setPointerCapture(event.pointerId)
      this.#moved = true
      const [a, b] = [...pointers.values()]
      const was = b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
      point.x = event.clientX
      point.y = event.clientY
      const share = b ? 0.5 : 1
      const unit = share / (this.#base * this.#zoom)
      this.#go(this.#nextZoom, this.#nextU - dx * unit, this.#nextV - dy * unit * this.#chart.view.aspect, true)
      if (b) this.#zoomAt(Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, was), (a.x + b.x) / 2, (a.y + b.y) / 2, true)
    })
    const leave = (event: PointerEvent) => {
      if (!pointers.delete(event.pointerId) || event.type === 'pointercancel' || this.#moved) return
      if (event.target instanceof Element && event.target.closest('.map-pin, .map-soul, .map-name')) return
      const name = event.pointerType === 'touch' && this.#areas.find((area) => under(area, event))
      if (name) return this.#tap(name.tag.id)
      const near = Math.hypot(event.clientX - lastX, event.clientY - lastY) < 28
      if (near && event.timeStamp - last < DOUBLE) {
        last = 0
        this.#zoomAt(this.#nextZoom > 4.2 ? 1 / this.#nextZoom : 2, event.clientX, event.clientY)
        return
      }
      last = event.timeStamp
      lastX = event.clientX
      lastY = event.clientY
      if (this.#picked) this.pick(null)
    }
    frame.addEventListener('pointerup', leave)
    frame.addEventListener('pointercancel', leave)
  }

  #tick(dt: number, now: number) {
    const chart = this.#chart
    if (!this.#wide) return
    if (this.#shell.device !== this.#device) this.onDevice((this.#device = this.#shell.device))
    if (chart.edition !== this.#edition) {
      this.#sync()
      this.#fit()
      if (this.#picked) this.#write(this.#picked.mark)
      this.#room()
      this.#dirty = true
    }
    if (chart.route && chart.route !== this.#wayOf) this.#embrace(chart.route)
    const ease = 1 - Math.exp(-dt * GLIDE)
    const lead = Math.log(this.#nextZoom / this.#zoom)
    const gap = Math.abs(lead) + (Math.abs(this.#nextU - this.#u) + Math.abs(this.#nextV - this.#v)) * this.#zoom
    if (gap > SNAP) {
      const near = gap < 0.004
      const before = this.#zoom
      this.#zoom = near ? this.#nextZoom : this.#zoom * Math.exp(lead * ease)
      const share = near ? 1 : before === this.#nextZoom ? ease : (1 / before - 1 / this.#zoom) / (1 / before - 1 / this.#nextZoom)
      this.#u += (this.#nextU - this.#u) * share
      this.#v += (this.#nextV - this.#v) * share
      this.#dirty = true
      this.#placed = false
    }
    this.#steer()
    this.#draw(dt, now)
    if (this.#phase < SETTLED) this.#unfold()
    if (this.#phase < PINS) return
    this.#cross.update(dt)
    if (gap > SNAP || this.#pointers.size) this.#still = now + REST
    const moved = this.#laidU !== this.#u || this.#laidV !== this.#v
    if (!this.#laid || Math.abs(Math.log(this.#zoom / this.#laid)) > RELAY || (this.#zoom === this.#nextZoom && this.#laid !== this.#zoom) || (moved && now > this.#still)) this.#lay()
    if (!this.#placed) this.#spread()
    this.#livings.update(now, this.#picked?.mark.id, chart.goal?.id)
    this.#duel?.classList.toggle('is-live', chart.duel)
    this.#track(now)
  }

  #unfold() {
    this.#phase++
    if (this.#phase === PINS) this.#layer.hidden = false
    if (this.#phase === SETTLED) this.onSettled()
  }

  #draw(dt: number, now: number) {
    const { pictures, route } = this.#chart
    const { best, view } = pictures
    if (view !== this.#fine) {
      this.#fine = view
      this.#dirty = true
    }
    if (best !== this.#print) {
      this.#older = this.#print
      this.#print = best
      this.#since = now
      this.#dirty = true
    }
    const fading = now - this.#since < FADE
    const marching = route !== null && !this.#shell.settings.reduced
    if (marching) this.#clock += dt
    if (!this.#dirty && !fading && !marching) return
    this.#dirty = this.#paint(clamp((now - this.#since) / FADE, 0, 1), now)
  }

  #embrace(route: Route) {
    const { view, height } = this.#chart
    this.#wayOf = route
    this.#way = new Float32Array(route.count * 2)
    let [west, north] = [this.#at.u, this.#at.v]
    let [east, south] = [west, north]
    for (let i = 0; i < route.count; i++) {
      const x = route.points[i * 2]
      const z = route.points[i * 2 + 1]
      const u = (this.#way[i * 2] = view.u(x))
      const v = (this.#way[i * 2 + 1] = view.peek(x, Math.max(0, height(x, z)), z, height))
      west = Math.min(west, u)
      east = Math.max(east, u)
      north = Math.min(north, v)
      south = Math.max(south, v)
    }
    const under = Math.max(this.#under, this.#bar)
    const free = this.#high - this.#over - under
    const goal = this.#chart.goal && this.#pinOf(this.#chart.goal.id)
    const head = this.#trip.hidden ? 0 : CHIP
    const long = Math.max(east - west, (south - north) / view.aspect) * this.#base * this.#nextZoom
    const least = Math.min(this.#wide, free)
    const most = this.#asked && long < least * BRIEF ? clamp((this.#nextZoom * least * CLEARLY) / long, this.#nextZoom, CLOSER) : this.#nextZoom
    this.#asked = false
    let zoom = this.#nextZoom
    let top = north
    for (let pass = 0; pass < 3; pass++) {
      const unit = view.aspect / (this.#base * zoom)
      top = Math.min(north, goal ? goal.v - (this.#lift(goal, zoom) + sideOf(goal) / 2 + CROWN) * unit : north - CROWN * unit) - head * unit
      if (!pass && most === this.#nextZoom && this.#sees(west, top) && this.#sees(east, south)) return
      zoom = clamp(Math.min(this.#wide / (this.#base * (east - west + 0.02)), (free * view.aspect) / (this.#base * (south - top + 0.02))) * 0.84, 1, most)
    }
    this.#go(zoom, (west + east) / 2, (top + south) / 2 + ((under - this.#over) / 2) * (view.aspect / (this.#base * zoom)))
  }

  #sees(u: number, v: number) {
    const across = this.#base * this.#nextZoom
    const y = this.#high / 2 + ((v - this.#nextV) * across) / this.#chart.view.aspect
    const edge = this.#high * 0.04
    return Math.abs(u - this.#nextU) * across < this.#wide * 0.46 && y > this.#over + edge && y < this.#high - Math.max(this.#under, this.#bar) - edge
  }

  #relay() {
    this.#laid = 0
    this.#placed = false
  }

  #lift(pin: Badge, zoom = this.#zoom) {
    return liftOf(pin, (this.#base * zoom) / this.#chart.view.wide, this.#high, growOf(this.#wide))
  }

  #lay() {
    this.#laid = this.#zoom
    this.#laidU = this.#u
    this.#laidV = this.#v
    this.node.dataset.far = String(isFar(this.#zoom))
    const { view, hidden, goal } = this.#chart
    const sight = { base: this.#base, zoom: this.#zoom, u: this.#u, v: this.#v, wide: this.#wide, high: this.#high, bar: this.#bar }
    const { kept, shifts } = arrange(view, sight, this.#pins, this.#names, { hidden, chosen: [this.#picked?.id, goal?.id], car: this.#at })
    for (const pin of this.#pins) show(pin, kept.has(pin.id))
    this.#boxes = []
    for (const name of this.#names) {
      const { id, wide, high } = name.tag
      const shift = shifts.get(id)
      show(name, shift !== undefined)
      this.#held.get(id)?.node.classList.toggle('is-named', name.shown)
      if (!shift) continue
      Object.assign(name, shift)
      this.#boxes.push({ x: 0, y: 0, wide, high })
    }
    this.#boxes.push({ x: 0, y: 0, wide: ARROW, high: ARROW })
    const grow = growOf(this.#wide)
    this.#heads = this.#pins.filter(({ shown }) => shown).map((pin) => ({ x: 0, y: 0, wide: sideOf(pin) * grow, high: sideOf(pin) * grow }))
    this.#placed = false
  }

  #onto(u: number, v: number) {
    const across = this.#base * this.#zoom
    return { x: this.#wide / 2 + (u - this.#u) * across, y: this.#high / 2 + ((v - this.#v) * across) / this.#chart.view.aspect }
  }

  #spread() {
    this.#placed = true
    const unit = (this.#base * this.#zoom) / this.#chart.view.wide
    let i = 0
    for (const pin of this.#pins) {
      if (!pin.shown) continue
      const { x, y } = this.#onto(pin.u, pin.v)
      pin.node.style.translate = `${x.toFixed(1)}px ${(y - riseOf(pin, unit, this.#high)).toFixed(1)}px`
      const head = this.#heads[i++]
      head.x = x
      head.y = y - this.#lift(pin)
    }
    i = 0
    for (const { node, badge, shown, u, v, dx, dy } of this.#names) {
      if (!shown) continue
      const spot = this.#onto(u, v)
      const box = this.#boxes[i++]
      box.x = spot.x + dx
      box.y = spot.y + dy - (badge ? this.#lift(badge) : 0)
      node.style.transform = `translate(${box.x.toFixed(1)}px,${box.y.toFixed(1)}px) translate(-50%,-50%)`
    }
    const { x, y } = this.#onto(this.#at.u, this.#at.v)
    const last = this.#boxes[i]
    if (last) Object.assign(last, { x, y })
    this.#car.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`
  }

  #track(now: number) {
    const pin = this.#picked
    const soul = pin && pin.kind === 'alive' && this.#chart.soulOf(pin.mark.id)
    if (!soul) return
    if (!soul.on) return this.pick(null)
    Object.assign(pin.mark, { x: soul.x, y: soul.y, z: soul.z })
    if (now < this.#told) return
    this.#told = now + 500
    const text = this.#far(pin.mark)
    const spot = this.#card.querySelector('p.mono')
    if (spot && spot.textContent !== text) spot.textContent = text
  }

  #far(mark: Mark) {
    const { locale, spot } = this.#shell
    const { t } = locale
    const { goal, left, places } = this.#chart
    const [dx, dz] = [mark.x - spot.x, mark.z - spot.z]
    const far = `${tidy(Math.hypot(dx, dz), kindOf(mark, places) === 'unknown')} m ${t(winds[compass(dx, dz)])}`
    return goal?.id === mark.id && left ? `${far}, ${t(way(tidy(left)))}` : far
  }

  #paint(share: number, now: number) {
    const pen = this.#pen
    const { pictures, view, route, goal } = this.#chart
    const across = this.#base * this.#zoom
    const tall = across / view.aspect
    const sheet: Window = { left: this.#wide / 2 - this.#u * across, top: this.#high / 2 - this.#v * tall, across, tall, wide: this.#wide, high: this.#high, ratio: this.#ratio }
    const fading = paintSheet(pen, sheet, { under: this.#older, best: this.#print, share, fine: this.#fine, closer: pictures.closer }, now)
    if (!route || route.count < 2 || this.#wayOf !== route) return fading
    paintLine(pen, sheet, { points: this.#way!, first: route.first, count: route.count, u: this.#at.u, v: this.#at.v, tone: goal?.tone ?? '#fafafa', clock: this.#clock * MARCH })
    return fading
  }
}
