import { clamp, ease, lerp, TAU } from '../../wings/math.ts'

export type Mood = 'gone' | 'rise' | 'fall' | 'hover' | 'back' | 'chase' | 'mine' | 'home'

export interface Point {
  x: number
  y: number
  z: number
}

export interface Drop extends Point {
  mood: Mood
  floor: number
  rest: number
  size: number
  age: number
  stay: number
  phase: number
  pace: number
  seat: number
  midX: number
  midZ: number
  from: Point
}

export interface Driver extends Point {
  vx: number
  vz: number
}

export const REST = 1.25
export const PULL = 4.2
const MANY = 16
const GAP = 0.4
const TRIES = 3
const NEAR = 9
const FAR = 58
const LOST = 74
const FALL = [2.5, 3.5] as const
const HIGH = [5, 25] as const
const STAY = [12, 17] as const
const SWAY = 1.7
const TOUCH = 1.15
const MIDDLE = 1
const HASTE = 44
export const JUMP = 0.55
const CLIMB = 2.8
const FAREWELL = 2.4
const ABROAD: ReadonlySet<Mood> = new Set<Mood>(['fall', 'hover', 'back'])

export const HALF: readonly (readonly [number, number])[] = [[-0.62, 1], [-1.06, 0.86], [-1.16, 0.36], [-1.62, 0], [-1.16, -0.36], [-1.06, -0.86], [-0.62, -1]]
export const SIGN: readonly (readonly [number, number])[] = [...HALF, [0, 0], ...[...HALF].reverse().map(([x, y]) => [-x, y] as const)]
export const linked = (seat: number) => seat > 0 && seat !== HALF.length && seat !== HALF.length + 1

const blank = (): Drop => ({ mood: 'gone', x: 0, y: 0, z: 0, floor: 0, rest: 0, size: 0, age: 0, stay: 0, phase: 0, pace: 0, seat: -1, midX: 0, midZ: 0, from: { x: 0, y: 0, z: 0 } })

export class Field {
  readonly drops: Drop[]
  readonly caught: Drop[] = []
  open = false
  time = 0
  #left = 0
  #random: () => number
  #settle: (x: number, z: number) => number

  constructor(room: number, settle: (x: number, z: number) => number, random: () => number = Math.random) {
    this.drops = Array.from({ length: room }, blank)
    this.#settle = settle
    this.#random = random
  }

  reset() {
    for (const drop of this.drops) {
      drop.mood = 'gone'
      drop.size = 0
    }
    this.caught.length = 0
    this.open = false
    this.#left = 0
  }

  get abroad() {
    let count = 0
    for (const { mood } of this.drops) if (ABROAD.has(mood)) count++
    return count
  }

