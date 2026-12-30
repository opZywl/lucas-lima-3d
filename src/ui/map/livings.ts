import type { Chart, Soul } from '../chart'
import { drawing, h } from '../dom'
import type { Locale } from '../i18n'
import { LOOKS, figure, turning, type Look } from './figures'
import { overlap, type Box } from './labels'

interface Living {
  id: string
  soul: Soul
  node: HTMLElement
  body: HTMLElement
  name: HTMLElement | null
  x: number
  y: number
  yaw: number
  shown: boolean
  told: boolean
  side: number
}

export interface Lens {
  place(u: number, v: number): { x: number; y: number }
  names(): readonly Box[]
  heads(): readonly Box[]
  still(): boolean
}

const NEAR = 0.42
const APART = 0.54
const BOB = 1.7
const TELLS = 'breu'
const LABEL = { letter: 8, high: 15 }
const BEATS: Partial<Record<Look, number>> = { cub: 0.34, dragon: 0.62, shade: 0.8 }

const SAMPLE = { tone: '#fafafa', size: 26, step: 40 }

const css = (x: number, y: number) => `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`

const dressed = ({ look, tone, size, order }: Pick<Soul, 'look' | 'tone' | 'size' | 'order'>, title: string | null) => {
  const body = h('i', null, drawing(figure(look, tone, size)))
  const name = title === null ? null : h('span', { class: 'map-name is-soul', text: title })
  const node = h('span', { class: `map-soul is-${look}`, 'aria-hidden': 'true', style: `--tone:${tone};--side:${size}px;--beat:${BEATS[look] ?? 0.7}s;--wait:${(-order * 0.37).toFixed(2)}s` }, body, name)
  return { node, body, name }
}

export class Livings {
  onPick: (id: string) => void = () => {}
  small = false
  readonly #layer: HTMLElement
  readonly #chart: Chart
  readonly #locale: Locale
  readonly #lens: Lens
  readonly #all = new Map<string, Living>()
  readonly #crew: Living[] = []
  readonly #label = { x: 0, y: 0, wide: 0, high: LABEL.high }

  constructor(layer: HTMLElement, chart: Chart, locale: Locale, lens: Lens) {
    this.#layer = layer
    this.#chart = chart
    this.#locale = locale
    this.#lens = lens
  }

  nodeOf(soul: Soul) {
    return this.#find(soul).node
  }

  nearest(x: number, y: number, reach: number): Readonly<Living> | null {
    let best: Living | null = null
    let least = reach
    for (const one of this.#crew) {
      const away = one.shown ? Math.hypot(one.x - x, one.y - y) : Infinity
      if (away >= least) continue
      least = away
      best = one
    }
    return best
  }

  rehearse() {
    const { tone, size, step } = SAMPLE
    const nodes = LOOKS.map((look, order) => {
      const { node } = dressed({ look, tone, size, order }, look)
      node.style.transform = css(step * (order + 1), step)
      return node
    })
    this.#layer.append(...nodes)
    return () => nodes.forEach((node) => node.remove())
  }

  update(now: number, ...kept: (string | undefined)[]) {
    const { souls, view, hidden, height } = this.#chart
    const still = this.#lens.still()
    const { small } = this
    const off = hidden.has('alive')
    for (const soul of souls) if (soul.on && !off) this.#find(soul)
    const crew = this.#crew
    for (let i = 0; i < crew.length; i++) {
      const one = crew[i]
      const { soul, node } = one
      const on = soul.on && !off
      const spot = this.#lens.place(view.u(soul.x), view.peek(soul.x, Math.max(0, soul.y), soul.z, height))
      one.x = spot.x
      one.y = spot.y
      let shown = on
      if (on && !kept.includes(one.id)) {
        for (let j = 0; j < i && shown; j++) {
          const other = crew[j]
          if (!other.shown) continue
          const reach = ((soul.size + other.soul.size) / 2) * (small ? 0.82 : 1) * (one.shown ? NEAR : APART)
          shown = (other.x - one.x) ** 2 + (other.y - one.y) ** 2 > reach * reach
        }
      }
      if (shown !== one.shown || node.hidden === shown) {
        one.shown = shown
        node.hidden = !shown
      }
      if (!shown) continue
      const bob = still ? 0 : Math.sin(now / 420 + soul.order * 2.1 + soul.size) * BOB
      node.style.transform = css(one.x, one.y + bob)
      this.#turn(one)
      if (one.name) this.#tell(one)
    }
  }

  #turn(one: Living) {
    const { soul, body } = one
    if (Math.abs(soul.yaw - one.yaw) < 0.03) return
    one.yaw = soul.yaw
    if (turning(soul.look)) body.style.rotate = `${(Math.atan2(-Math.cos(soul.yaw) * this.#chart.view.sin, -Math.sin(soul.yaw)) + Math.PI / 2).toFixed(2)}rad`
    else if (soul.look === 'ship') body.style.scale = Math.sin(soul.yaw) > 0 ? '-1 1' : '1 1'
  }

  #tell(one: Living) {
    const name = one.name!
    this.#label.wide = name.textContent!.length * LABEL.letter
    const side = this.#fits(one, one.side) ? one.side : this.#fits(one, -one.side) ? -one.side : 0
    if (side && side !== one.side) {
      one.side = side
      name.classList.toggle('is-over', side < 0)
    }
    if (!!side !== one.told) {
      one.told = !!side
      name.style.opacity = side ? '1' : '0'
    }
  }

  #fits({ x, y, soul }: Living, side: number) {
    const label = this.#label
    label.x = x
    label.y = y + side * (soul.size / 2 + label.high / 2)
    for (const box of this.#lens.names()) if (overlap(label, box) > 0) return false
    for (const box of this.#lens.heads()) if (overlap(label, box) > 0) return false
    return true
  }

  #find(soul: Soul): Living {
    const known = this.#all.get(soul.id)
    if (known) return known
    const title = this.#locale.t(soul.name)
    const { node, body, name } = dressed(soul, soul.kin === TELLS ? title : null)
    node.addEventListener('pointerenter', () => node.append(h('span', { class: 'tip' }, h('b', { text: title }))), { once: true })
    const id = `soul:${soul.id}`
    node.addEventListener('click', () => this.onPick(id))
    const one: Living = { id, soul, node, body, name, x: 0, y: 0, yaw: NaN, shown: false, told: true, side: 1 }
    node.hidden = true
    this.#all.set(soul.id, one)
    this.#layer.append(node)
    this.#crew.push(one)
    this.#crew.sort((a, b) => a.soul.rank - b.soul.rank)
    return one
  }
}
