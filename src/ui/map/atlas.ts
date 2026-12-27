import { clamp } from '../../input/mapping'
import { heading as compass } from '../../progress/places'
import { BIOMES, type Text } from '../../types'
import type { Chart, Soul } from '../chart'
import { drawing, h } from '../dom'
import { icon } from '../icons'
import { L, biomes, count } from '../labels'
import type { Shell } from '../shell'
import { W, winds } from '../words'
import { settle, thin, type Box, type Icon, type Tag } from './labels'
import { KINDS, kindOf, legend, type Kind, type Mark } from './marks'
import { DEEP_SEA } from './pictures'
import type { Route } from './search'
import { CRESTS, NAMES } from './sites'
import { M, way } from './words'

const MAX_ZOOM = 7
const GLIDE = 11
const SNAP = 0.0006
const FADE = 320
const RELAY = 0.14
const TAP = 5
const DOUBLE = 320
const DASH = [11, 9]
const BARE = 2.6
const AFAR = 1.6
const SMALL = 620
const BAR = 46
const MARCH = 14
const SHEET = 0.7
const SHADE = 20
const CLEAR = 30
const BADGE = 44
const ARROW = 26
const LONG = 28
const SIZES: Record<Kind | 'crest', number> = { crest: 28, project: 24, contact: 24, found: 20, unknown: 16, balloon: 21, ramp: 18, alive: 24 }

const near = (meters: number) => Math.max(5, Math.round(meters / 5) * 5)

interface Pin {
  mark: Mark
  kind: Kind | 'crest'
  node: HTMLElement
  u: number
  v: number
  shown: boolean
}

interface Name {
  tag: Tag
  node: HTMLElement
  u: number
  v: number
  from: number
  until: number
  kind: Kind | null
  shown: boolean
  dx: number
  dy: number
}

