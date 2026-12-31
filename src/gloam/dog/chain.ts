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
  readonly #low: Float32Array
  readonly #ground: (x: number, z: number) => number
  readonly #fell = new Float32Array(3)
  pull = 0
  stir = 0
  loose = false
  lure = 0

  constructor(length: number, count: number, ground: (x: number, z: number) => number) {
    this.count = count
    this.gap = length / (count - 1)
    this.at = new Float32Array(count * 3)
    this.#old = new Float32Array(count * 3)
    this.#light = new Float32Array(count).fill(1)
    this.#low = new Float32Array(count)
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
    this.#floor()
  }

  #floor() {
    const { at, count } = this
    for (let i = 1; i < count; i++) this.#low[i] = this.#ground(at[i * 3], at[i * 3 + 2]) + LOW
  }

  #hold(last: number, x: number, y: number, z: number) {
    const { at } = this
    const from = this.#fell
    if (this.loose) {
      const k = this.lure * this.lure * (3 - 2 * this.lure)
      at[last] = from[0] + (x - from[0]) * k
      at[last + 1] = from[1] + (y - from[1]) * k + Math.sin(Math.PI * this.lure) * 0.9
      at[last + 2] = from[2] + (z - from[2]) * k
      return
    }
    at[last] = x
    at[last + 1] = y
    at[last + 2] = z
  }

  call(share: number) {
    if (this.lure <= 0) this.#fell.set(this.at.subarray(this.at.length - 3))
    this.lure = share
  }

  shut(on: boolean) {
    this.loose = !on
    this.lure = 0
  }

  step(dt: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, lumps: readonly Lump[]) {
    const { at, count, gap } = this
    const old = this.#old
    const light = this.#light
    const floor = this.#low
    const h = Math.min(dt, 1 / 30)
    const fall = 15 * h * h
    let stir = 0
    for (let i = 1; i < count; i++) {
      const o = i * 3
      const low = at[o + 1] <= floor[i] + 0.02
      const drag = (at[o] - old[o]) ** 2 + (at[o + 2] - old[o + 2]) ** 2
      const keep = low ? (drag < 0.000036 ? 0 : 0.6) : 0.985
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
    const held = !this.loose || this.lure > 0
    if (held) this.#hold(last, bx, by, bz)
    const ex = at[last]
    const ey = at[last + 1]
    const ez = at[last + 2]
    for (let k = 0; k < 9; k++) {
      if (k === 3) this.#floor()
      at[0] = ax
      at[1] = ay
      at[2] = az
      if (held) {
        at[last] = ex
        at[last + 1] = ey
        at[last + 2] = ez
      }
      const back = k & 1
      for (let n = 0; n < count - 1; n++) {
        const i = (back ? count - 2 - n : n) * 3
        const dx = at[i + 3] - at[i]
        const dy = at[i + 4] - at[i + 1]
        const dz = at[i + 5] - at[i + 2]
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6
        const off = ((d - gap) / d) * (d < gap ? 0.35 : 1)
        const first = i === 0
        const final = i + 3 === last && held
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
        if (at[o + 1] < floor[i]) at[o + 1] = floor[i]
        for (let n = 0; n < lumps.length; n++) {
          const lump = lumps[n]
          const dx = at[o] - lump.x
          const dy = at[o + 1] - lump.y
          const dz = at[o + 2] - lump.z
          const far = dx * dx + dy * dy + dz * dz
          if (far >= lump.r * lump.r || far < 1e-8) continue
          const d = Math.sqrt(far)
          const by_ = ((lump.r - d) / d) * 0.6
          at[o] += dx * by_
          at[o + 1] += dy * by_
          at[o + 2] += dz * by_
        }
      }
    }
    this.#floor()
    let long = 0
    for (let i = 0; i < count - 1; i++) {
      const o = i * 3
      if (i && at[o + 1] < floor[i]) at[o + 1] = floor[i]
      const dx = at[o + 3] - at[o]
      const dy = at[o + 4] - at[o + 1]
      const dz = at[o + 5] - at[o + 2]
      long += Math.sqrt(dx * dx + dy * dy + dz * dz)
    }
    this.pull = long / (gap * (count - 1)) - 1
  }
}
