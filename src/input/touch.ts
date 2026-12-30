import './touch.css'
import type { Lang } from '../types'
import { drawing, h } from '../ui/dom'
import { icon, type IconName } from '../ui/icons'
import { Locale } from '../ui/i18n'
import { L } from '../ui/labels'
import { clamp, createDrive, fromTouch, pulled, type Action, type Corners, type Drive } from './mapping'
import { mark } from './marks'
import { Taps } from './taps'

const REACH = 56
const BLEED = 12
const LINGER = 420
const BUTTONS = 'button, .note'

interface Finger {
  gas: boolean
  brake: boolean
}

export class TouchControls {
  readonly element: HTMLElement
  readonly drive: Drive = createDrive()
  onAction: (action: Action) => void = () => {}
  onUse: () => void = () => {}
  #locale: Locale
  #zone: HTMLElement
  #base: HTMLElement
  #knob: HTMLElement
  #gas: HTMLElement
  #brake: HTMLElement
  #boost: HTMLElement
  #hop: HTMLElement
  #drift: HTMLElement
  #thumb = -1
  #center = 0
  #offset = 0
  #fingers = new Map<number, Finger>()
  #boosting = false
  #hopping = false
  #corners: Corners | null = null
  #drifting = false
  #gasAt = -Infinity
  #carry = false