const brief = (name: string) => (name.length > LONG ? name.split(/ \(|, /)[0] : name)

export class Atlas {
  readonly node: HTMLElement
  onPick: (mark: Mark | null) => void = () => {}
  #shell: Shell
  #chart: Chart
  #canvas = h('canvas', { 'aria-hidden': 'true' })
  #pen = this.#canvas.getContext('2d')!
  #layer = h('div', { class: 'map-layer' })
  #frame: HTMLElement
  #card = h('div', { class: 'map-card frame', hidden: true })
  #legend: HTMLElement
  #car = h('i', { class: 'map-car', 'aria-hidden': 'true' })
  #pins: Pin[] = []
  #nodes = new Map<string, HTMLElement>()
  #names: Name[] = []
  #souls = new Map<string, HTMLElement>()
  #picked: Pin | null = null
  #wide = 0
  #high = 0
  #over = 0
  #under = 0
  #ratio = 1
  #base = 1
  #zoom = 1
  #u = 0.5
  #v = 0.5
  #nextZoom = 1
  #nextU = 0.5
  #nextV = 0.5
  #laid = 0
  #dirty = true
  #placed = false
  #moved = false
  #clock = 0
  #edition = -1
  #since = 0
  #told = 0
  #pictured = false
  #way: Float32Array | null = null
  #wayOf: Route | null = null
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
      h('div', { class: 'map-tools' }, tool('plus', L.zoomIn, () => this.#step(1.6)), tool('minus', L.zoomOut, () => this.#step(1 / 1.6)), tool('locate', L.locate, () => this.#find())),
      this.#card
    )
    this.#build()
    this.#touch()
  }

  open() {
    this.#fit()
    this.#watch.observe(this.#frame)
    void this.#chart.pictures.load('view')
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
  }

  key(code: string) {
    const pan = 70 / (this.#base * this.#zoom)
    switch (code) {
      case 'Equal':
      case 'NumpadAdd':
        this.#step(1.5)
        return true
      case 'Minus':
      case 'NumpadSubtract':
        this.#step(1 / 1.5)
        return true
      case 'KeyW':
        this.#go(this.#nextZoom, this.#nextU, this.#nextV - pan * this.#chart.view.aspect)
        return true
      case 'KeyS':
        this.#go(this.#nextZoom, this.#nextU, this.#nextV + pan * this.#chart.view.aspect)
        return true
      case 'KeyA':
        this.#go(this.#nextZoom, this.#nextU - pan, this.#nextV)
        return true
      case 'KeyD':
        this.#go(this.#nextZoom, this.#nextU + pan, this.#nextV)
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
    this.#go(Math.max(this.#nextZoom, 2.4), pin.u, pin.v)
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
    this.#room()
    if (this.#picked) this.#keep(this.#picked)
    this.#relay()
    this.onPick(mark)
    if (focus) this.#card.querySelector<HTMLElement>('.button')?.focus({ preventScroll: true })
  }

  #pinOf(id: string): Pin | null {
    const { view } = this.#chart
    const pin = this.#pins.find(({ mark }) => mark.id === id)
    if (pin) return pin
    const soul = this.#chart.soulOf(id)
    const node = soul && this.#nodeOf(soul)
    if (!soul || !node) return null
    const { x, y, z, icon, name, line, tone } = soul
    return { mark: { id, kind: 'alive', x, y, z, icon, name, line, tone, rank: 0, biome: this.#shell.spot.biome ?? 'lucas', reach: 34 }, kind: 'alive', node, u: view.u(x), v: view.v(Math.max(0, y), z), shown: true }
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
    const followed = goal?.id === mark.id
    const line = kind === 'unknown' ? place!.hint : (mark.line ?? this.#lineOf(mark))
    const arrival = kind === 'alive' ? null : chart.arrivalOf(mark)
    const button = (text: Text, run: () => void, look = '', ...inside: Element[]) => h('button', { type: 'button', class: `button${look}`, onclick: run }, ...inside, h('span', { text: t(text) }))
    const aim = (on: boolean) => () => {
      chart.aim(on ? mark : null)
      this.#write(mark)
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
        ...(followed
          ? [button(M.drive, () => this.#shell.close(), ' solid'), button(M.stop, aim(false))]
          : [button(M.route, aim(true), ' solid', drawing(icon('route', { size: 16, stroke: 2.4 })))]),
        arrival && button(M.go, () => this.#shell.travel(mark.biome, arrival.id)),
        mark.request && !followed ? button(M.open, () => this.#shell.open(mark.request!)) : null
      )
    )
    if (held) this.#card.querySelector<HTMLElement>('.button')?.focus({ preventScroll: true })
  }

  #lineOf({ request }: Mark): Text | null {
    const { portfolio } = this.#shell
    switch (request?.kind) {
      case 'projects':
        return count.projects(portfolio.projects.length)
      case 'socials':
        return count.links(portfolio.socials.length)
      case 'jobs':
        return count.jobs(portfolio.jobs.length)
      case 'certificates':
        return count.certificates(portfolio.certificates.length)
      case 'downloads':
        return count.downloads(portfolio.downloads.length)
      case 'stack':
        return count.tools(portfolio.stack.reduce((sum, group) => sum + group.items.length, 0))
      default:
        return null
    }
  }

  #build() {
    const { locale, spot } = this.#shell
    const { t } = locale
    const chart = this.#chart
    const { view, places, height } = chart
    this.#edition = chart.edition
    const chosen = this.#picked?.mark.id
    this.#layer.replaceChildren()
    this.#souls.clear()
    this.#pins = chart.marks.map((mark) => {
      const kind = kindOf(mark, places)
      const label = kind === 'unknown' ? W.unknown : mark.name
      const node = h(
        'span',
        { class: `map-pin is-${kind}${mark.id === 'sanctuary' ? ' is-temple' : ''}${chart.goal?.id === mark.id ? ' is-followed' : ''}`, 'aria-hidden': 'true', style: `--tone:${mark.tone}` },
        h('i', null, drawing(icon(kind === 'found' ? 'pin' : mark.icon, { size: Math.round((mark.id === 'sanctuary' ? 46 : SIZES[kind]) * 0.62), stroke: 2.5 }))),
        h('span', { class: 'tip' }, h('b', { text: t(label) }))
      )
      const pin: Pin = { mark, kind, node, u: view.u(mark.x), v: view.v(mark.y, mark.z), shown: true }
      node.addEventListener('click', () => !this.#moved && this.pick(this.#picked?.mark === mark ? null : mark))
      this.#layer.append(node)
      return pin
    })
    this.#nodes = new Map(this.#pins.map(({ mark, node }) => [mark.id, node]))
    this.#names = [
      ...BIOMES.map((id) => ({ id: `biome:${id}`, text: `${t(biomes[id].name)}.`, x: NAMES[id].x, y: NAMES[id].top, z: NAMES[id].z, rank: 1, from: 0, until: 2.6, gap: 0, kind: null, look: 'is-biome' })),
      ...this.#pins.filter(({ kind }) => kind !== 'unknown' && kind !== 'ramp').map(({ mark, kind }) => ({ id: mark.id, text: brief(t(mark.name)), x: mark.x, y: mark.y, z: mark.z, rank: kind === 'crest' ? (mark.rank ? 3 : 0) : 10 + mark.rank, from: kind === 'crest' ? 0 : kind === 'project' || kind === 'contact' ? 1.7 : 2.6, until: Infinity, gap: (kind === 'crest' && !mark.rank ? 46 : SIZES[kind]) / 2 + 3, kind: kind === 'crest' ? null : kind, look: `is-${kind}${mark.id === 'sanctuary' ? ' is-temple' : ''}` }))
    ].map(({ id, text, x, y, z, rank, from, until, gap, kind, look }) => {
      const node = h('span', { class: `map-name ${look}`, 'aria-hidden': 'true', text })
      this.#layer.append(node)
      return { tag: { id, x: 0, y: 0, wide: 0, high: 0, rank, gap, firm: rank < 4 }, node, u: view.u(x), v: view.v(y, z), from, until, kind, shown: false, dx: 0, dy: 0 }
    })
    const ahead = Math.atan2(-Math.cos(spot.yaw) * view.sin, -Math.sin(spot.yaw)) + Math.PI / 2
    this.#car.style.setProperty('--turn', `${ahead.toFixed(3)}rad`)
    this.#car.dataset.u = String(view.u(spot.x))
    this.#car.dataset.v = String(view.v(Math.max(0, height(spot.x, spot.z)), spot.z))
    this.#layer.append(this.#car)
    this.#picked = chosen ? this.#pinOf(chosen) : null
    this.#card.hidden = !this.#picked
    this.#picked?.node.classList.add('is-picked')
    this.#laid = 0
    this.#placed = false
  }

  #fit() {
    const { clientWidth, clientHeight } = this.#frame
    if (!clientWidth || !clientHeight) return
    this.#wide = clientWidth
    this.#high = clientHeight
    this.#ratio = Math.min(devicePixelRatio, 2)
    this.#base = Math.min(clientWidth, clientHeight * this.#chart.view.aspect)
    this.#canvas.width = Math.round(clientWidth * this.#ratio)
    this.#canvas.height = Math.round(clientHeight * this.#ratio)
    for (const { node } of this.#names) node.hidden = false
    for (const { tag, node } of this.#names) {
      tag.wide = node.offsetWidth
      tag.high = node.offsetHeight
    }
    this.node.dataset.narrow = String(clientWidth < SMALL)
    this.#room(true)
    this.#relay()
  }

  #go(zoom: number, u: number, v: number, now = false) {
    const { aspect } = this.#chart.view
    this.#nextZoom = clamp(zoom, 1, MAX_ZOOM)
    const tall = (this.#base * this.#nextZoom) / aspect
    const low = this.#over
    const high = this.#high - this.#under
    const spareU = Math.max(0, 0.5 - this.#wide / (2 * this.#base * this.#nextZoom))
    const middle = tall < high - low ? (low + high) / 2 : clamp(this.#high / 2 - (v - 0.5) * tall, high - tall / 2, low + tall / 2)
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
    const box = this.#frame.getBoundingClientRect()
    this.#zoomAt(factor, box.left + box.width / 2, box.top + box.height / 2)
  }

  #find() {
    this.#go(Math.max(this.#nextZoom, 3), Number(this.#car.dataset.u), Number(this.#car.dataset.v))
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
      if (event.target instanceof Element && event.target.closest('.map-pin, .map-soul')) return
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
    if (chart.edition !== this.#edition) {
      this.#build()
      this.#fit()
      if (this.#picked) this.#write(this.#picked.mark)
      this.#room()
      if (chart.route && chart.route !== this.#wayOf) this.#embrace(chart.route)
      this.#dirty = true
    }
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
    if (!this.#laid || Math.abs(Math.log(this.#zoom / this.#laid)) > RELAY || (this.#zoom === this.#nextZoom && this.#laid !== this.#zoom)) this.#lay()
    if (!this.#placed) this.#spread()
    this.#live(now)
    this.#track(now)
    const { view } = chart.pictures
    if (view && !this.#pictured) {
      this.#pictured = true
      this.#since = now
    }
    const fading = this.#pictured && now - this.#since < FADE
    const marching = chart.route !== null && !this.#shell.settings.reduced
    if (marching) this.#clock += dt
    if (this.#dirty || fading || marching) this.#paint(this.#pictured ? clamp((now - this.#since) / FADE, 0, 1) : 0)
    this.#dirty = false
  }

  #embrace(route: Route) {
    const { view, height } = this.#chart
    this.#wayOf = route
    this.#way = new Float32Array(route.count * 2)
    let [west, north] = [Number(this.#car.dataset.u), Number(this.#car.dataset.v)]
    let [east, south] = [west, north]
    for (let i = 0; i < route.count; i++) {
      const x = route.points[i * 2]
      const z = route.points[i * 2 + 1]
      const u = (this.#way[i * 2] = view.u(x))
      const v = (this.#way[i * 2 + 1] = view.v(Math.max(0, height(x, z)), z))
      west = Math.min(west, u)
      east = Math.max(east, u)
      north = Math.min(north, v)
      south = Math.max(south, v)
    }
    const free = this.#high - this.#over - this.#under
    north -= (BADGE * view.aspect) / (this.#base * this.#nextZoom)
    if (this.#sees(west, north) && this.#sees(east, south)) return
    const zoom = clamp(Math.min(this.#wide / (this.#base * (east - west + 0.02)), (free * view.aspect) / (this.#base * (south - north + 0.02))) * 0.78, 1, this.#nextZoom)
    this.#go(zoom, (west + east) / 2, (north + south) / 2 + ((this.#under - this.#over) / 2) * (view.aspect / (this.#base * zoom)))
  }

  #sees(u: number, v: number) {
    const across = this.#base * this.#nextZoom
    const y = this.#high / 2 + ((v - this.#nextV) * across) / this.#chart.view.aspect
    const edge = this.#high * 0.04
    return Math.abs(u - this.#nextU) * across < this.#wide * 0.46 && y > this.#over + edge && y < this.#high - this.#under - edge
  }

  #relay() {
    this.#laid = 0
    this.#placed = false
  }

  #sizeOf(kind: Kind | 'crest') {
    return SIZES[kind] * (this.#wide < SMALL ? 0.84 : 1)
  }

  #lay() {
    this.#laid = this.#zoom
    this.node.dataset.far = String(this.#zoom < AFAR)
    const chart = this.#chart
    const { aspect } = chart.view
    const across = this.#base * this.#zoom
    const at = (u: number, v: number) => ({ x: u * across, y: (v * across) / aspect })
    const goal = chart.goal?.id
    const open = this.#pins.filter(({ mark, kind }) => {
      const kept = mark === this.#picked?.mark || mark.id === goal
      if (kept || kind === 'crest') return true
      return !chart.hidden.has(kind) && this.#zoom >= (mark.from ?? 0) && this.#zoom < (mark.until ?? Infinity)
    })
    const tight = this.#wide < SMALL && this.#zoom < AFAR
    const icons = open.map(({ mark, kind, u, v }): Icon => {
      const size = this.#sizeOf(kind) * (tight && kind === 'unknown' ? 1.7 : 1)
      return { id: mark.id, ...at(u, v), wide: size, high: size, rank: mark === this.#picked?.mark || mark.id === goal ? -1 : mark.rank - (kind === 'found' ? 2.5 : 0) }
    })
    const kept = thin(icons, 0.34)
    for (const pin of this.#pins) {
      pin.shown = kept.has(pin.mark.id)
      pin.node.hidden = !pin.shown
    }
    const unit = across / chart.view.wide
    const things = CRESTS.map(({ x, z, wide, up, down }): Box => {
      const spot = at(chart.view.u(x), chart.view.v(0, z))
      return { x: spot.x, y: spot.y + ((down - up) / 2) * unit, wide: wide * unit, high: (up + down) * unit, weight: BARE }
    })
    const car = { ...at(Number(this.#car.dataset.u), Number(this.#car.dataset.v)), wide: ARROW, high: ARROW }
    const blocks: Box[] = [...icons.filter(({ id }) => kept.has(id)), car, ...things]
    const tags = this.#names.filter(({ tag, from, until, kind }) => {
      const picked = tag.id === this.#picked?.mark.id || tag.id === goal
      if (tag.id.startsWith('biome')) return this.#zoom < until
      if (tight && kind === null && tag.rank > 0 && !picked) return false
      return kept.has(tag.id) && (picked || (this.#zoom >= from && (!kind || !chart.hidden.has(kind))))
    })
    const sized = tags.map(({ tag, u, v }) => ({ ...tag, ...at(u, v), rank: tag.id === this.#picked?.mark.id || tag.id === goal ? 0.5 : tag.rank }))
    const spots = settle(sized, blocks, this.#zoom < 1.04 ? { wide: across, high: Math.min(across / aspect, across / aspect / 2 + this.#high / 2 - BAR) } : undefined)
    for (const name of this.#names) {
      const spot = spots.get(name.tag.id)
      name.shown = spot !== undefined
      name.node.hidden = !name.shown
      this.#nodes.get(name.tag.id)?.classList.toggle('is-named', name.shown)
      if (!spot) continue
      const home = at(name.u, name.v)
      name.dx = spot.x - home.x
      name.dy = spot.y - home.y
    }
    this.#placed = false
  }

  #spot(u: number, v: number, dx = 0, dy = 0) {
    const across = this.#base * this.#zoom
    const x = this.#wide / 2 + (u - this.#u) * across + dx
    const y = this.#high / 2 + ((v - this.#v) * across) / this.#chart.view.aspect + dy
    return `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`
  }

  #spread() {
    this.#placed = true
    for (const { node, shown, u, v } of this.#pins) if (shown) node.style.transform = this.#spot(u, v)
    for (const { node, shown, u, v, dx, dy } of this.#names) if (shown) node.style.transform = `${this.#spot(u, v, dx, dy)} translate(-50%,-50%)`
    this.#car.style.transform = this.#spot(Number(this.#car.dataset.u), Number(this.#car.dataset.v))
  }

  #live(now: number) {
    const { souls, view, hidden } = this.#chart
    const off = hidden.has('alive')
    for (const soul of souls) {
      const on = soul.on && !off
      const node = on ? this.#nodeOf(soul) : this.#souls.get(soul.id)
      if (!node) continue
      if (node.hidden === on) node.hidden = !on
      if (!on) continue
      const bob = this.#shell.settings.reduced ? 0 : Math.sin(now / 420 + soul.x) * 1.6
      node.style.transform = this.#spot(view.u(soul.x), view.v(Math.max(0, soul.y), soul.z), 0, bob)
    }
  }

  #nodeOf(soul: Soul) {
    const known = this.#souls.get(soul.id)
    if (known) return known
    const node = h('span', { class: 'map-soul', 'aria-hidden': 'true', style: `--tone:${soul.tone}` }, h('i', null, drawing(icon(soul.icon, { size: 14, stroke: 2.6 }))), h('span', { class: 'tip' }, h('b', { text: this.#shell.locale.t(soul.name) })))
    node.addEventListener('click', () => {
      if (this.#moved) return
      const pin = this.#pinOf(`soul:${soul.id}`)
      this.pick(pin && this.#picked?.mark.id !== pin.mark.id ? pin.mark : null)
    })
    this.#souls.set(soul.id, node)
    this.#layer.append(node)
    return node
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
    const { goal, route } = this.#chart
    const [dx, dz] = [mark.x - spot.x, mark.z - spot.z]
    const far = `${near(Math.hypot(dx, dz))} m ${t(winds[compass(dx, dz)])}`
    return goal?.id === mark.id && route ? `${far}, ${t(way(near(route.length)))}` : far
  }

  #paint(share: number) {
    const pen = this.#pen
    const { pictures, view, route, goal } = this.#chart
    const across = this.#base * this.#zoom
    const tall = across / view.aspect
    const left = this.#wide / 2 - this.#u * across
    const top = this.#high / 2 - this.#v * tall
    pen.setTransform(this.#ratio, 0, 0, this.#ratio, 0, 0)
    pen.globalAlpha = 1
    pen.fillStyle = DEEP_SEA
    pen.fillRect(0, 0, this.#wide, this.#high)
    pen.imageSmoothingEnabled = true
    pen.imageSmoothingQuality = 'high'
    if (share < 1 && pictures.preview.complete && pictures.preview.naturalWidth) pen.drawImage(pictures.preview, left, top, across, tall)
    if (pictures.view && share > 0) {
      pen.globalAlpha = share
      pen.drawImage(pictures.view, left, top, across, tall)
      pen.globalAlpha = 1
    }
    if (!route || route.count < 2) return
    if (this.#wayOf !== route) this.#embrace(route)
    const line = this.#way!
    pen.beginPath()
    pen.moveTo(left + Number(this.#car.dataset.u) * across, top + Number(this.#car.dataset.v) * tall)
    for (let i = route.first; i < route.count; i++) pen.lineTo(left + line[i * 2] * across, top + line[i * 2 + 1] * tall)
    pen.lineCap = pen.lineJoin = 'round'
    pen.setLineDash(DASH)
    pen.lineDashOffset = -this.#clock * MARCH
    pen.lineWidth = 7.5
    pen.strokeStyle = '#110f10'
    pen.stroke()
    pen.lineWidth = 3.8
    pen.strokeStyle = goal?.tone ?? '#fafafa'
    pen.stroke()
    pen.setLineDash([])
  }
}
