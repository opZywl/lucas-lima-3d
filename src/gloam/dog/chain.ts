import { clamp } from '../../wings/math.ts'

const LOW = 0.17

export interface Lump {
  x: number
  y: number
  z: number
  r: number
}

export class Chain {
  readonly count: number
  readonly gap: number
  readonly at: Float32Array
  readonly #old: Float32Array
  readonly #light: Float32Array
  readonly #ground: (x: number, z: number) => number
  pull = 0
  stir = 0
  loose = false

  constructor(length: number, count: number, ground: (x: number, z: number) => number) {
    this.count = count
    this.gap = length / (count - 1)
    this.at = new Float32Array(count * 3)
    this.#old = new Float32Array(count * 3)
    this.#light = new Float32Array(count).fill(1)
    this.#ground = ground
  }

  lay(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    const { at, count, gap } = this
    const long = Math.hypot(bx - ax, bz - az) || 1
    const slack = Math.max(0, (count - 1) * gap - long)
    const nx = -(bz - az) / long
    const nz = (bx - ax) / long
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1)
      const wave = Math.sin(t * Math.PI * 4) * slack * 0.16
      const x = ax + (bx - ax) * t + nx * wave
      const z = az + (bz - az) * t + nz * wave
      at[i * 3] = x
      at[i * 3 + 1] = Math.max(this.#ground(x, z) + LOW, ay * (1 - t) ** 8 + by * t ** 8)
      at[i * 3 + 2] = z
    }
    this.#old.set(at)
  }

  step(dt: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, lumps: readonly Lump[]) {
    const { at, count, gap } = this
    const old = this.#old
    const light = this.#light
    const h = Math.min(dt, 1 / 30)
    const fall = 15 * h * h
    let stir = 0
    for (let i = 1; i < count; i++) {
      const o = i * 3
      const floor = this.#ground(at[o], at[o + 2]) + LOW
      const low = at[o + 1] <= floor + 0.02
      const drag = Math.hypot(at[o] - old[o], at[o + 2] - old[o + 2])
      const keep = low ? (drag < 0.006 ? 0 : 0.6) : 0.985
      light[i] = low ? 0.3 : 1
      const x = at[o]
      const y = at[o + 1]
      const z = at[o + 2]
      const vx = (x - old[o]) * keep
      const vy = (y - old[o + 1]) * 0.985
      const vz = (z - old[o + 2]) * keep
      stir += Math.abs(vx) + Math.abs(vy) + Math.abs(vz)
      old[o] = x
      old[o + 1] = y
      old[o + 2] = z
      at[o] = x + clamp(vx, -0.5, 0.5)
      at[o + 1] = y + clamp(vy, -0.5, 0.5) - fall
      at[o + 2] = z + clamp(vz, -0.5, 0.5)
    }
    this.stir = dt > 0 ? stir / count / dt : 0
    const last = (count - 1) * 3
    for (let k = 0; k < 9; k++) {
      at[0] = ax
      at[1] = ay
      at[2] = az
      if (!this.loose) {
        at[last] = bx
        at[last + 1] = by
        at[last + 2] = bz
      }
      const back = k & 1
      for (let n = 0; n < count - 1; n++) {
        const i = (back ? count - 2 - n : n) * 3
        const dx = at[i + 3] - at[i]
        const dy = at[i + 4] - at[i + 1]
        const dz = at[i + 5] - at[i + 2]
        const d = Math.hypot(dx, dy, dz) || 1e-6
        const off = ((d - gap) / d) * (d < gap ? 0.35 : 1)
        const first = i === 0
        const final = i + 3 === last && !this.loose
        const own = light[i / 3]
        const sum = own + light[i / 3 + 1]
        const a = first ? 0 : final ? 1 : own / sum
        const b = final ? 0 : first ? 1 : 1 - own / sum
        at[i] += dx * off * a
        at[i + 1] += dy * off * a
        at[i + 2] += dz * off * a
        at[i + 3] -= dx * off * b
        at[i + 4] -= dy * off * b
        at[i + 5] -= dz * off * b
      }
      for (let i = 1; i < count; i++) {
        const o = i * 3
        const floor = this.#ground(at[o], at[o + 2]) + LOW
        if (at[o + 1] < floor) at[o + 1] = floor
        for (const lump of lumps) {
          const dx = at[o] - lump.x
          const dy = at[o + 1] - lump.y
          const dz = at[o + 2] - lump.z
          const d = Math.hypot(dx, dy, dz)
          if (d >= lump.r || d < 1e-4) continue
          const by_ = ((lump.r - d) / d) * 0.6
          at[o] += dx * by_
          at[o + 1] += dy * by_
          at[o + 2] += dz * by_
        }
      }
    }
    let long = 0
    for (let i = 0; i < count - 1; i++) long += Math.hypot(at[i * 3 + 3] - at[i * 3], at[i * 3 + 4] - at[i * 3 + 1], at[i * 3 + 5] - at[i * 3 + 2])
    this.pull = long / (gap * (count - 1)) - 1
  }
}