  constructor(lang: Lang) {
    this.#locale = new Locale(lang)
    this.#knob = h('i', { class: 'touch-knob' })
    this.#base = h('div', { class: 'touch-base' }, drawing(icon('before', { size: 20 })), this.#knob, drawing(icon('after', { size: 20 })))
    this.#zone = this.#locale.bind(h('div', { class: 'touch-steer', role: 'img' }, this.#base), L.steer, 'aria-label')
    this.#brake = this.#pedal('down', 'touch-brake', L.brake)
    this.#gas = this.#pedal('up', 'touch-gas', L.throttle)
    const pedals = h('div', { class: 'touch-pedals' }, this.#brake, this.#gas)
    this.#boost = this.#named(icon('boost', { size: 28, stroke: 2.4 }), L.boost, L.hintBoost)
    this.#hop = this.#named(mark('hop', 28, 2.4), L.hop, L.hintHop)
    this.#drift = this.#named(mark('drift', 28, 2.4), L.handbrake, L.hintHandbrake)
    const horn = this.#button(icon('horn', { size: 22 }), L.horn)
    const camera = this.#button(icon('camera', { size: 22 }), L.switchCamera)
    const small = h('div', { class: 'touch-row' }, camera, horn)
    const big = h('div', { class: 'touch-row' }, this.#drift, this.#hop, this.#boost)
    this.element = this.#locale.bind(h('div', { class: 'touch', role: 'group' }, this.#zone, h('div', { class: 'touch-right' }, small, big, pedals)), L.driving, 'aria-label')

    this.element.addEventListener('touchstart', (event) => event.cancelable && event.preventDefault(), { passive: false })
    this.element.addEventListener('contextmenu', (event) => event.preventDefault())
    this.#listenSteer()
    this.#listenPedals(pedals)
    this.#hold(this.#boost, (held) => {
      this.#boosting = held
      this.#publish()
    })
    this.#hold(this.#hop, (held) => {
      this.#hopping = held
      if (!held) this.#pull(null)
      this.#keepGas(held)
    })
    this.#listenPull()
    this.#hold(this.#drift, (held) => {
      this.#drifting = held
      this.#keepGas(held)
    })
    this.#hold(horn, (held) => held && this.onAction('horn'))
    this.#hold(camera, (held) => held && this.onAction('camera'))
  }

  setLang(lang: Lang) {
    this.#locale.set(lang)
  }

  share(root: HTMLElement) {
    const taps = new Taps<HTMLElement>((x, y) => this.#steers(x, y))
    const button = (event: Event) => (event.target instanceof Element ? event.target.closest<HTMLElement>(BUTTONS) : null)
    root.addEventListener('touchstart', (event) => event.cancelable && button(event) && event.preventDefault(), { passive: false })
    root.addEventListener('pointerdown', (event) => {
      const found = event.pointerType === 'mouse' ? null : button(event)
      if (found) taps.press(event.pointerId, found, event.clientX, event.clientY, event.timeStamp)
    })
    root.addEventListener('pointermove', (event) => {
      const press = taps.slide(event.pointerId, event.clientX, event.clientY)
      if (press && this.#thumb < 0) this.#grab(event.pointerId, press.x, press.y, event.clientX)
    })
    root.addEventListener('pointerup', (event) => taps.lift(event.pointerId, event.timeStamp)?.click())
    root.addEventListener('pointercancel', (event) => taps.drop(event.pointerId))
  }

  release() {
    this.#thumb = -1
    this.#fingers.clear()
    this.#boosting = this.#hopping = this.#drifting = this.#carry = false
    this.#pull(null)
    this.#moveKnob(0)
    this.#base.style.transform = ''
    for (const node of [this.#base, this.#gas, this.#brake, this.#boost, this.#hop, this.#drift]) node.classList.remove('is-held')
    this.#publish()
  }

  #pedal(name: IconName, className: string, label: (typeof L)[keyof typeof L]) {
    return this.#locale.bind(h('div', { class: `touch-pedal ${className}`, role: 'img' }, drawing(icon(name, { size: 26, stroke: 2.4 }))), label, 'aria-label')
  }

  #button(drawn: string, label: (typeof L)[keyof typeof L], extra = '') {
    return this.#locale.bind(h('button', { class: `touch-button ${extra}`.trim(), type: 'button', tabindex: '-1' }, drawing(drawn)), label, 'aria-label')
  }

  #named(drawn: string, label: (typeof L)[keyof typeof L], name: (typeof L)[keyof typeof L]) {
    const button = this.#button(drawn, label, 'touch-big')
    button.append(this.#locale.bind(h('span', { class: 'touch-name mono', 'aria-hidden': 'true' }), name))
    return button
  }

  #pull(corners: Corners | null) {
    this.#corners = corners
    const arrow = this.#hop.firstElementChild as HTMLElement
    if (!corners) arrow.style.rotate = ''
    else arrow.style.rotate = corners.includes(0) ? (corners.includes(1) ? '0deg' : '-90deg') : corners.includes(1) ? '90deg' : '180deg'
  }

  #listenPull() {
    let x = 0
    let y = 0
    this.#hop.addEventListener('pointerdown', (event) => {
      x = event.clientX
      y = event.clientY
    })
    this.#hop.addEventListener('pointermove', (event) => {
      const corners = this.#hopping ? pulled(event.clientX - x, event.clientY - y) : null
      if (!corners || corners === this.#corners) return
      this.#pull(corners)
      this.#publish()
    })
  }

  #keepGas(held: boolean) {
    this.#carry = held && (this.drive.throttle > 0 || performance.now() - this.#gasAt < LINGER)
    this.#publish()
  }

  #publish() {
    let gas = false
    let brake = false
    for (const finger of this.#fingers.values()) {
      gas ||= finger.gas
      brake ||= finger.brake
    }
    if (this.#gas.classList.contains('is-held') && !gas) this.#gasAt = performance.now()
    this.#gas.classList.toggle('is-held', gas)
    this.#brake.classList.toggle('is-held', brake)
    fromTouch(this.#offset, gas || this.#carry, brake, this.#boosting, this.drive, this.#drifting, this.#hopping, this.#corners)
  }

  #moveKnob(offset: number) {
    this.#offset = offset
    this.#knob.style.transform = `translateX(${(offset * REACH).toFixed(1)}px)`
  }

  #steers(x: number, y: number) {
    const area = this.#zone.getBoundingClientRect()
    return x > area.left && x < area.right && y > area.top && y < area.bottom
  }

  #grab(finger: number, x: number, y: number, now = x) {
    const zone = this.#zone
    this.onUse()
    this.#thumb = finger
    zone.setPointerCapture(finger)
    this.#base.style.transform = ''
    const base = this.#base.getBoundingClientRect()
    const area = zone.getBoundingClientRect()
    const home = base.left + base.width / 2
    this.#center = clamp(x, area.left + base.width / 2, area.right - base.width / 2)
    const lift = clamp(y - (base.top + base.height / 2), area.top - base.top, area.bottom - base.bottom)
    this.#base.style.transform = `translate(${(this.#center - home).toFixed(1)}px, ${lift.toFixed(1)}px)`
    this.#base.classList.add('is-held')
    this.#slide(now)
  }

  #slide(x: number) {
    const away = x - this.#center
    if (Math.abs(away) > REACH) this.#center = x - Math.sign(away) * REACH
    this.#moveKnob(clamp((x - this.#center) / REACH, -1, 1))
    this.#publish()
  }

  #listenSteer() {
    const zone = this.#zone
    zone.addEventListener('pointerdown', (event) => this.#thumb < 0 && this.#grab(event.pointerId, event.clientX, event.clientY))
    zone.addEventListener('pointermove', (event) => event.pointerId === this.#thumb && this.#slide(event.clientX))
    const end = (event: PointerEvent) => {
      if (event.pointerId !== this.#thumb) return
      this.#thumb = -1
      this.#base.classList.remove('is-held')
      this.#base.style.transform = ''
      this.#moveKnob(0)
      this.#publish()
    }
    zone.addEventListener('pointerup', end)
    zone.addEventListener('pointercancel', end)
  }

  #listenPedals(pedals: HTMLElement) {
    let gas = new DOMRect()
    let brake = new DOMRect()
    const inside = (box: DOMRect, x: number, y: number) => x > box.left - BLEED && x < box.right + BLEED && y > box.top - BLEED * 3 && y < box.bottom + BLEED * 3
    const place = (event: PointerEvent) => {
      this.#fingers.set(event.pointerId, { gas: inside(gas, event.clientX, event.clientY), brake: inside(brake, event.clientX, event.clientY) })
      this.#publish()
    }
    pedals.addEventListener('pointerdown', (event) => {
      this.onUse()
      pedals.setPointerCapture(event.pointerId)
      gas = this.#gas.getBoundingClientRect()
      brake = this.#brake.getBoundingClientRect()
      place(event)
    })
    pedals.addEventListener('pointermove', (event) => this.#fingers.has(event.pointerId) && place(event))
    const end = (event: PointerEvent) => {
      if (this.#fingers.delete(event.pointerId)) this.#publish()
    }
    pedals.addEventListener('pointerup', end)
    pedals.addEventListener('pointercancel', end)
  }

  #hold(button: HTMLElement, change: (held: boolean) => void) {
    button.addEventListener('pointerdown', (event) => {
      this.onUse()
      button.setPointerCapture(event.pointerId)
      button.classList.add('is-held', 'is-known')
      change(true)
    })
    const end = () => {
      if (!button.classList.contains('is-held')) return
      button.classList.remove('is-held')
      change(false)
    }
    button.addEventListener('pointerup', end)
    button.addEventListener('pointercancel', end)
  }
}
