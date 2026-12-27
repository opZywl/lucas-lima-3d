import { BEAM, HALO, POOL, type Glow } from '../draw/glow.ts'
import { clamp, facing, mix, settle, toward, wrap } from '../maths.ts'
import type { Spot } from '../pact.ts'

const TONE = [1, 0.72, 0.38] as const
const SHINE = [0.62, 0.58, 0.26] as const
const GLARE = [0.5, 0.36, 0.2] as const
const LONGEST = 96

export class Searchlight {
  turn: number
  tilt = -0.18
  reach: number
  power: number
  sky = 0
  readonly #rest: number
  readonly #wide: number
  readonly #always: boolean
  readonly #at = { x: 0, y: 0, z: 0 }

  constructor(rest: number, turn: number, { always = true, wide = 1 } = {}) {
    this.#rest = rest
    this.#wide = wide
    this.#always = always
    this.turn = turn
    this.reach = rest
    this.power = always ? 1 : 0
  }

  aim(dt: number, x: number, y: number, z: number, goal: Spot | null, idle: number) {
    const quick = settle(goal ? 3.4 : 0.9, dt)
    let turn = idle
    let tilt = -Math.asin(clamp(y / this.#rest, 0, 0.9))
    let reach = this.#rest
    if (goal) {
      const flat = Math.hypot(goal.x - x, goal.z - z)
      const high = goal.y > 3
      turn = facing(goal.x - x, goal.z - z)
      tilt = high ? Math.atan2(goal.y - y, flat) : -Math.atan2(y, Math.max(6, flat))
      reach = clamp(Math.hypot(flat, goal.y - y) * (high ? 1.22 : 1), 12, LONGEST)
      this.#at.x = goal.x
      this.#at.y = goal.y
      this.#at.z = goal.z
    }
    this.sky = toward(this.sky, goal && goal.y > 3 && reach < LONGEST ? 1 : 0, dt * 1.8)
    this.power = toward(this.power, this.#always || goal ? 1 : 0, dt * 1.4)
    this.turn = wrap(this.turn + wrap(turn - this.turn) * quick)
    this.tilt = mix(this.tilt, tilt, quick)
    this.reach = mix(this.reach, reach, quick)
  }

  draw(glow: Glow, x: number, y: number, z: number, strength: number, near: boolean) {
    const power = this.power * strength
    if (power < 0.02) return
    const { turn, tilt, reach } = this
    const flat = Math.cos(tilt)
    const dx = -Math.sin(turn) * flat
    const dy = Math.sin(tilt)
    const dz = -Math.cos(turn) * flat
    const wide = (2.1 + reach * 0.075) * this.#wide
    glow.add(BEAM, x, y, z, wide * 0.94, TONE[0] * power, TONE[1] * power, TONE[2] * power, dx, dy, dz, reach)
    if (!near) return
    const low = y + dy * reach
    if (low < 2) {
      const wet = power * clamp((2 - low) / 1.6)
      glow.add(POOL, x + dx * reach * 0.97, 0.5, z + dz * reach * 0.97, wide * 1.08, SHINE[0] * wet, SHINE[1] * wet, SHINE[2] * wet)
    }
    if (this.sky < 0.05) return
    const { x: tx, y: ty, z: tz } = this.#at
    const off = Math.hypot(x + dx * reach * 0.8 - tx, y + dy * reach * 0.8 - ty, z + dz * reach * 0.8 - tz)
    const lit = power * this.sky * clamp(1.5 - off / (wide * 1.4))
    if (lit < 0.03) return
    const { x: ex, y: ey, z: ez } = glow.eye
    const away = Math.hypot(tx - ex, ty - ey, tz - ez) || 1
    const back = 6
    glow.add(HALO, tx + ((tx - ex) / away) * back, ty + ((ty - ey) / away) * back, tz + ((tz - ez) / away) * back, 10, GLARE[0] * lit, GLARE[1] * lit, GLARE[2] * lit)
  }
}
