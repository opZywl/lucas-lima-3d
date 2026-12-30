import { TAU, clamp, ease, lerp } from '../../math.ts'
import { Strokes } from './strokes.ts'

export type Anchor = (out: number[]) => void

export const LEAD = 0.05
export const STEP = 1 / 12

const BOLTS = 7
const RINGS = 4
const SPARKS = 84
const FAR = 0.0085
const STRANDS = 7
const SKY = 78
const SLANT = 0.13

interface Bolt {
  live: boolean
  wait: number
  age: number
  life: number
  seed: number
  wide: number
  forks: number
  heat: number
  taper: number
  from: Anchor
  to: Anchor
  land: (() => void) | null
}

interface Ring {
  live: boolean
  age: number
  life: number
  reach: number
  x: number
  y: number
  z: number
  seed: number
  many: number
}

interface Spark {
  live: boolean
  age: number
  life: number
  size: number
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  fall: number
}

const none: Anchor = (out) => out.fill(0)
const roll = (seed: number, i: number) => {
  const v = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453
  return v - Math.floor(v)
}
const a = [0, 0, 0]
const b = [0, 0, 0]
const copy = (out: number[] | Float32Array, from: readonly number[]) => {
  for (let i = 0; i < 3; i++) out[i] = from[i]
}

export class Volt {
  readonly strokes: Strokes
  readonly eye = { x: 0, y: 0, z: 0 }
  calm = false
  time = 0
  #bolts: Bolt[] = Array.from({ length: BOLTS }, () => ({ live: false, wait: 0, age: 0, life: 0.3, seed: 0, wide: 0.4, forks: 4, heat: 1, taper: 0.42, from: none, to: none, land: null }))
  #rings: Ring[] = Array.from({ length: RINGS }, () => ({ live: false, age: 0, life: 1, reach: 8, x: 0, y: 0, z: 0, seed: 0, many: 12 }))
  #sparks: Spark[] = Array.from({ length: SPARKS }, () => ({ live: false, age: 0, life: 1, size: 0.1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, fall: 0 }))
  #next = 0
  #seed = 1
  #busy = 0
  #omen = { left: 0, x: 0, y: 0, z: 0, size: 1, k: 0 }
  #flood = { left: 0, power: 0, wide: 1, from: none, to: none }

  constructor(room = 760) {
    this.strokes = new Strokes(room)
  }

  get live() {
    return this.#busy > 0
  }

  get beat() {
    return Math.floor(this.time / (this.calm ? 0.25 : STEP))
  }