  #free() {
    for (const drop of this.drops) if (drop.mood === 'gone') return drop
    return null
  }

  #begin(drop: Drop, mood: Mood) {
    drop.mood = mood
    drop.age = 0
    drop.from.x = drop.x
    drop.from.y = drop.y
    drop.from.z = drop.z
  }

  rise(x: number, y: number, z: number, wait: number) {
    const drop = this.#free()
    if (!drop) return
    drop.x = drop.midX = x
    drop.y = drop.floor = y
    drop.z = drop.midZ = z
    drop.size = 0
    drop.phase = this.#random() * TAU
    drop.pace = 13 + this.#random() * 9
    this.#begin(drop, 'rise')
    drop.age = -wait
  }

  sow(driver: Driver, high?: number) {
    const drop = this.#free()
    if (!drop) return false
    const random = this.#random
    const speed = Math.sqrt(driver.vx * driver.vx + driver.vz * driver.vz)
    const quick = clamp((speed - 2) / 6, 0, 1)
    const heading = Math.atan2(driver.vx, driver.vz)
    for (let i = 0; i < TRIES; i++) {
      const spread = (random() * 2 - 1) * lerp(Math.PI, 1.05, quick)
      const far = lerp(NEAR + speed * 0.7, FAR, Math.sqrt(random()))
      const angle = heading + spread
      const x = driver.x + Math.sin(angle) * far
      const z = driver.z + Math.cos(angle) * far
      const floor = this.#settle(x, z)
      if (Number.isNaN(floor) || Math.abs(floor - driver.y) > 5 + far * 0.12) continue
      drop.pace = lerp(FALL[0], FALL[1], random())
      const meet = quick > 0.5 ? drop.pace * (far / speed) * lerp(0.35, 1, random()) : lerp(HIGH[0], HIGH[1], random())
      drop.floor = floor
      drop.rest = floor + REST
      drop.x = drop.midX = x
      drop.z = drop.midZ = z
      drop.y = drop.rest + (high ?? clamp(meet, HIGH[0], HIGH[1]))
      drop.size = 0
      drop.stay = lerp(STAY[0], STAY[1], random())
      drop.phase = random() * TAU
      this.#begin(drop, 'fall')
      return true
    }
    return false
  }

  step(dt: number, driver: Driver, live: boolean) {
    this.time += dt
    this.#left -= dt
    if (this.open && this.#left <= 0 && this.abroad < MANY) {
      this.sow(driver)
      this.#left = GAP
    }
    let taken = 0
    for (const drop of this.drops) {
      if (drop.mood === 'gone') continue
      drop.age += dt
      this.#move(drop, dt)
      if (ABROAD.has(drop.mood)) this.#watch(drop, driver, live)
      else if (drop.mood === 'chase' && this.#rush(drop, dt, driver)) taken++
    }
    return taken
  }

  #move(drop: Drop, dt: number) {
    const { age } = drop
    if (drop.mood === 'rise') {
      if (age < 0) return
      drop.y = drop.from.y + age * drop.pace
      const wide = ease(0, 2.4, age) * 9
      drop.x = drop.midX + Math.cos(drop.phase + age * 1.6) * wide
      drop.z = drop.midZ + Math.sin(drop.phase + age * 1.6) * wide
      drop.size = ease(0, 0.35, age) * (1 - ease(CLIMB - 1, CLIMB, age))
      if (age > CLIMB) drop.mood = 'gone'
    } else if (drop.mood === 'fall') {
      const left = drop.y - drop.rest
      drop.y -= Math.min(left, drop.pace * clamp(left / 2 + 0.1, 0.1, 1) * dt)
      const swing = clamp(left / 7, 0, 1) * SWAY
      const turn = drop.phase + age * 1.25
      drop.x = drop.midX + Math.cos(turn) * swing
      drop.z = drop.midZ + Math.sin(turn) * swing
      drop.size = Math.min(1, drop.size + dt * 1.3)
      if (left < 0.02) this.#begin(drop, 'hover')
    } else if (drop.mood === 'hover') {
      drop.y = drop.rest + Math.sin(age * 1.9) * 0.16
      drop.size = Math.min(1, drop.size + dt * 1.3)
      if (age > drop.stay) this.#begin(drop, 'back')
    } else if (drop.mood === 'back') {
      drop.y += dt * 4.2 * ease(0, 1, age)
      drop.size = Math.min(drop.size, 1 - ease(0.7, FAREWELL, age))
      if (age > FAREWELL) drop.mood = 'gone'
    }
  }

  #watch(drop: Drop, driver: Driver, live: boolean) {
    const dx = driver.x - drop.x
    const dy = driver.y + MIDDLE - drop.y
    const dz = driver.z - drop.z
    const flat = dx * dx + dz * dz
    if (live && flat + dy * dy < PULL * PULL) {
      this.#begin(drop, 'chase')
      drop.pace = 4
    } else if (flat > LOST * LOST && drop.mood !== 'back') {
      this.#begin(drop, 'back')
      drop.age = 0.7
    }
  }

  #rush(drop: Drop, dt: number, driver: Driver) {
    drop.x += driver.vx * dt
    drop.z += driver.vz * dt
    const dx = driver.x - drop.x
    const dy = driver.y + MIDDLE - drop.y
    const dz = driver.z - drop.z
    const far = Math.sqrt(dx * dx + dy * dy + dz * dz)
    drop.pace += HASTE * dt
    drop.size = Math.min(1, drop.size + dt * 3)
    if (far < TOUCH || drop.age > 1.2) {
      const full = this.caught.length >= SIGN.length
      this.#begin(drop, full ? 'back' : 'mine')
      if (full) return false
      drop.seat = this.caught.length
      this.caught.push(drop)
      return true
    }
    const step = Math.min(1, (drop.pace * dt) / far)
    drop.x += dx * step
    drop.y += dy * step
    drop.z += dz * step
    return false
  }

  leave() {
    this.open = false
    for (const drop of this.drops) if (drop.mood === 'fall' || drop.mood === 'hover' || drop.mood === 'chase') this.#begin(drop, 'back')
  }

  release(drop: Drop, mood: 'home' | 'back') {
    this.#begin(drop, mood)
  }

  get empty() {
    return this.drops.every(({ mood }) => mood === 'gone')
  }
}
