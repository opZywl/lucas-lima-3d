import { bounce, clamp, ease, mix, settle, toward, wrap, type Random } from '../maths.ts'
import type { Blow, Quarry, Spot } from '../pact.ts'
import type { Fix, Route } from './route.ts'

export type ShipKind = 'patrol' | 'chaser'
export type Mode = 'sail' | 'wreck' | 'away' | 'back'
export type Cause = 'ram' | 'fire' | 'bomb' | 'wave'

export interface Sea {
  height(x: number, z: number): number
}

export interface ShipSpec {
  readonly id: string
  readonly kind: ShipKind
  readonly route: Route
  readonly entry: Route
  readonly start: number
  readonly side?: number
  readonly cruise: number
  readonly coastal?: boolean
}

export interface Omen {
  readonly kind: 'ram' | 'burst' | 'bolt' | 'fire' | 'crack' | 'fall' | 'splash' | 'jump' | 'under' | 'gone' | 'back'
  readonly power: number
  readonly x: number
  readonly y: number
  readonly z: number
}

export interface Scar {
  readonly side: number
  readonly y: number
  readonly z: number
}

const BEAMS = {
  patrol: [[-9, 0.55], [-8.2, 1.45], [-6.4, 2.35], [-3.4, 2.92], [0.5, 3.05], [4.6, 2.9], [7.4, 2.55], [9, 2.2]],
  chaser: [[-4.5, 0.25], [-3.8, 0.8], [-2, 1.25], [0.6, 1.38], [3, 1.16], [4.5, 0.75]]
} as const
const TILT = 0.075
const TILTS = 0.06
const SAG = 0.85
const TIRED = 0.34
const SIZES = { patrol: { half: 9, beam: 3.05, mast: 11.7, rams: 3, tough: 0.95, weight: 1 }, chaser: { half: 4.5, beam: 1.4, mast: 5.2, rams: 1, tough: 0.45, weight: 0.45 } } as const
const JOIN = 26
export const SINKING = 13
const CRACK = 2.1
const FALL = 1.15
const LIST = 2.6
const DEEP = 4.2
const QUEUE = 24
const FOLLOW = 30
const SCORCH = 26
const HOTTEST = 0.7
const TWIN = 1.3
const SPARKING = 1.7
const SINGED = 0.1
const RISE = 15
const FLEE = 1.8
const DAWN = 14

export class Ship implements Quarry {
  readonly id: string
  readonly kind: ShipKind
  route: Route
  readonly entry: Route
  readonly radius: number
  readonly half: number
  readonly beam: number
  readonly height: number
  readonly coastal: boolean
  cruise: number
  side: number
  lent = false
  eager = false
  readonly #home: { readonly route: Route; readonly cruise: number; readonly side: number }
  readonly omens: Omen[] = []
  mode: Mode = 'sail'
  cause: Cause = 'fire'
  s: number
  speed: number
  pace = 1
  leader: Ship | null = null
  x = 0
  y = 0
  z = 0
  yaw = 0
  pitch = 0
  roll = 0
  vx = 0
  vz = 0
  age = 0
  wait = 0
  rams = 0
  burn = 0
  heat = 0
  volts = 0
  crack = 0
  lean = 1
  rock = 0
  toss = 0
  fire = 0
  strain = 0
  hurt = 0
  truce = 0
  dawn = 1
  readonly scars: Scar[] = []
  #tilt = 0
  #trim = 0
  #rockV = 0
  #tossV = 0
  #heave = 0
  #list = 0
  #nose = 0
  #slew = 0
  #slewV = 0
  #push = 0
  #pushV = 0
  #told = 0
  #fix: Fix = { x: 0, z: 0, yaw: 0 }
  #join: Fix = { x: 0, z: 0, yaw: 0 }
  #random: Random
  #fresh = true

