import { clamp, damp, smooth } from '../happenings/ease.ts'
import type { Vec3Like } from '../types.ts'
import { BOOK, type SpellId } from './book.ts'
import { bowed, type Bend } from './rules/bow.ts'

export type WandId = SpellId | 'storm'
export type Spot = [number, number, number]

export interface WandLook {
  root: Bend
  pose: Bend
  tone: Bend
  run: Bend
}

export interface Visitor {
  x: number
  y: number
  z: number
  speed: number
  able: boolean
}

export interface Crew {
  rise(wand: Wand, shard: number): void
  swing(wand: Wand): void
  sign(wand: Wand): void
  chant(wand: Wand): void
  strike(wand: Wand): void
}

export const TIPS: Record<WandId, Spot[]> = {
  float: [[0.56, 2.98, 0.03]],
  clone: [[-0.155, 3.68, 0.213], [0.155, 3.68, -0.213]],
  hue: [[0, 3.86, 0]],
  jump: [[0.02, 3.62, 0]],
  feather: [[0.73, 3.83, 0]],
  turbo: [[-0.36, 2.7, 0]],
  storm: [[0, 7.74, 0]]
}

export const TALL: Record<WandId, number> = { float: 3.6, clone: 3.86, hue: 4, jump: 3.87, feather: 4, turbo: 3.91, storm: 8.3 }

const BACK = 0.28
const FLICK = 0.4
export const SIGN = 0.34
export const STRIKE = 0.94
const REACH = 5.4
const FREE = 7.6
const NOTICE = 17
const HIGH = 4.5
const QUICK = 24
const WAKE = 1.4
const LATE = 0.45
const CLIMB = 0.9
const ROUND = 1.5
const BLOOM = 0.3
const DIM = 0.3
const SHARDS = 3
export const DAWN = LATE * (SHARDS - 1) + CLIMB
const LEAD: Partial<Record<WandId, number>> = { turbo: 0.42, storm: 0.72, clone: 0.3 }

const STIFF = { back: 210, flick: 760, rest: 62 }
const DAMP = { back: 24, flick: 30, rest: 4.4 }

export class Wand {
  readonly id: WandId
  readonly at: Spot
  readonly tall: number
  readonly tips: Vec3Like[]
  asleep = false
  casting = false
  armed = true
  age = 0
  near = 0
  glow = 0
  #look: WandLook
  #turned: Spot[]
  #yaw: number
  #seed: number
  #sx = 0
  #sz = 0
  #spin = 0
  #dx = 0
  #dz = 1
  #charge = 1
  #free = 0
  #told = 0
  #clock = 0
  #name = 0
  #left = 0
  #risen = 0

