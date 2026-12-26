import type { GameEvents } from '../types.ts'
import type { BodyState } from './body.ts'

const TURN = Math.PI * 2
const GENEROUS = 1.3

export class Stunts {
  pitch = 0
  roll = 0
  flying = false
  landed: GameEvents['flip'] | null = null
  #flip: GameEvents['flip'] = { kind: 'front', turns: 1 }

  step(own: BodyState, wheels: number, dt: number) {
    const { spin, right, back, up } = own
    if (wheels === 0 && !this.flying) {
      this.flying = true
      this.pitch = this.roll = 0
    }
    if (!this.flying) return
    this.pitch += (spin.x * right.x + spin.y * right.y + spin.z * right.z) * dt
    this.roll += (spin.x * back.x + spin.y * back.y + spin.z * back.z) * dt
    if (wheels < 3 || up.y < 0.55) return
    this.flying = false
    const over = Math.floor((Math.abs(this.pitch) + GENEROUS) / TURN)
    const around = Math.floor((Math.abs(this.roll) + GENEROUS) / TURN)
    if (!over && !around) return
    this.#flip.kind = around > over ? 'side' : this.pitch > 0 ? 'back' : 'front'
    this.#flip.turns = Math.max(over, around)
    this.landed = this.#flip
  }

  reset() {
    this.pitch = this.roll = 0
    this.flying = false
    this.landed = null
  }
}