  constructor(spec: ShipSpec, random: Random) {
    const size = SIZES[spec.kind]
    this.id = spec.id
    this.kind = spec.kind
    this.route = spec.route
    this.entry = spec.entry
    this.s = spec.start
    this.side = spec.side ?? 0
    this.cruise = spec.cruise
    this.speed = spec.cruise
    this.#home = { route: spec.route, cruise: spec.cruise, side: spec.side ?? 0 }
    this.half = size.half
    this.beam = size.beam
    this.height = size.mast
    this.radius = size.half
    this.coastal = spec.coastal ?? false
    this.#random = random
  }

  get mast() {
    return this.crack > 0 ? this.height * 0.4 : this.height
  }

  get sound() {
    return this.mode === 'sail' || this.mode === 'back'
  }

  get afloat() {
    return this.mode !== 'away'
  }

  get solid() {
    return this.mode === 'sail' || this.mode === 'back' || (this.mode === 'wreck' && this.age < 9.5)
  }

  hit(blow: Blow, at: Spot, power: number) {
    if (this.mode === 'away') return
    const side = this.#sideOf(at.x, at.z)
    const force = clamp(power, 0.2, 2)
    this.jolt(-side * (0.5 + force * 0.5) / SIZES[this.kind].weight ** 0.5, 0.25 * force)
    if (blow === 'fire') {
      this.#tell('burst', force, at)
      if (this.mode !== 'wreck') {
        const twin = this.#twin > 0
        this.heat += Math.min(force, HOTTEST) * (twin ? 0.05 : 1)
        if (!twin) this.#twin = TWIN
        this.#scorch = SCORCH
        if (this.heat >= SIZES[this.kind].tough) this.sink('fire', at)
      }
    } else if (blow === 'bolt') {
      this.#tell('bolt', force, at)
      this.volts = 1
      if (this.mode !== 'wreck') {
        const twin = this.#twin > 0
        this.heat += Math.min(force, HOTTEST) * (twin ? 0.05 : 1)
        this.burn = Math.max(this.burn, SINGED * clamp(force * 1.4, 0.4, 1))
        if (!twin) this.#twin = TWIN
        this.#scorch = SCORCH
        if (this.heat >= SIZES[this.kind].tough) this.sink('fire', at)
      }
    } else if (blow === 'bomb') {
      this.#tell('burst', force, at)
      if (this.mode !== 'wreck') {
        this.rams += force > 0.9 || this.kind === 'chaser' ? SIZES[this.kind].rams : 1.5
        this.#scar(at, side)
        if (this.rams >= SIZES[this.kind].rams) this.sink('bomb', at)
      }
    } else if (blow === 'ram') {
      this.#tell('ram', force, at)
      this.#pushV += -side * (1.6 + force * 2.2) / SIZES[this.kind].weight
      this.#slewV += this.#ahead(at.x, at.z) * side * (0.1 + 0.14 * force) / SIZES[this.kind].weight
      if (this.mode !== 'wreck') {
        this.rams += 1
        this.#scar(at, side)
        if (this.rams >= SIZES[this.kind].rams) this.sink('ram', at)
      }
    } else if (this.mode !== 'wreck') this.jolt(-side * force, force * 0.4)
  }

  wide(z: number) {
    const rows = BEAMS[this.kind]
    for (let i = 1; i < rows.length; i++) {
      if (z > rows[i][0]) continue
      const [az, a] = rows[i - 1]
      const [bz, b] = rows[i]
      return mix(a, b, clamp((z - az) / (bz - az)))
    }
    return rows[rows.length - 1][1]
  }

  #scar(at: Spot, side: number) {
    const { half, scars } = this
    const right = side || 1
    let z = clamp(this.#ahead(at.x, at.z) * -half, -half * 0.62, half * 0.58)
    for (const scar of scars) if (scar.side === right && Math.abs(scar.z - z) < half * 0.24) z = clamp(scar.z + (z < scar.z ? -1 : 1) * half * 0.26, -half * 0.66, half * 0.62)
    scars.push({ side: right, y: this.kind === 'patrol' ? 1.08 : 0.5, z })
  }