  constructor(id: WandId, at: Spot, yaw: number, look: WandLook) {
    this.id = id
    this.at = at
    this.tall = TALL[id]
    this.#look = look
    this.#yaw = yaw + Math.PI
    this.#seed = at[0] * 0.37 + at[2] * 0.61
    const s = Math.sin(this.#yaw)
    const c = Math.cos(this.#yaw)
    this.#turned = TIPS[id].map(([x, y, z]) => [x * c + z * s, y, z * c - x * s])
    this.tips = this.#turned.map(() => ({ x: at[0], y: at[1] + this.tall, z: at[2] }))
    const { root } = look
    root.x = at[0]
    root.y = at[1]
    root.z = at[2]
    root.w = 1
  }

  get tip() {
    return this.tips[0]
  }

  get woken() {
    return this.#left > 0
  }

  wake(seconds: number) {
    this.asleep = this.casting = false
    this.#left = seconds + DAWN
    this.#risen = Math.min(this.#risen, DAWN * 0.99)
  }

  shard(i: number, { tone, run }: Pick<WandLook, 'tone' | 'run'>) {
    const up = (this.#risen - i * LATE) / CLIMB
    tone.w = DIM + 0.9 * smooth(up)
    run.x = this.asleep || up < 0 ? -1 : up % ROUND
  }

  gap({ x, z }: { x: number; z: number }) {
    return Math.hypot(x - this.at[0], z - this.at[2])
  }

  nudge(x: number, z: number, force: number) {
    const far = Math.hypot(this.at[0] - x, this.at[2] - z) || 1
    this.#sx += ((this.at[0] - x) / far) * force
    this.#sz += ((this.at[2] - z) / far) * force
    this.#spin += force * 0.5
  }

  shiver() {
    this.#spin += 5
    this.#free = FREE
  }

  ready({ x, y, z, speed, able }: Visitor) {
    return able && this.armed && !this.asleep && !this.woken && !this.casting && speed < QUICK && Math.abs(y - this.at[1]) < HIGH && Math.hypot(x - this.at[0], z - this.at[2]) < REACH
  }

  start(visitor: Visitor) {
    this.casting = true
    this.armed = false
    this.age = 0
    this.#told = 0
    this.#free = 0
    this.#aim(visitor)
  }

  #aim({ x, z }: Visitor) {
    const far = Math.hypot(x - this.at[0], z - this.at[2]) || 1
    this.#dx = (x - this.at[0]) / far
    this.#dz = (z - this.at[2]) / far
  }

  #due(mark: number, bit: number) {
    if (this.age < mark || this.#told & bit) return false
    this.#told |= bit
    return true
  }

  #act(visitor: Visitor, crew: Crew) {
    const { age } = this
    if (this.#due(0.04, 1)) crew.swing(this)
    if (this.#due(STRIKE - (LEAD[this.id] ?? 0.15), 2)) crew.chant(this)
    if (this.#due(SIGN, 4)) crew.sign(this)
    if (this.#due(STRIKE, 8)) {
      this.#charge = 0
      crew.strike(this)
    }
    if (age < BACK) this.#aim(visitor)
    if (age > STRIKE + 0.5) this.casting = false
  }

  #rouse(dt: number, visitor: Visitor, crew: Crew) {
    if (!this.asleep && !this.woken) return 1
    const before = this.#risen
    if (this.asleep) this.#risen = Math.max(0, Math.min(before, DAWN + BLOOM) - dt)
    else {
      const now = (this.#risen = before + dt)
      for (let i = 0; i < SHARDS; i++) if (before <= i * LATE && now > i * LATE) crew.rise(this, i)
      if (before < DAWN && now >= DAWN) this.start(visitor)
      this.#left -= dt
      this.asleep = this.#left <= 0
    }
    return smooth((this.#risen - DAWN) / BLOOM)
  }

  step(dt: number, time: number, visitor: Visitor, crew: Crew, calm: boolean) {
    const gap = this.gap(visitor)
    const { root, pose, tone, run } = this.#look
    const dawn = this.#rouse(dt, visitor, crew)
    root.w = 1
    if (this.casting) {
      this.age += dt
      this.#act(visitor, crew)
    } else if (!this.armed) {
      this.#free = gap > FREE ? this.#free + dt : this.#free === FREE ? FREE : 0
      if (this.#free > WAKE) {
        this.armed = true
        this.#spin += 2.4
      }
    }
    const quiet = calm ? 0.45 : 1
    this.near = damp(this.near, this.asleep || !this.armed ? 0 : smooth((NOTICE - gap) / 9), 3.5, dt)
    this.#charge = damp(this.#charge, this.armed || this.casting || this.woken ? 1 : 0.22, this.armed ? 3 : 6, dt)
    this.#bend(dt, time, visitor, gap, quiet)
    pose.w = this.tall
    const flash = this.casting ? smooth((this.age - 0.1) / 0.28) * (1 - smooth((this.age - STRIKE) / 0.4)) : 0
    const breath = 1 + 0.16 * Math.sin(time * 2.1 + this.#seed)
    this.glow = (DIM + (0.2 + 1.05 * this.#charge) * dawn) * breath + this.near * 0.4 * dawn + flash * 1.6
    tone.w = this.glow
    this.#clock += dt * (1 + this.near * 1.3 + flash * 9 + (this.woken ? 2.4 : 0))
    this.#name = damp(this.#name, this.asleep ? 0 : 1 + this.near * 0.12, 5, dt)
    run.x = this.casting && this.age < STRIKE ? this.age * 2.7 : -1
    run.y = this.#name * (gap > 62 ? clamp((74 - gap) / 12) : 1)
    run.z = 0.12 + (0.08 + 0.8 * this.#charge) * dawn
    run.w = this.#clock
    for (let i = 0; i < this.tips.length; i++) {
      const [x, y, z] = this.#turned[i]
      const tip = bowed(x, y, z, pose, this.tips[i])
      tip.x += root.x
      tip.y += root.y
      tip.z += root.z
    }
  }

  #bend(dt: number, time: number, visitor: Visitor, gap: number, quiet: number) {
    const { pose } = this.#look
    const sway = (this.asleep ? 0.025 : this.woken ? 0.13 : 0.05) * quiet
    const pace = this.woken ? 2.6 : 1
    let gx = Math.sin(time * 0.83 * pace + this.#seed) * sway
    let gz = Math.cos(time * 0.67 * pace + this.#seed * 1.7) * sway
    let turn = Math.sin(time * 0.45 * pace + this.#seed) * 0.07 * pace
    let phase: keyof typeof STIFF = 'rest'
    if (this.casting && this.age < FLICK) {
      phase = this.age < BACK ? 'back' : 'flick'
      const lean = (this.age < BACK ? -0.72 : 1.12) * quiet
      gx = this.#dx * lean
      gz = this.#dz * lean
      turn = (this.age < BACK ? 0.85 : -0.5) * quiet
    } else if (this.near > 0.01 && gap > 0.1) {
      const lean = this.near * (0.13 + 0.03 * Math.sin(time * 2.6))
      gx += ((visitor.x - this.at[0]) / gap) * lean
      gz += ((visitor.z - this.at[2]) / gap) * lean
      turn += this.near * 0.12 * Math.sin(time * 1.9)
    }
    const slices = Math.max(1, Math.ceil(dt / 0.008))
    const h = dt / slices
    const [k, d] = [STIFF[phase], DAMP[phase]]
    for (let i = 0; i < slices; i++) {
      this.#sx += ((gx - pose.x) * k - this.#sx * d) * h
      this.#sz += ((gz - pose.y) * k - this.#sz * d) * h
      this.#spin += ((turn - pose.z) * (phase === 'rest' ? 38 : k) - this.#spin * (phase === 'rest' ? 3.2 : d)) * h
      pose.x += this.#sx * h
      pose.y += this.#sz * h
      pose.z += this.#spin * h
    }
    const far = Math.hypot(pose.x, pose.y)
    if (far > 1.25) {
      pose.x *= 1.25 / far
      pose.y *= 1.25 / far
      this.#sx *= 0.4
      this.#sz *= 0.4
    }
  }
}

export const spellOf = (id: WandId): SpellId | null => (id in BOOK ? (id as SpellId) : null)
