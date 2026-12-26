import './touch.css'
import type { Lang } from '../types'
import { drawing, h } from '../ui/dom'
import { icon, type IconName } from '../ui/icons'
import { Locale } from '../ui/i18n'
import { L } from '../ui/labels'
import { clamp, createDrive, fromTouch, type Action, type Drive } from './mapping'
import { mark } from './marks'

const REACH = 56
const BLEED = 12
const LINGER = 420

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
    this.#boost = this.#button(icon('boost', { size: 28, stroke: 2.4 }), L.boost, 'touch-big')
    this.#hop = this.#button(mark('hop', 28, 2.4), L.hop, 'touch-big')
    this.#drift = this.#button(mark('drift', 28, 2.4), L.handbrake, 'touch-big')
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
      this.#keepGas(held)
    })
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

  release() {
    this.#thumb = -1
    this.#fingers.clear()
    this.#boosting = this.#hopping = this.#drifting = this.#carry = false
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
    fromTouch(this.#offset, gas || this.#carry, brake, this.#boosting, this.drive, this.#drifting, this.#hopping)
  }

  #moveKnob(offset: number) {
    this.#offset = offset
    this.#knob.style.transform = `translateX(${(offset * REACH).toFixed(1)}px)`
  }

  #listenSteer() {
    const zone = this.#zone
    zone.addEventListener('pointerdown', (event) => {
      if (this.#thumb >= 0) return
      this.onUse()
      this.#thumb = event.pointerId
      zone.setPointerCapture(event.pointerId)
      this.#base.style.transform = ''
      const base = this.#base.getBoundingClientRect()
      const area = zone.getBoundingClientRect()
      const home = base.left + base.width / 2
      this.#center = clamp(event.clientX, area.left + base.width / 2, area.right - base.width / 2)
      const lift = clamp(event.clientY - (base.top + base.height / 2), area.top - base.top, area.bottom - base.bottom)
      this.#base.style.transform = `translate(${(this.#center - home).toFixed(1)}px, ${lift.toFixed(1)}px)`
      this.#base.classList.add('is-held')
      this.#moveKnob(clamp((event.clientX - this.#center) / REACH, -1, 1))
      this.#publish()
    })
    zone.addEventListener('pointermove', (event) => {
      if (event.pointerId !== this.#thumb) return
      const away = event.clientX - this.#center
      if (Math.abs(away) > REACH) this.#center = event.clientX - Math.sign(away) * REACH
      this.#moveKnob(clamp((event.clientX - this.#center) / REACH, -1, 1))
      this.#publish()
    })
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
      button.classList.add('is-held')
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
