import './card.css'
import type { Text } from '../types'
import { h, setText } from '../ui/dom'
import type { Ui } from '../ui/ui'
import type { Line } from './line'
import { placeAt, type Place } from './texts'

const WIDE = 52
const TALL = 58
const EDGE = 4
const STEPS = 72

export class Card {
  readonly element: HTMLElement
  #ui: Ui
  #line: Line
  #name = h('b', { class: 'rail-name' })
  #hint = h('span', { class: 'rail-hint' })
  #live = h('p', { class: 'sr', role: 'status', 'aria-live': 'polite' })
  #dot: SVGCircleElement
  #place: Place | null = null
  #text: Text | null = null
  #lang = ''
  #shown = false
  #mid = { x: 0, z: 0 }
  #scale = 1
  #spot = { x: 0, y: 0, z: 0 }

  constructor(ui: Ui, line: Line, stop: number) {
    this.#ui = ui
    this.#line = line
    let west = Infinity
    let east = -Infinity
    let north = Infinity
    let south = -Infinity
    for (let i = 0; i < STEPS; i++) {
      const { x, z } = line.at((i * line.long) / STEPS, this.#spot)
      west = Math.min(west, x)
      east = Math.max(east, x)
      north = Math.min(north, z)
      south = Math.max(south, z)
    }
    this.#mid = { x: (west + east) / 2, z: (north + south) / 2 }
    this.#scale = Math.min((WIDE - EDGE * 2) / (east - west), (TALL - EDGE * 2) / (south - north))
    const path = Array.from({ length: STEPS }, (_, i) => this.#dotAt((i * line.long) / STEPS).join(' ')).join('L')
    const [sx, sy] = this.#dotAt(stop)
    const map = h('span', { 'aria-hidden': 'true' })
    map.innerHTML = `<svg class="rail-map" viewBox="0 0 ${WIDE} ${TALL}"><path class="rail-loop" d="M${path}Z"/><rect class="rail-stop" x="${sx - 2.4}" y="${sy - 2.4}" width="4.8" height="4.8" rx="1"/><circle class="rail-dot" r="3.4"/></svg>`
    this.#dot = map.querySelector('circle')!
    this.element = h('div', { class: 'rail', hidden: true }, h('div', { class: 'rail-card frame', 'aria-hidden': 'true' }, map, h('div', { class: 'rail-text' }, this.#name, this.#hint)), this.#live)
    ui.element.append(this.element)
  }

  #dotAt(s: number) {
    const { x, z } = this.#line.at(s, this.#spot)
    return [+(WIDE / 2 + (x - this.#mid.x) * this.#scale).toFixed(1), +(TALL / 2 + (z - this.#mid.z) * this.#scale).toFixed(1)]
  }

  show() {
    if (this.#shown) return
    this.#shown = true
    this.#place = null
    this.element.hidden = false
    if (this.#ui.settings.reduced) return
    this.element.firstElementChild!.animate([{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0, 0, 0.2, 1)' })
  }

  hide() {
    if (!this.#shown) return
    this.#shown = false
    this.element.hidden = true
  }

  update(s: number, hint: Text | null) {
    if (!this.#shown) return
    const { t, lang } = this.#ui.locale
    const fresh = lang !== this.#lang
    this.#lang = lang
    const place = placeAt(s, this.#line.long)
    if (place !== this.#place || fresh) {
      this.#place = place
      setText(this.#name, t(place.name))
      setText(this.#live, t(place.name))
    }
    if (hint !== this.#text || fresh) {
      this.#text = hint
      setText(this.#hint, hint ? t(hint) : '')
    }
    const [x, y] = this.#dotAt(s)
    this.#dot.setAttribute('cx', String(x))
    this.#dot.setAttribute('cy', String(y))
  }

  dispose() {
    this.element.remove()
  }
}
