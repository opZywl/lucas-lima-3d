import type { Gate } from './play.ts'

export type SlalomNews = 'start' | 'gate' | 'missed' | 'finish' | 'lost' | null

export const PENALTY = 2
const WIDEST = 26
const FAR = 95
const LONGEST = 120

export class Slalom {
  next = -1
  time = 0
  missed = 0
  seconds = 0
  #arch: Gate
  #pairs: readonly Gate[]
  #x = NaN
  #z = NaN

  constructor(arch: Gate, pairs: readonly Gate[]) {
    this.#arch = arch
    this.#pairs = pairs
  }

  get running() {
    return this.next >= 0
  }

  get total() {
    return this.#pairs.length
  }

  get goal() {
    return this.next < 0 || this.next >= this.#pairs.length ? this.#arch : this.#pairs[this.next]
  }

  stop() {
    this.next = -1
  }

  step(x: number, z: number, dt: number, afloat: boolean): SlalomNews {
    const px = this.#x
    const pz = this.#z
    this.#x = x
    this.#z = z
    if (this.running) this.time += dt
    if (!(Math.hypot(x - px, z - pz) < 12)) {
      if (!this.running) return null
      this.stop()
      return 'lost'
    }
    if (!this.running) {
      if (!afloat || !(this.#cross(this.#arch, px, pz, x, z) < this.#arch.half + 0.6)) return null
      this.next = 0
      this.time = this.missed = 0
      return 'start'
    }
    const { goal } = this
    if (this.time > LONGEST || Math.hypot(goal.x - x, goal.z - z) > FAR) {
      this.stop()
      return 'lost'
    }
    const aside = this.#cross(goal, px, pz, x, z)
    if (!(aside < WIDEST)) return null
    const through = aside < goal.half
    if (this.next >= this.#pairs.length) {
      if (!(aside < goal.half + 0.6)) return null
      this.seconds = this.time + this.missed * PENALTY
      this.stop()
      return 'finish'
    }
    this.next++
    if (through) return 'gate'
    this.missed++
    return 'missed'
  }

  #cross(gate: Gate, px: number, pz: number, x: number, z: number) {
    const was = (px - gate.x) * gate.dx + (pz - gate.z) * gate.dz
    const now = (x - gate.x) * gate.dx + (z - gate.z) * gate.dz
    if (!(was < 0 && now >= 0)) return Infinity
    const share = was / (was - now)
    const cx = px + (x - px) * share - gate.x
    const cz = pz + (z - pz) * share - gate.z
    return Math.abs(cx * -gate.dz + cz * gate.dx)
  }
}
