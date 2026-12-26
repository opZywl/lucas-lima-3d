import type { Events } from '../core/events'
import type { Device } from './mapping'

const calmly = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const LONGEST = 700

export interface Buzz {
  ms: number
  strong: number
  weak: number
}

export const buzzOf = {
  crash: (force: number): Buzz => ({ ms: 80 + force * 170, strong: 0.15 + force * 0.85, weak: force * 0.6 }),
  boom: (): Buzz => ({ ms: 380, strong: 1, weak: 0.7 }),
  wreck: (): Buzz => ({ ms: LONGEST, strong: 1, weak: 1 }),
  hop: (): Buzz => ({ ms: 45, strong: 0.05, weak: 0.35 }),
  jump: (seconds: number): Buzz => ({ ms: 70 + Math.min(2, seconds) * 70, strong: Math.min(1, 0.25 + seconds * 0.35), weak: 0.3 })
}

export class Rumble {
  calm = calmly()
  #device: () => Device
  #offs: (() => void)[]
  #until = 0
  #power = 0

  constructor(events: Events, device: () => Device) {
    this.#device = device
    this.#offs = [
      events.on('hop', () => this.play(buzzOf.hop())),
      events.on('jump', ({ seconds }) => this.play(buzzOf.jump(seconds))),
      events.on('crash', ({ force }) => this.play(buzzOf.crash(force))),
      events.on('boom', ({ car }) => car && this.play(buzzOf.boom())),
      events.on('wreck', () => this.play(buzzOf.wreck()))
    ]
  }

  play({ ms, strong, weak }: Buzz) {
    const device = this.#device()
    if (this.calm || device === 'keyboard') return
    const now = performance.now()
    const power = Math.max(strong, weak)
    if (now < this.#until && power < this.#power) return
    this.#until = now + ms
    this.#power = power
    if (device === 'touch') {
      if (power > 0.3) navigator.vibrate?.(Math.round(ms * (0.3 + power * 0.5)))
      return
    }
    for (const pad of navigator.getGamepads()) pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch(() => {})
  }

  dispose() {
    for (const off of this.#offs) off()
  }
}