  bolt(from: Anchor, to: Anchor, { wide = 0.42, life = 0.32, forks = 4, wait = 0, heat = 1, taper = 0.42, land = null as (() => void) | null } = {}) {
    const bolt = this.#bolts.find(({ live }) => !live) ?? this.#bolts[0]
    Object.assign(bolt, { live: true, wait, age: 0, life, seed: (this.#seed += 7.31), wide, forks: this.calm ? Math.min(2, forks) : forks, heat, taper, from, to, land })
    this.#busy = 1
    return bolt
  }

  strike(x: number, y: number, z: number, { wide = 0.85, life = 0.42, forks = 5, wait = 0, land = null as (() => void) | null } = {}) {
    const turn = roll(this.#seed, 3) * TAU
    const top = [x + Math.cos(turn) * SKY * SLANT, y + SKY, z + Math.sin(turn) * SKY * SLANT]
    const foot = [x, y, z]
    return this.bolt((out) => copy(out, top), (out) => copy(out, foot), { wide, life, forks, wait, taper: 0.8, land })
  }

  brew(x: number, y: number, z: number, size: number, k: number) {
    const omen = this.#omen
    omen.left = 0.05
    omen.x = x
    omen.y = y
    omen.z = z
    omen.size = size
    omen.k = k
    this.#busy = 1
  }

  pour(from: Anchor, to: Anchor, power: number, wide: number) {
    Object.assign(this.#flood, { left: 0.05, power, wide, from, to })
    this.#busy = 1
  }

  ring(x: number, y: number, z: number, reach: number, life = 0.6, many = 13) {
    const ring = this.#rings.find(({ live }) => !live) ?? this.#rings[0]
    Object.assign(ring, { live: true, age: 0, life, reach, x, y, z, seed: (this.#seed += 3.7), many: this.calm ? 7 : many })
    this.#busy = 1
  }

  spark(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, fall = 15) {
    const spark = this.#sparks[this.#next]
    this.#next = (this.#next + 1) % SPARKS
    Object.assign(spark, { live: true, age: 0, life, size, x, y, z, vx, vy, vz, fall })
    this.#busy = 1
  }

  shower(x: number, y: number, z: number, count: number, speed: number, size: number, up = 0.7) {
    const many = this.calm ? Math.ceil(count * 0.45) : count
    const seed = (this.#seed += 1.93)
    for (let i = 0; i < many; i++) {
      const turn = ((i + roll(seed, i) * 0.8) / many) * TAU
      const pace = speed * (0.45 + roll(seed, i + 40) * 0.75)
      const lift = pace * (up * (0.35 + roll(seed, i + 80)))
      this.spark(x, y, z, Math.cos(turn) * pace, lift, Math.sin(turn) * pace, size * (0.6 + roll(seed, i + 120) * 0.8), 0.34 + roll(seed, i + 160) * 0.36)
    }
  }

  update(dt: number) {
    this.time += dt
    if (!this.#busy) return
    let busy = 0
    if (this.#omen.left > 0) {
      busy++
      this.#omen.left -= dt
    }
    if (this.#flood.left > 0) {
      busy++
      this.#flood.left -= dt
    }
    for (const bolt of this.#bolts) {
      if (!bolt.live) continue
      busy++
      if (bolt.wait > 0) {
        bolt.wait -= dt
        continue
      }
      const before = bolt.age
      bolt.age += dt
      if (before < LEAD && bolt.age >= LEAD) bolt.land?.()
      if (bolt.age > bolt.life) bolt.live = false
    }
    for (const ring of this.#rings) {
      if (!ring.live) continue
      busy++
      ring.age += dt
      if (ring.age > ring.life) ring.live = false
    }
    for (const one of this.#sparks) {
      if (!one.live) continue
      busy++
      one.age += dt
      if (one.age > one.life) {
        one.live = false
        continue
      }
      one.vy -= one.fall * dt
      const drag = 1 - dt * 1.1
      one.vx *= drag
      one.vz *= drag
      one.x += one.vx * dt
      one.y += one.vy * dt
      one.z += one.vz * dt
    }
    this.#busy = busy
  }

  fat(x: number, y: number, z: number) {
    const { eye } = this
    return Math.hypot(x - eye.x, y - eye.y, z - eye.z) * FAR
  }

  jag(ax: number, ay: number, az: number, bx: number, by: number, bz: number, seed: number, wa: number, wb: number, sway = 0.075, parts = 0, heat = 1, tone = 0, grown = 1, forks = 0, gaps = 0) {
    const { strokes, eye } = this
    const dx = bx - ax
    const dy = by - ay
    const dz = bz - az
    const long = Math.hypot(dx, dy, dz)
    if (long < 0.02) return
    const ux = dx / long
    const uy = dy / long
    const uz = dz / long
    const ex = eye.x - (ax + bx) / 2
    const ey = eye.y - (ay + by) / 2
    const ez = eye.z - (az + bz) / 2
    let px = uy * ez - uz * ey
    let py = uz * ex - ux * ez
    let pz = ux * ey - uy * ex
    const across = Math.hypot(px, py, pz)
    if (across < 1e-3) {
      px = uz
      py = 0
      pz = -ux
    } else {
      px /= across
      py /= across
      pz /= across
    }
    const qx = uy * pz - uz * py
    const qy = uz * px - ux * pz
    const qz = ux * py - uy * px
    const many = parts || 2 * Math.round(clamp(1.15 * Math.sqrt(long), 2, 6)) + 1
    let x = ax
    let y = ay
    let z = az
    let was = 0
    let whole = 0
    for (let i = 1; i <= many; i++) whole += (i & 1 ? 1 : 0.3) * (0.6 + 0.8 * roll(seed, i))
    let ran = 0
    const hand = roll(seed, 5) < 0.5 ? -1 : 1
    for (let i = 1; i <= many; i++) {
      const last = i === many
      ran += ((i & 1 ? 1 : 0.3) * (0.6 + 0.8 * roll(seed, i))) / whole
      const t = last ? 1 : ran
      const swing = hand * (i & 1 ? 1 : -1)
      const room = Math.min(1, t * 5, (1 - t) * 5) * long * sway
      const side = last ? 0 : swing * (0.3 + 0.9 * roll(seed, i + 57)) * room
      const deep = last ? 0 : (roll(seed, i + 83) - 0.5) * 0.9 * room
      const nx = ax + dx * t + px * side + qx * deep
      const ny = ay + dy * t + py * side + qy * deep
      const nz = az + dz * t + pz * side + qz * deep
      if (was >= grown) return
      const cut = t > grown ? (grown - was) / (t - was) : 1
      const w0 = lerp(wa, wb, was)
      const w1 = lerp(wa, wb, t)
      if (gaps <= 0 || roll(seed, i + 7) > gaps) strokes.line(x, y, z, lerp(x, nx, cut), lerp(y, ny, cut), lerp(z, nz, cut), w0, cut < 1 ? w0 * 0.4 : w1, heat, tone)
      if (forks > 0 && !last && i < many - 1 && cut === 1 && roll(seed, i + 101) < forks / (many - 2)) {
        const lean = (side > 0 ? 1 : -1) * (0.5 + roll(seed, i + 131) * 0.55)
        const reach = long * (0.13 + 0.2 * roll(seed, i + 151)) * (1 - t * 0.35)
        const c = Math.cos(lean)
        const s = Math.sin(lean)
        const dive = (roll(seed, i + 171) - 0.5) * 0.7
        const fx = ux * c + px * s + qx * dive
        const fy = uy * c + py * s + qy * dive
        const fz = uz * c + pz * s + qz * dive
        this.jag(nx, ny, nz, nx + fx * reach, ny + fy * reach, nz + fz * reach, seed + i * 5.3, w1 * 0.62, w1 * 0.08, 0.12, 3 + Math.round(roll(seed, i + 191) * 2), heat, tone, 1, forks > 3 ? 0.8 : 0, gaps)
      }
      x = nx
      y = ny
      z = nz
      was = t
    }
  }

  #brew() {
    const { x, y, z, size, k } = this.#omen
    const { beat } = this
    const wide = Math.max(0.09, this.fat(x, y, z) * 0.45)
    const many = this.calm ? 2 : 4
    for (let i = 0; i < many; i++) {
      const turn = roll(beat * 1.7, i) * TAU
      const far = size * (0.35 + 0.65 * roll(beat * 2.3, i + 9)) * (0.4 + 0.6 * k)
      this.jag(x, y + 0.1, z, x + Math.cos(turn) * far, y + 0.2 + roll(beat, i + 21) * 1.8 * k, z + Math.sin(turn) * far, beat * 3.1 + i * 13, wide, wide * 0.25, 0.24, 5)
    }
    if (this.calm || k < 0.3) return
    const reach = SKY * SLANT
    const turn = roll(beat * 0.9, 41) * TAU
    this.jag(x + Math.cos(turn) * reach, y + SKY, z + Math.sin(turn) * reach, x, y, z, beat * 5.3, wide * 0.5, wide * 0.9, 0.05, 0, 0.9, 1, ease(0.3, 0.9, k), 0, 0.2)
  }

  #pour() {
    const { beat } = this
    const { power, wide } = this.#flood
    if (power < 0.03) return
    this.#flood.from(a)
    this.#flood.to(b)
    const [ax, ay, az] = a
    const [bx, by, bz] = b
    const dx = bx - ax
    const dy = by - ay
    const dz = bz - az
    const long = Math.hypot(dx, dy, dz) || 1
    const flat = Math.hypot(dx, dz) || 1e-3
    const px = -dz / flat
    const pz = dx / flat
    const qx = (-dy * pz) / long
    const qy = (dx * pz - dz * px) / long
    const qz = (dy * px) / long
    const strands = this.calm ? 3 : STRANDS
    const near = this.fat(ax, ay, az)
    const far = this.fat(bx, by, bz)
    for (let i = 0; i < strands; i++) {
      const core = i < 2
      const turn = (i / strands) * TAU + roll(beat * 1.3, i) * 1.9
      const out = wide * (core ? 0.35 : 1.5 + 1.7 * roll(beat * 1.7, i + 3))
      const cut = core ? 1 : 0.6 + 0.4 * roll(beat * 2.1, i + 5)
      const c = Math.cos(turn) * out
      const s = Math.sin(turn) * out
      const own = (core ? 1 : 0.46) * power
      this.jag(ax, ay, az, ax + dx * cut + px * c + qx * s, ay + dy * cut + qy * s, az + dz * cut + pz * c + qz * s, beat * 3.7 + i * 17.3, Math.max(wide * 0.3, near) * own, Math.max(wide * 0.62, far) * own, core ? 0.04 : 0.085, core ? 11 : 9, 1, 0, 1, core ? 0 : 3)
    }
  }

  draw() {
    if (!this.#busy) return
    const { strokes } = this
    if (this.#omen.left > 0) this.#brew()
    if (this.#flood.left > 0) this.#pour()
    for (const bolt of this.#bolts) {
      if (!bolt.live || bolt.wait > 0) continue
      bolt.from(a)
      bolt.to(b)
      const { age, life, wide, seed, heat, forks, taper } = bolt
      const step = this.calm ? 0 : Math.floor(age / STEP + 0.4)
      const fading = ease(life * 0.62, life, age)
      const fat = Math.max(wide, this.fat((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2) * Math.min(1.4, wide * 2.2)) * (1 - fading * 0.72) * (step & 1 ? 0.82 : 1)
      this.jag(a[0], a[1], a[2], b[0], b[1], b[2], seed + step * 17.7, fat * taper, fat, 0.075, 0, heat, 0, clamp((age + 0.012) / LEAD, 0, 1), age < LEAD ? 0 : forks, fading * 0.55)
    }
    for (const { live, age, life, reach, x, y, z, seed, many } of this.#rings) {
      if (!live) continue
      const k = age / life
      const far = reach * (1 - (1 - k) ** 2.2) + 0.4
      const step = Math.floor(age / STEP)
      const wide = Math.max(0.13, this.fat(x, y, z) * 0.5) * (1 - k) ** 0.7
      for (let i = 0; i < many; i++) {
        const turn = ((i + roll(seed, i) * 0.5) / many) * TAU + step * 0.4
        const span = (TAU / many) * (0.42 + 0.3 * roll(seed + step, i))
        const lift = 0.25 + roll(seed + step, i + 9) * 0.5 * (1 - k)
        const r = far * (0.9 + 0.2 * roll(seed + step, i + 19))
        this.jag(x + Math.cos(turn) * r, y + 0.12, z + Math.sin(turn) * r, x + Math.cos(turn + span) * r, y + lift, z + Math.sin(turn + span) * r, seed + i * 3.1 + step * 7, wide, wide * 0.3, 0.16, 4)
      }
    }
    for (const one of this.#sparks) {
      if (!one.live) continue
      const k = one.age / one.life
      const size = Math.max(one.size, this.fat(one.x, one.y, one.z) * 0.36) * (1 - k * k)
      const trail = 0.05 * (1 - k * 0.5)
      strokes.line(one.x, one.y, one.z, one.x - one.vx * trail, one.y - one.vy * trail, one.z - one.vz * trail, size, size * 0.2)
    }
  }
}