  jolt(rock: number, toss: number) {
    this.#rockV += rock
    this.#tossV += toss
  }

  sink(cause: Cause, at: Spot = this) {
    if (this.mode === 'wreck' || this.mode === 'away') return
    this.mode = 'wreck'
    this.cause = cause
    this.age = 0
    this.#told = 0
    this.lean = this.#sideOf(at.x, at.z) || (this.#random() < 0.5 ? -1 : 1)
  }

  vanish(wait: number) {
    this.mode = 'away'
    this.wait = wait
    this.age = 0
    this.vx = this.vz = 0
    this.speed = 0
    this.y = -60
  }

  lend(route: Route, s: number, side: number, cruise: number, rams = 0) {
    this.#clean()
    this.lent = true
    this.mode = 'sail'
    this.route = route
    this.side = side
    this.cruise = this.speed = cruise
    this.s = s
    this.rams = rams
    this.#entering = false
    this.#sunken = 1
  }

  enter(lead = 0, dawn = 1) {
    this.#clean()
    this.dawn = dawn
    this.lent = false
    this.route = this.#home.route
    this.side = this.#home.side
    this.cruise = this.#home.cruise
    this.mode = 'back'
    this.s = -lead
    this.speed = this.cruise * 1.25
    this.#sunken = lead > 0 ? 1 : 0
  }

