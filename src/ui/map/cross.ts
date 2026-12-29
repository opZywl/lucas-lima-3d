import { PAD, clamp, curve, deadzone } from '../../input/mapping.ts'
import { h } from '../dom.ts'

export interface Aim {
  id: string
  name: string
  x: number
  y: number
}

export interface Field {
  size(): { wide: number; high: number; unit: number; aspect: number }
  place(u: number, v: number): { x: number; y: number }
  home(): { u: number; v: number }
  look(u: number, v: number, factor: number): void
  nearest(x: number, y: number, reach: number): Aim | null
  picked(): Aim | null
  pick(id: string | null): void
  light(id: string | null): void
}

const SPEED = 640
const SLOW = 0.55
const NUDGE = 30
const REACH = 46
const GRIP = 24
const LEAVE = 78
const EDGE = 18
const ZOOM = 1.9
const REST = 0.12
const EASE = 22
const TAPS = [PAD.up, PAD.down, PAD.left, PAD.right, PAD.lb, PAD.rb]

const plugged = () => navigator.getGamepads?.().find((pad) => pad?.connected && pad.buttons.length > 9) ?? null
const lean = (value = 0) => curve(deadzone(value), 1.5)

export class Cross {
  readonly node: HTMLButtonElement
  on = false
  u = 0.5
  v = 0.5
  readonly #field: Field
  readonly #label: string
  #x = 0
  #y = 0
  #idle = 0
  #under: Aim | null = null
  #held = false

  constructor(label: string, field: Field) {
    this.#field = field
    this.#label = label
    this.node = h('button', { type: 'button', class: 'map-cross', 'aria-label': label, hidden: true, onclick: () => this.#under && field.pick(this.#under.id) }, h('i', null), h('b', null))
    this.node.addEventListener('blur', () => this.rest())
  }

  get steering() {
    const pad = plugged()
    return !!pad && (lean(pad.axes[0]) !== 0 || lean(pad.axes[1]) !== 0)
  }

  get tapping() {
    const pad = plugged()
    return !!pad && TAPS.some((button) => pad.buttons[button]?.pressed)
  }

  nudge(x: number, y: number) {
    this.#push(x * NUDGE, y * NUDGE)
  }

  rest() {
    if (!this.on) return
    this.on = false
    this.node.hidden = true
    this.#aim(null)
  }

  update(dt: number) {
    const field = this.#field
    const pad = plugged()
    if (pad) {
      const [x, y] = [lean(pad.axes[0]), lean(pad.axes[1])]
      const zoom = deadzone(pad.buttons[PAD.rt]?.value ?? 0) - deadzone(pad.buttons[PAD.lt]?.value ?? 0)
      const pace = SPEED * dt * (this.#held ? SLOW : 1)
      if (x || y) this.#push(x * pace, y * pace)
      if (zoom) {
        if (!this.on) this.#wake()
        field.look(this.u, this.v, Math.exp(zoom * ZOOM * dt))
      }
    }
    if (!this.on) return
    this.#idle += dt
    const { unit, aspect } = field.size()
    const spot = field.place(this.u, this.v)
    const under = field.nearest(spot.x, spot.y, REACH)
    this.#aim(under)
    this.#held = !!under && Math.hypot(under.x - spot.x, under.y - spot.y) < GRIP
    if (under && this.#idle > REST) {
      const share = 1 - Math.exp(-dt * EASE * 0.5)
      this.u += ((under.x - spot.x) / unit) * share
      this.v += ((under.y - spot.y) / unit) * aspect * share
    }
    const picked = field.picked()
    if (picked && Math.hypot(picked.x - spot.x, picked.y - spot.y) > LEAVE) field.pick(null)
    const ease = 1 - Math.exp(-dt * EASE)
    this.#x += (spot.x - this.#x) * ease
    this.#y += (spot.y - this.#y) * ease
    this.node.classList.toggle('is-on', this.#held)
    this.node.style.translate = `${this.#x.toFixed(1)}px ${this.#y.toFixed(1)}px`
  }

  #wake() {
    const { u, v } = this.#field.home()
    this.on = true
    this.u = u
    this.v = v
    const { x, y } = this.#field.place(u, v)
    this.#x = x
    this.#y = y
    this.#idle = 0
    this.node.hidden = false
    this.node.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`
    this.node.focus({ preventScroll: true })
  }

  #push(dx: number, dy: number) {
    const field = this.#field
    if (!this.on) this.#wake()
    const { wide, high, unit, aspect } = field.size()
    this.#idle = 0
    const { x, y } = field.place(this.u + dx / unit, this.v + (dy * aspect) / unit)
    this.u = clamp(this.u + (clamp(x, EDGE, wide - EDGE) - x + dx) / unit, 0, 1)
    this.v = clamp(this.v + ((clamp(y, EDGE, high - EDGE) - y + dy) * aspect) / unit, 0, 1)
    field.look(this.u, this.v, 1)
  }

  #aim(under: Aim | null) {
    if (under?.id !== this.#under?.id) {
      this.#field.light(under?.id ?? null)
      this.node.setAttribute('aria-label', under?.name ?? this.#label)
    }
    this.#under = under
  }
}