  #clean() {
    this.age = 0
    this.eager = false
    this.rams = 0
    this.burn = 0
    this.heat = 0
    this.volts = 0
    this.crack = 0
    this.fire = 0
    this.hurt = this.#tilt = this.#trim = 0
    this.scars.length = 0
    this.#list = this.#nose = this.#rockV = this.#tossV = this.rock = this.toss = 0
    this.#push = this.#pushV = this.#slew = this.#slewV = 0
    this.dawn = 1
    this.#fresh = true
  }

  #tell(kind: Omen['kind'], power: number, at: Spot = this) {
    if (this.omens.length < QUEUE) this.omens.push({ kind, power, x: at.x, y: at.y, z: at.z })
  }

  #sideOf(x: number, z: number) {
    const right = (x - this.x) * Math.cos(this.yaw) - (z - this.z) * Math.sin(this.yaw)
    return Math.sign(right)
  }

  #ahead(x: number, z: number) {
    return clamp((-(x - this.x) * Math.sin(this.yaw) - (z - this.z) * Math.cos(this.yaw)) / this.half, -1, 1)
  }

  local(x: number, z: number, out: { x: number; z: number }) {
    const dx = x - this.x
    const dz = z - this.z
    const c = Math.cos(this.yaw)
    const s = Math.sin(this.yaw)
    out.x = dx * c - dz * s
    out.z = dx * s + dz * c
    return out
  }

  step(dt: number, sea: Sea, near = true) {
    this.age += dt
    this.truce = Math.max(0, this.truce - dt)
    this.dawn = Math.min(1, this.dawn + dt / DAWN)
    this.volts = Math.max(0, this.volts - dt / SPARKING)
    if (this.mode === 'away') return
    if (this.mode === 'wreck') this.#wreck(dt)
    else this.#douse(dt)
    const { x, z } = this
    this.#sail(dt)
    if (dt > 0 && !this.#fresh) {
      const k = settle(9, dt)
      this.vx = mix(this.vx, (this.x - x) / dt, k)
      this.vz = mix(this.vz, (this.z - z) / dt, k)
    }
    this.#ride(dt, sea, near)
    this.#fresh = false
  }

  #sail(dt: number) {
    const { route: way } = this
    const left = way.closed || this.mode === 'back' ? 1 : clamp((way.length - this.s) / 30)
    const going = this.mode === 'wreck' ? this.cruise * 0.5 * Math.max(0, 1 - this.age / 5) : this.mode === 'back' ? this.cruise * 1.25 : this.cruise
    const bend = this.mode === 'back' ? 0 : this.route.bend(this.s + this.half)
    this.speed = toward(this.speed, going * left * this.pace * this.haste * this.#keep() * (1 - this.hurt * TIRED) * clamp(1.25 - bend * 9, 0.6, 1), (this.mode === 'wreck' ? 0.9 : 1.6) * dt)
    this.s += this.speed * dt
    const fix = this.#fix
    if (this.mode === 'back' || (this.mode === 'wreck' && this.#entering)) {
      const { entry, route } = this
      entry.at(this.s, fix)
      const left = entry.length - this.s
      if (left < JOIN) {
        const goal = this.#goal()
        const t = ease(1 - left / JOIN)
        route.at(goal - left, this.#join)
        fix.x = mix(fix.x, this.#join.x, t)
        fix.z = mix(fix.z, this.#join.z, t)
        fix.yaw = wrap(fix.yaw + wrap(this.#join.yaw - fix.yaw) * t)
        if (left <= 0 && this.mode === 'back') {
          this.mode = 'sail'
          this.#entering = false
          this.s = goal - left
          route.at(this.s, fix)
        }
      }
      this.#entering = this.mode !== 'sail'
    } else this.route.at(this.s, fix)
    this.#pushV += (-this.#push * 0.5 - this.#pushV * 1.5) * dt
    this.#push += this.#pushV * dt
    this.#slewV += (-this.#slew * 0.7 - this.#slewV * 1.4) * dt
    this.#slew += this.#slewV * dt
    const aside = this.side * (this.mode === 'back' ? 0.4 : 1) + this.#push
    this.x = fix.x + Math.cos(fix.yaw) * aside
    this.z = fix.z - Math.sin(fix.yaw) * aside
    this.yaw = wrap(fix.yaw + this.#slew)
  }

  #keep() {
    const { leader, route } = this
    if (!leader || this.lent || leader.mode !== 'sail' || this.mode !== 'sail' || leader.route !== route) return 1
    const behind = (((leader.s - this.s) % route.length) + route.length) % route.length
    const gap = behind > route.length * 0.75 ? behind - route.length : behind
    return clamp(1 + (gap - FOLLOW) * 0.035, 0.25, 1.7)
  }

  #entering = false
  #scorch = 0
  #twin = 0
  #sunken = 0
  #landing = -1

  #goal() {
    if (this.#landing < 0) {
      this.entry.at(this.entry.length, this.#join)
      this.#landing = this.route.near(this.#join.x, this.#join.z)
    }
    return this.#landing
  }

  #ride(dt: number, sea: Sea, near: boolean) {
    const { half, beam } = this
    const fx = -Math.sin(this.yaw)
    const fz = -Math.cos(this.yaw)
    const rx = Math.cos(this.yaw)
    const rz = -Math.sin(this.yaw)
    const reach = half * 0.7
    const mid = sea.height(this.x, this.z)
    let bow = mid
    let stern = mid
    let port = mid
    let starboard = mid
    if (near) {
      bow = sea.height(this.x + fx * reach, this.z + fz * reach)
      stern = sea.height(this.x - fx * reach, this.z - fz * reach)
      port = sea.height(this.x - rx * beam, this.z - rz * beam)
      starboard = sea.height(this.x + rx * beam, this.z + rz * beam)
    }
    const still = this.#fresh
    const soft = still ? 1 : settle(3.2, dt)
    this.#heave = mix(this.#heave, (bow + stern + mid * 2) / 4, soft)
    this.#rockV += (-this.rock * 7 - this.#rockV * 1.5) * dt
    this.rock = clamp(this.rock + this.#rockV * dt, -0.75, 0.75)
    this.#tossV += (-this.toss * 8 - this.#tossV * 1.9) * dt
    this.toss = clamp(this.toss + this.#tossV * dt, -0.4, 0.4)
    this.#limp(dt)
    const sway = Math.sin(this.age * 0.9 + this.half) * 0.028
    const pitch = Math.atan2(bow - stern, reach * 2) * 0.85 + this.toss + this.#nose + this.#trim
    const roll = Math.atan2(starboard - port, beam * 2) * 0.5 + sway - this.rock + this.#list + this.#tilt
    const quick = still ? 1 : settle(6, dt)
    this.pitch = mix(this.pitch, pitch, quick)
    this.roll = mix(this.roll, roll, quick)
    this.#sunken = Math.max(0, this.#sunken - dt / 9)
    this.y = this.#heave - this.strain - this.hurt * SAG * (beam / 3.05) - RISE * ease(this.#sunken)
  }

  #limp(dt: number) {
    const { scars } = this
    const last = scars[scars.length - 1]
    const sail = this.mode !== 'wreck'
    const slow = settle(sail ? 0.9 : 0.35, dt)
    this.hurt = mix(this.hurt, clamp(scars.length / SIZES[this.kind].rams), slow)
    this.#tilt = mix(this.#tilt, last && sail ? -last.side * (TILT + TILTS * scars.length) : 0, slow)
    this.#trim = mix(this.#trim, last && sail ? (last.z / this.half) * 0.06 : 0, slow)
  }

  #douse(dt: number) {
    this.#twin -= dt
    if (this.heat <= 0 && this.fire <= 0) return
    this.#scorch -= dt
    if (this.#scorch < 0) this.heat = Math.max(0, this.heat - dt * 0.12)
    this.fire = toward(this.fire, Math.min(0.6, this.heat), dt * 0.9)
    this.burn = toward(this.burn, Math.min(0.22, this.heat * 0.3), dt * 0.12)
  }

  #wreck(dt: number) {
    const { age } = this
    const before = age - dt
    const at = (moment: number) => before < moment && age >= moment
    const small = this.kind === 'chaser'
    if (this.cause === 'fire') this.burn = Math.max(this.burn, clamp(age / 6.5))
    else this.burn = clamp((age - 2.5) / 14) * 0.4
    this.fire = this.cause === 'fire' ? clamp(age / 1.1) * clamp((11.5 - age) / 2.5) : clamp((age - 1.5) / 2) * clamp((9 - age) / 2) * 0.35
    this.crack = clamp((age - CRACK) / FALL, 0, 1.9)
    if (at(CRACK)) this.#tell('crack', 1)
    if (at(CRACK + FALL)) {
      this.#tell('fall', small ? 0.4 : 1, { x: this.x + Math.cos(this.yaw) * this.lean * this.beam, y: this.y + 2, z: this.z - Math.sin(this.yaw) * this.lean * this.beam })
      this.jolt(-this.lean * 0.55, 0.05)
    }
    const jumps = small ? 3 : 4
    while (this.#told < jumps && age >= (small ? 1.4 : 2.75) + this.#told * 0.85) {
      this.#told++
      this.#tell('jump', this.#told)
    }
    this.#list = -this.lean * 0.62 * ease((age - LIST) / 7)
    this.#nose = 0.42 * ease((age - DEEP) / 7.5)
    this.strain = (small ? 5.2 : 9.6) * ease((age - DEEP) / (SINKING - DEEP)) ** 1.35
    if (at(9.6)) this.#tell('under', 1)
    if (at(SINKING - 0.6)) this.#tell('under', 0.6)
    if (age >= SINKING) {
      this.#tell('gone', 1)
      this.#entering = false
      this.strain = 0
      this.vanish(28 + this.#random() * 30)
    }
  }

  get haste() {
    return this.coastal && this.fire > 0.05 && this.mode === 'sail' ? FLEE : 1
  }

  get topple() {
    return bounce(this.crack) * 1.5
  }
}
