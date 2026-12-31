import type { MagicName } from '../../audio/magic.ts'
import { Springs } from '../../wings/beasts/spring.ts'
import { TAU, clamp, damp, ease, lerp, wrapAngle } from '../../wings/math.ts'
import type { Den, Spot } from '../den.ts'
import type { Cast } from '../pack.ts'
import { Runner } from '../skin/runner.ts'
import { Track } from '../track.ts'
import { DOG } from './build.ts'
import { Chain, type Lump } from './chain.ts'
import { Head, type Tag } from './head.ts'
import { Hop } from './hop.ts'

export type Act = 'sleep' | 'wake' | 'idle' | 'patrol' | 'sniff' | 'watch' | 'charge' | 'bark' | 'flop' | 'tilt' | 'itch' | 'yawn' | 'shake' | 'home' | 'curl' | 'told'

export interface Visitor {
  x: number
  y: number
  z: number
  speed: number
  still: number
  hush: number
  here: boolean
}

export interface Ears {
  sound(name: MagicName, x: number, y: number, z: number, volume?: number, rate?: number): void
  ring(tag: Tag, x: number, y: number, z: number, dx: number, dy: number, dz: number, power: number): void
  gust(x: number, y: number, z: number, power: number): void
  dust(x: number, y: number, z: number, size: number): void
  stars(x: number, y: number, z: number, count: number): void
}

type Stance = 'stand' | 'lie' | 'rest' | 'sit' | 'bow' | 'cower' | 'brake' | 'creep'

const STANCES: Record<Stance, { hips: number; chest: number; front: [number, number]; back: [number, number]; lean: number }> = {
  stand: { hips: 0, chest: 0, front: [0, 0], back: [0, 0], lean: 0 },
  lie: { hips: -1.55, chest: -1.5, front: [0.12, -1.15], back: [0.62, -0.75], lean: 0 },
  rest: { hips: -1.66, chest: -1.78, front: [0.42, -1.2], back: [0.7, -0.8], lean: 0 },
  sit: { hips: -1.5, chest: -0.05, front: [0, 0.35], back: [0.35, -0.95], lean: 0.15 },
  bow: { hips: 0.1, chest: -1.25, front: [0.15, -1.2], back: [0.1, 0.2], lean: 0.2 },
  creep: { hips: -0.42, chest: -0.5, front: [0.04, -0.05], back: [0.04, -0.1], lean: 0 },
  cower: { hips: -0.72, chest: -0.42, front: [-0.05, -0.1], back: [0.12, -0.5], lean: 0.2 },
  brake: { hips: -0.85, chest: 0.12, front: [0.12, -0.55], back: [0.1, -0.85], lean: 0.35 }
}
const TAGS: readonly Tag[] = ['R', 'M', 'L']
const SIZE = 3.4
const BESIDE = 2.4
const TIGHT = 1.1
const HEAR = 48
const NOTICE = 34
const BARK = 27
const BEATS = [0, 0.5, 0.96]
const VOICE = [0.3, 0.22, 0.85]
const NAMES: readonly MagicName[] = ['barkTry', 'barkCatch', 'barkFinally']
const COLLAR = { x: 0, y: 4.475, z: -2.452, ax: 0, ay: 0.9015, az: -0.4327, r: 0.86 }
const v = new Float32Array(3)
const w = new Float32Array(3)

export class Dog {
  readonly quad: Runner
  readonly track = new Track()
  readonly hop = new Hop()
  readonly heads: Record<Tag, Head>
  readonly chain: Chain
  readonly den: Den
  readonly lumps: Lump[] = [0, 1, 2, 3].map(() => ({ x: 0, y: 0, z: 0, r: 1 }))
  readonly hook = new Float32Array(3)
  act: Act = 'sleep'
  age = 0
  heat = 0
  awake = 0
  lonely = 0
  wag = 0
  pace = 4
  tail = 0
  stance: Stance = 'rest'
  goal: Spot = { x: 0, z: 0 }
  tether = true
  script: ((dt: number) => void) | null = null
  readonly #out: Ears
  readonly #random: () => number
  readonly #tails: number[]
  readonly #springs = new Springs(6)
  readonly #interest = { R: { x: 0, y: 0, z: 0, left: 0, kind: 0 }, M: { x: 0, y: 0, z: 0, left: 0, kind: 0 }, L: { x: 0, y: 0, z: 0, left: 0, kind: 0 } }
  #time = 0
  #breath = 0
  #next = 0
  #beat = 0
  #calm = 0
  #guard: Tag = 'M'
  #shift = 0
  #snored = false
  #wagged = 0
  #tauten = 5
  #clink = 0
  #ring = [0, -1, 0]
  #barks = 0
  #side = 1
  #yanked = 0
  #creak = false
  #follow = false

  constructor(cast: Cast, den: Den, out: Ears, random: () => number) {
    this.den = den
    this.#out = out
    this.#random = random
    this.quad = new Runner(cast, DOG, den.soil, den.floor)
    this.heads = { R: new Head(this.quad, 'R', random), M: new Head(this.quad, 'M', random), L: new Head(this.quad, 'L', random) }
    this.#tails = ['tail1', 'tail2', 'tail3'].map((name) => this.quad.bones.at(name))
    this.chain = new Chain(den.reach, 32, den.floor)
    this.pose('rest', true)
    this.quad.place(den.bed.x, den.bed.z, den.bed.yaw)
    this.quad.springs.set(0, STANCES.rest.hips)
    this.quad.springs.set(1, STANCES.rest.chest)
    this.#solve(1 / 60)
    this.chain.lay(den.stone.x, den.stone.y, den.stone.z, this.hook[0], this.hook[1], this.hook[2])
  }

  get x() {
    return this.quad.x
  }

  get z() {
    return this.quad.z
  }

  begin(act: Act) {
    this.act = act
    this.age = 0
    this.#beat = 0
    this.#next = 0
  }

  get told() {
    return this.act === 'told'
  }

  pose(name: Stance, now = false) {
    if (this.stance === name && !now) return
    this.stance = name
    const { front, back } = STANCES[name]
    const { shiftX, shiftZ } = this.quad.gait
    for (let i = 0; i < 4; i++) {
      const [x, z] = i < 2 ? front : back
      shiftX[i] = i % 2 ? -x : x
      shiftZ[i] = z
    }
  }

  #reach(x: number, z: number) {
    const { stone, center, room, reach } = this.den
    let gx = x
    let gz = z
    for (let k = 0; k < 3; k++) {
      let dx = gx - stone.x
      let dz = gz - stone.z
      let d = Math.hypot(dx, dz)
      const most = reach - SIZE
      if (d > most) {
        gx = stone.x + (dx / d) * most
        gz = stone.z + (dz / d) * most
      }
      dx = gx - center.x
      dz = gz - center.z
      d = Math.hypot(dx, dz)
      if (d > room - 4.2) {
        gx = center.x + (dx / d) * (room - 4.2)
        gz = center.z + (dz / d) * (room - 4.2)
      }
      for (const rock of this.den.rocks) {
        dx = gx - rock.x
        dz = gz - rock.z
        d = Math.hypot(dx, dz) || 1
        const gap = rock.r + (rock.low ? BESIDE : SIZE)
        if (d < gap) {
          gx = rock.x + (dx / d) * gap
          gz = rock.z + (dz / d) * gap
        }
      }
    }
    this.goal.x = gx
    this.goal.z = gz
  }

  #wander() {
    const { center, stone, reach } = this.den
    for (let k = 0; k < 8; k++) {
      const a = this.#random() * TAU
      const d = 2 + this.#random() * (reach - SIZE - 2)
      this.#reach(stone.x + Math.cos(a) * d, stone.z + Math.sin(a) * d)
      if (Math.hypot(this.goal.x - this.x, this.goal.z - this.z) > 4) return
    }
    this.#reach(center.x, center.z)
  }

  #inside(x: number, z: number) {
    const { gate, bed } = this.den
    return (x - gate.x) * (bed.x - gate.x) + (z - gate.z) * (bed.z - gate.z) > 0
  }

  #front(car: Visitor) {
    const { stone, reach } = this.den
    const dx = car.x - stone.x
    const dz = car.z - stone.z
    const d = Math.hypot(dx, dz) || 1
    const far = clamp(d - 7.5, 5.5, reach - SIZE)
    this.#reach(stone.x + (dx / d) * far, stone.z + (dz / d) * far)
    return Math.hypot(this.goal.x - this.x, this.goal.z - this.z)
  }

  #walk(dt: number, speed: number, keen = false) {
    const { quad, goal } = this
    const { gate, bed } = this.den
    const deep = this.#inside(goal.x, goal.z)
    let gx = goal.x
    let gz = goal.z
    if (deep !== this.#inside(quad.x, quad.z)) {
      const long = Math.hypot(bed.x - gate.x, bed.z - gate.z) * (deep ? 1 : -1)
      gx = gate.x + ((bed.x - gate.x) / long) * 1.6
      gz = gate.z + ((bed.z - gate.z) / long) * 1.6
    }
    let dx = gx - quad.x
    let dz = gz - quad.z
    const d = Math.hypot(goal.x - quad.x, goal.z - quad.z)
    const long = Math.hypot(dx, dz) || 1
    dx /= long
    dz /= long
    for (const rock of this.den.rocks) {
      if (keen && rock.low) continue
      const rx = quad.x - rock.x
      const rz = quad.z - rock.z
      const gap = Math.hypot(rx, rz)
      const near = 1 - clamp((gap - rock.r - 2) / 3, 0, 1)
      if (near <= 0 || rx * dx + rz * dz > 0) continue
      const side = Math.sign(dx * rz - dz * rx) || 1
      dx += ((rx / gap) * 0.4 + (-rz / gap) * side * -0.9) * near
      dz += ((rz / gap) * 0.4 + (rx / gap) * side * -0.9) * near
    }
    const yaw = Math.atan2(-dx, -dz)
    const off = Math.abs(wrapAngle(yaw - quad.yaw))
    const arrive = clamp((d - 0.4) / (keen ? 5 : 2.2), 0, 1)
    quad.drive(dt, d < 0.5 ? 0 : speed * arrive * clamp(1.25 - off * 1.1, 0, 1), d < 0.9 ? quad.yaw : yaw, keen ? 7.5 : 3.2, keen ? 2.4 : 1.25)
    return d < 0.7
  }

  turn(dt: number, x: number, z: number, agile = 1.5) {
    const { quad } = this
    const yaw = Math.atan2(quad.x - x, quad.z - z)
    const off = wrapAngle(yaw - quad.yaw)
    quad.drive(dt, 0, Math.abs(off) < 0.12 ? quad.yaw : yaw, 4, agile)
    return Math.abs(off)
  }

  stay(dt: number, quick = 5) {
    this.quad.drive(dt, 0, this.quad.yaw, quick, 1)
  }

  run(dt: number, speed: number, quick = 6, stop = true) {
    return this.track.run(dt, this.quad, speed, quick, stop, 1.7, 3.2)
  }

  jump(x: number, z: number, yaw: number, rise: number, span: number, side = 1) {
    this.pose('stand')
    this.hop.begin(this.quad, x, z, yaw, rise, span, side)
  }

  rest(x: number, z: number, yaw: number) {
    this.hop.on = false
    this.quad.free(false)
    this.pose('stand', true)
    this.quad.place(x, z, yaw)
    this.chain.shut(true)
    this.tether = true
    this.#solve(1 / 60)
    const { stone } = this.den
    this.chain.lay(stone.x, stone.y, stone.z, this.hook[0], this.hook[1], this.hook[2])
  }

  honk(car: Visitor) {
    const far = Math.hypot(car.x - this.x, car.z - this.z)
    if (far > 60 || this.act === 'bark' || this.told) return
    this.#calm = 0
    if (this.act === 'sleep') return this.begin('wake')
    this.#side = this.#random() < 0.5 ? -1 : 1
    this.begin('tilt')
  }

  step(dt: number, car: Visitor) {
    this.#time += dt
    this.age += dt
    const { quad, heads } = this
    const far = car.here ? Math.hypot(car.x - this.x, car.z - this.z) : 1e3
    this.lonely = far > NOTICE ? this.lonely + dt : 0
    this.#calm = far < NOTICE && car.speed < 0.6 && car.hush > 1 ? this.#calm + dt : 0
    this.awake = clamp(this.awake + (this.act === 'sleep' ? -dt : dt) * 0.8, 0, 1)
    this.pace += ((this.act === 'sleep' ? 4.6 : this.act === 'bark' ? 1.6 : 2.7) - this.pace) * damp(1, dt)
    this.#breath += dt / this.pace
    const lungs = Math.sin(TAU * this.#breath)
    quad.breath = lungs * (this.act === 'sleep' ? 0.022 : 0.011)
    quad.tilt = quad.roll = quad.flex = quad.lean = quad.bend = 0
    this.wag = 0.12
    this.tail = 0
    for (const tag of TAGS) this.#ease(heads[tag])
    this[`_${this.act}`](dt, car, far, lungs)
    if (this.hop.on) {
      if (this.hop.step(dt, quad)) for (let i = 0; i < 4; i++) this.#out.dust(quad.gait.x[i], quad.gait.y[i], quad.gait.z[i], 1)
    } else this.#hold(dt)
    this.#solve(dt)
    this.#links(dt)
    if (this.act !== 'sleep') this.#steps()
  }

  #ease(head: Head) {
    head.roll = head.jaw = head.tongue = head.brow = head.ears = head.drop = head.tuck = head.shake = 0
    head.lid = head.tag === 'L' ? 0.42 : 0.04
    head.quick = 6.5
  }

  #mind(dt: number, tag: Tag, car: Visitor, far: number, keen: number) {
    const head = this.heads[tag]
    const own = this.#interest[tag]
    own.left -= dt
    if (own.left < 0) {
      own.left = 1.1 + this.#random() * 3.2
      own.kind = this.#random() < keen && far < 60 ? 1 : 0
      const a = this.quad.yaw + (this.#random() - 0.5) * 2 + (tag === 'R' ? -0.7 : tag === 'L' ? 0.7 : 0)
      const d = 8 + this.#random() * 14
      own.x = this.x - Math.sin(a) * d
      own.z = this.z - Math.cos(a) * d
      own.y = this.quad.y + 0.5 + this.#random() * 7
    }
    if (own.kind === 1) head.look(car.x, car.y + 0.8, car.z)
    else head.look(own.x, own.y, own.z)
  }

  _told(dt: number) {
    this.script?.(dt)
  }

  _sleep(dt: number, car: Visitor, far: number, lungs: number) {
    this.pose('rest')
    this.stay(dt)
    this.wag = 0
    this.tail = 0.9
    this.#shift -= dt
    if (this.#shift < 0) {
      this.#shift = 14 + this.#random() * 12
      this.#guard = this.#guard === 'M' ? 'R' : 'M'
    }
    const { heads } = this
    for (const tag of TAGS) {
      const head = heads[tag]
      const watch = tag === this.#guard
      head.quick = 2.6
      head.drop = watch ? 0.74 : 1
      head.lid = watch ? 0.5 + 0.25 * Math.sin(this.#time * 0.5) : 1
      head.ears = watch ? 0.25 : -0.35
      head.face(tag === 'R' ? -0.62 : tag === 'L' ? 0.62 : Math.sin(this.#time * 0.11) * 0.12, watch ? -0.02 : 0.012 * lungs)
      head.roll = watch ? 0 : tag === 'L' ? -0.12 : 0.1
      if (tag === 'L') head.jaw = clamp(lungs, 0, 1) * 0.16
    }
    const breathing = lungs > 0.2
    if (breathing && !this.#snored) {
      const { mouth, way } = heads.L
      this.#out.sound('dogSnore', mouth[0], mouth[1], mouth[2], 0.8, 0.96 + this.#random() * 0.08)
      this.#out.gust(mouth[0] + way[0] * 1.2, mouth[1], mouth[2] + way[2] * 1.2, 0.35)
    }
    this.#snored = breathing
    if (far < HEAR * (car.speed > 6 ? 1 : 0.6)) this.begin('wake')
  }

  _wake(dt: number, car: Visitor, far: number) {
    const { heads, age } = this
    this.stay(dt)
    this.pose(age < 0.9 ? 'rest' : age < 1.5 ? 'sit' : 'stand')
    const up = age > 0.25
    heads[this.#guard].drop = up ? 0 : 0.7
    heads[this.#guard].ears = 0.9
    if (up) heads[this.#guard].look(car.x, car.y + 1, car.z)
    const other = heads[this.#guard === 'M' ? 'R' : 'M']
    other.drop = age > 0.8 ? 0 : 1
    other.lid = age > 0.7 ? 0.1 : 1
    other.ears = age > 0.8 ? 0.7 : -0.3
    if (age > 0.8) other.look(car.x, car.y + 1, car.z)
    heads.L.drop = clamp(1.5 - age * 0.7, 0, 1)
    heads.L.lid = age > 2.2 ? 0.45 : 1
    heads.L.jaw = ease(1.7, 2.1, age) * (1 - ease(2.6, 3, age))
    if (age > 3) this.begin(far < NOTICE ? 'charge' : 'idle')
  }

  _charge(dt: number, car: Visitor, far: number) {
    const { heads, age, quad, den } = this
    const { stone, reach } = den
    this.pose('stand')
    this.wag = 0.5
    this.tail = 0.5
    for (const tag of TAGS) {
      const head = heads[tag]
      head.look(car.x, car.y + 0.8, car.z)
      head.brow = 0.7
      head.jaw = tag === 'L' ? 0 : 0.3
      head.tongue = tag === 'M' ? 0.8 : 0.2
      head.quick = 8
    }
    if (this.#yanked) {
      this.#yanked += dt
      this.stay(dt)
      heads.L.lid = 0.1
      for (const tag of TAGS) heads[tag].jaw = 0
      if (this.#yanked > 0.6) quad.gait.loft = 1
      if (this.#yanked < 1) return
      this.#yanked = 0
      this.#next = 0
      return this.begin(far < NOTICE + 8 ? 'watch' : 'idle')
    }
    const left = this.#front(car)
    const tight = Math.hypot(this.goal.x - stone.x, this.goal.z - stone.z) > reach - SIZE - 0.6
    if (tight && left < 6) {
      const d = Math.hypot(this.goal.x - stone.x, this.goal.z - stone.z)
      this.goal.x += ((this.goal.x - stone.x) / d) * 7
      this.goal.z += ((this.goal.z - stone.z) / d) * 7
    }
    const there = this.#walk(dt, 8.5, true)
    const room = reach - TIGHT - Math.hypot(quad.x - Math.sin(quad.yaw) * 2.5 - stone.x, quad.z - Math.cos(quad.yaw) * 2.5 - stone.z)
    if (!this.#creak && quad.speed > 3 && room < quad.speed * 0.44) {
      this.#creak = true
      this.#tauten = 2.5
      this.#out.sound('chainTaut', stone.x, stone.y, stone.z)
    }
    if (there || age > 9) {
      this.#creak = false
      this.begin(far < NOTICE + 8 ? 'watch' : 'idle')
    }
  }

  #yank() {
    const { quad, heads } = this
    const { gait } = quad
    this.#yanked = 0.001
    this.#creak = false
    quad.speed = -1.1
    gait.loft = 1.7
    for (let i = 0; i < 4; i++) gait.spring(i)
    quad.springs.kick(1, 3.4)
    quad.springs.kick(6, 4.5)
    quad.springs.kick(10, 1.3)
    for (const tag of TAGS) heads[tag].springs.kick(1, tag === 'M' ? 7 : 5)
    for (let i = 0; i < 2; i++) this.#out.dust(gait.x[i], gait.y[i], gait.z[i], 1.2)
    this.#out.gust(quad.x, quad.y + 0.4, quad.z, 0.5)
  }

  _idle(dt: number, car: Visitor, far: number) {
    this.pose('stand')
    this.stay(dt)
    this.#mind(dt, 'R', car, far, 0.7)
    this.#mind(dt, 'M', car, far, 0.3)
    this.doze(dt)
    this.wag = 0.3
    if (far < NOTICE) return this.begin(this.#front(car) > 5 ? 'charge' : 'watch')
    if (this.age < 2 + this.#next) return
    if (this.lonely > 50 && this.#random() < 0.75) return this.begin('home')
    const dice = this.#random()
    this.#side = this.#random() < 0.5 ? -1 : 1
    this.begin(dice < 0.6 ? 'patrol' : dice < 0.75 ? 'yawn' : dice < 0.88 ? 'itch' : 'shake')
    if (this.act === 'patrol') this.#wander()
  }

  doze(dt: number) {
    const { L } = this.heads
    L.lid = 0.86 + 0.14 * Math.sin(this.#time * 0.33)
    L.face(0.3 + Math.sin(this.#time * 0.4) * 0.1, -0.42 + Math.sin(this.#time * 0.9) * 0.05)
    L.roll = -0.12
    L.quick = 3
  }

  _patrol(dt: number, car: Visitor, far: number) {
    this.pose('stand')
    const there = this.#walk(dt, 2.3)
    const { heads, age } = this
    this.wag = 0.35
    this.#mind(dt, 'R', car, far, 0.35)
    this.doze(dt)
    const nose = Math.sin(age * 0.7) > -0.2
    if (nose) {
      heads.M.face(Math.sin(age * 1.3) * 0.35, -0.95)
      heads.M.drop = 0.32
      heads.M.quick = 5
    } else this.#mind(dt, 'M', car, far, 0.3)
    if (far < NOTICE && age > 1) return this.begin('watch')
    if (!there && age < 16) return
    this.begin(this.#random() < 0.7 ? 'sniff' : 'idle')
    this.#next = 1 + this.#random() * 3
  }

  _home(dt: number, car: Visitor, far: number) {
    const { bed } = this.den
    const { heads, age } = this
    this.pose('stand')
    this.goal.x = bed.x + Math.sin(bed.yaw) * 0.5
    this.goal.z = bed.z + Math.cos(bed.yaw) * 0.5
    const there = this.#walk(dt, 2.2)
    this.wag = 0.2
    this.tail = 0.4
    this.doze(dt)
    this.#mind(dt, 'R', car, far, 0.2)
    heads.R.lid = 0.45
    heads.M.face(Math.sin(age * 0.9) * 0.2, -0.45)
    heads.M.lid = 0.4
    if (far < NOTICE && age > 1) return this.begin('watch')
    if (!there && age < 30) return
    this.begin('curl')
  }

  _curl(dt: number, _car: Visitor, far: number) {
    const { heads, age, quad } = this
    const { bed } = this.den
    this.pose('stand')
    const turn = age < 5.2
    if (turn) {
      this.quad.drive(dt, 0, quad.yaw + 1.1 * this.#side, 4, 1.25)
      heads.R.face(-0.5 + this.#side * 0.4, -0.95)
      heads.M.face(this.#side * 0.6, -0.95)
      heads.M.drop = heads.R.drop = 0.35
    }
    this.doze(dt)
    heads.L.lid = 1
    if (far < NOTICE * 0.7) return this.begin('watch')
    if (turn) return
    const off = wrapAngle(bed.yaw - quad.yaw)
    quad.drive(dt, 0, bed.yaw, 4, 1.2)
    if (Math.abs(off) < 0.14 || age > 14) this.begin('sleep')
  }

  _sniff(dt: number, car: Visitor, far: number) {
    this.pose('stand')
    this.stay(dt)
    const { heads, age } = this
    this.quad.chest = -0.3
    for (const tag of ['R', 'M'] as const) {
      const head = heads[tag]
      head.face((tag === 'R' ? -0.42 : 0.05) + Math.sin(age * (tag === 'R' ? 1.4 : 1.9)) * 0.22, -1.02 + Math.sin(age * 15) * 0.025)
      head.drop = 0.45
      head.ears = -0.1
    }
    this.doze(dt)
    this.wag = 0.5
    this.quad.chest = 0
    if (far < NOTICE) return this.begin('watch')
    if (age > 3.4) this.begin('idle')
  }

  _yawn(dt: number, car: Visitor, far: number) {
    const { heads, age, quad } = this
    this.stay(dt)
    const long = age < 2.6
    this.pose(long && age > 0.2 ? 'bow' : 'stand')
    TAGS.forEach((tag, i) => {
      const head = heads[tag]
      const k = ease(0.5 + i * 0.35, 1 + i * 0.35, age) * (1 - ease(1.7 + i * 0.35, 2.1 + i * 0.35, age))
      head.jaw = k * 1.1
      head.lid = Math.max(tag === 'L' ? 0.5 : 0.05, k)
      head.face(tag === 'R' ? -0.4 : tag === 'L' ? 0.4 : 0, k * 0.5)
      head.ears = -k * 0.8
      head.tongue = k * 0.8
    })
    this.tail = -0.3
    quad.flex = long ? 0.1 : 0
    if (age > 3.6) this.begin(far < NOTICE ? 'watch' : 'idle')
  }

  _shake(dt: number, _car: Visitor, far: number) {
    const { age, quad, heads } = this
    this.pose('stand')
    this.stay(dt)
    const k = ease(0.1, 0.35, age) * (1 - ease(1.1, 1.6, age))
    quad.roll = Math.sin(age * 23) * 0.17 * k
    quad.stiff = 20
    for (const tag of TAGS) {
      heads[tag].shake = k * 0.8
      heads[tag].lid = Math.max(heads[tag].lid, k)
      heads[tag].face(tag === 'R' ? -0.36 : tag === 'L' ? 0.36 : 0, -0.1)
    }
    if (age > 1.9) {
      quad.stiff = 7
      this.begin(far < NOTICE ? 'watch' : 'idle')
    }
  }

  _itch(dt: number, _car: Visitor, far: number) {
    const { age, quad, heads } = this
    this.stay(dt)
    this.pose(age < 4.4 ? 'sit' : 'stand')
    const on = ease(1.1, 1.5, age) * (1 - ease(3.8, 4.2, age))
    quad.roll = -0.12 * on
    quad.bend = -0.3 * on
    const beat = Math.sin(age * 27)
    this.scratching = on
    this.beat = beat
    heads.R.face(-0.55, -0.1 + 0.1 * on)
    heads.R.roll = -0.55 * on + beat * 0.05 * on
    heads.R.lid = 0.1 + 0.75 * on
    heads.R.tongue = on * 0.7
    heads.R.jaw = on * 0.3
    heads.M.look(quad.x, quad.y + 6, quad.z - 10)
    this.doze(dt)
    if (age > 5) {
      this.scratching = 0
      this.begin(far < NOTICE ? 'watch' : 'idle')
    }
  }

  scratching = 0
  beat = 0

  _tilt(dt: number, car: Visitor) {
    const { heads, age } = this
    if (this.stance !== 'lie') this.pose('stand')
    this.stay(dt)
    TAGS.forEach((tag, i) => {
      const head = heads[tag]
      const k = ease(0.08 + i * 0.09, 0.4 + i * 0.09, age) * (1 - ease(1.5, 1.8, age))
      head.look(car.x, car.y + 0.8, car.z)
      head.roll = 0.52 * k * this.#side
      head.ears = 1 * k
      head.brow = -0.8 * k
      head.lid = 0
      head.quick = 11
    })
    this.wag = 0.8
    if (age > 2) this.begin('watch')
  }

  _watch(dt: number, car: Visitor, far: number) {
    const { heads, age } = this
    this.pose('stand')
    const left = this.#front(car)
    this.#follow = left > (this.#follow ? 1.2 : 3.4) && far > 8
    let off = 0
    if (this.#follow) {
      if (left > 9 && age > 0.6) return this.begin('charge')
      this.#walk(dt, clamp(left, 1.6, 4.4))
      off = Math.abs(wrapAngle(Math.atan2(this.x - car.x, this.z - car.z) - this.quad.yaw))
    } else off = this.turn(dt, car.x, car.z)
    for (const tag of TAGS) {
      const head = heads[tag]
      head.look(car.x, car.y + 0.8, car.z)
      head.ears = tag === 'L' ? 0 : 0.55
      head.brow = tag === 'R' ? 0.8 : 0.25
      head.quick = tag === 'L' ? 3.4 : 8
    }
    heads.L.lid = 0.45
    this.wag = 0.25
    if (far > NOTICE + 8 && age > 2) return this.begin('idle')
    if (this.#calm > 9) return this.begin('flop')
    if (far < BARK && off < 0.4 && age > 0.7 + this.#next && (this.#barks === 0 || car.speed > 0.8)) return this.begin('bark')
  }

  _bark(dt: number, car: Visitor, far: number) {
    const { heads, age, quad } = this
    this.pose('stand')
    this.turn(dt, car.x, car.z)
    quad.chest = -0.12
    for (const tag of TAGS) {
      heads[tag].look(car.x, car.y + 0.8, car.z)
      heads[tag].brow = 0.9
      heads[tag].ears = 0.3
      heads[tag].quick = 9
    }
    const wind = 0.45
    if (this.#beat < 3 && age > wind + BEATS[this.#beat]) {
      const i = this.#beat++
      const head = heads[TAGS[i]]
      const { mouth } = head
      head.speak(VOICE[i])
      const dx = car.x - mouth[0]
      const dy = car.y + 0.7 - mouth[1]
      const dz = car.z - mouth[2]
      const d = Math.hypot(dx, dy, dz) || 1
      this.#out.sound(NAMES[i], mouth[0], mouth[1], mouth[2])
      this.#out.ring(TAGS[i], mouth[0], mouth[1], mouth[2], dx / d, dy / d, dz / d, i === 2 ? 1.5 : 1)
      quad.springs.kick(1, i === 2 ? 3.4 : 2)
      quad.springs.kick(10, i === 2 ? 1.1 : 0.6)
      this.heat = Math.max(this.heat, i === 2 ? 1 : 0.7)
    }
    heads.L.lid = this.#beat < 2 ? 0.6 : 0.05
    if (age < 2.6) return
    this.#barks++
    this.begin(far < NOTICE + 8 ? 'watch' : 'idle')
    this.#next = 5 + this.#random() * 5
  }

  _flop(dt: number, car: Visitor, far: number) {
    const { heads, age, quad } = this
    this.stay(dt)
    this.pose(age < 0.7 ? 'bow' : 'lie')
    this.#barks = 0
    const near = far < 9
    this.wag = near ? 1.5 : 1.1
    this.tail = -0.15
    quad.roll = near ? Math.sin(age * 2.1) * 0.05 : 0
    TAGS.forEach((tag, i) => {
      const head = heads[tag]
      head.look(car.x, car.y + 0.6, car.z)
      const t = Math.sin(age * 0.8 + i * 2.1)
      head.roll = ease(0.25, 0.8, t) * 0.4 * (i - 1 || 1)
      head.tongue = ease(0.6, 1.4, age) * (0.75 + 0.25 * Math.sin(age * 7 + i))
      head.jaw = head.tongue * 0.38 + 0.05 * Math.sin(age * 9 + i * 2)
      head.brow = -0.75
      head.ears = 0.15
      head.lid = tag === 'L' ? 0.5 : near ? 0.35 : 0.05
    })
    if (near) {
      this.#next -= dt
      if (this.#next < 0) {
        this.#next = 0.9
        const { mouth } = heads[TAGS[Math.floor(this.#random() * 3)]]
        this.#out.stars(mouth[0], mouth[1] + 1.4, mouth[2], 3)
      }
    }
    if (car.speed > 1.6 && age > 1.2) this.begin('watch')
    if (far > NOTICE + 6) this.begin('idle')
  }

  #hold(dt: number) {
    const { quad } = this
    const { stone, reach } = this.den
    if (this.tether) {
      const c = Math.cos(quad.yaw)
      const s = Math.sin(quad.yaw)
      const cx = quad.x - s * 2.5
      const cz = quad.z - c * 2.5
      const dx = cx - stone.x
      const dz = cz - stone.z
      const d = Math.hypot(dx, dz)
      const most = reach - (this.act === 'charge' ? TIGHT : 1.4) - clamp((this.chain.pull - 0.045) * 14, 0, 3)
      if (d > most) {
        quad.x -= (dx / d) * (d - most)
        quad.z -= (dz / d) * (d - most)
        if (this.act === 'charge' && !this.#yanked && quad.speed > 2.5) this.#yank()
      }
    }
    for (const rock of this.den.rocks) {
      if (rock.low) continue
      const dx = quad.x - rock.x
      const dz = quad.z - rock.z
      const d = Math.hypot(dx, dz)
      const gap = rock.r + 1.9
      if (d >= gap) continue
      const out = (gap - d) * damp(8, dt)
      quad.x += (dx / d) * out
      quad.z += (dz / d) * out
    }
    const stance = STANCES[this.stance]
    quad.hips = stance.hips
    quad.chest += stance.chest
    quad.lean += stance.lean
  }

  #solve(dt: number) {
    const { quad, heads } = this
    const { bones } = quad
    quad.trunk(dt)
    quad.chest = 0
    const beat = lerp(5, 11, clamp(this.wag, 0, 1))
    this.#wagged += dt * beat
    const sweep = this.#springs.pull(0, this.wag, 6, 1, dt) * Math.sin(this.#wagged) * 0.5
    const tail = this.#springs.pull(1, this.tail, 6, 0.8, dt)
    const [a, b, c] = this.#tails
    bones.spin(a, sweep, tail * 0.7 - 0.05, 0)
    bones.spin(b, sweep * 0.8 * Math.cos(0.4), tail * 0.45, sweep * 0.3)
    bones.spin(c, Math.sin(this.#wagged - 0.8) * 0.4 * this.#springs.at[0], tail * 0.3, 0)
    for (const i of this.#tails) bones.follow(i)
    for (const tag of TAGS) heads[tag].step(dt)
    bones.solve(6)
    quad.legs(dt)
    this.heat *= 1 - damp(1.6, dt)
    this.#knot(dt)
  }

  #knot(dt: number) {
    const { quad, hook, lumps } = this
    const { bones } = quad
    const c = Math.cos(quad.yaw)
    const s = Math.sin(quad.yaw)
    const collar = this.heads.M.collar
    bones.carry(collar, COLLAR.x, COLLAR.y, COLLAR.z, v)
    bones.way(collar, COLLAR.ax, COLLAR.ay, COLLAR.az, w)
    const { at, count, loose } = this.chain
    const n = count - 3
    const dx = at[n * 3] - quad.x
    const dz = at[n * 3 + 2] - quad.z
    let gx = loose ? 0 : dx * c - dz * s - v[0]
    let gy = loose ? -1 : at[n * 3 + 1] - quad.y - v[1]
    let gz = loose ? 0 : dx * s + dz * c - v[2]
    const along = gx * w[0] + gy * w[1] + gz * w[2]
    gx -= w[0] * along
    gy -= w[1] * along
    gz -= w[2] * along
    const size = Math.hypot(gx, gy, gz) || 1
    const soft = damp(5, dt)
    const ring = this.#ring
    ring[0] += (gx / size - ring[0]) * soft
    ring[1] += (gy / size - ring[1]) * soft
    ring[2] += (gz / size - ring[2]) * soft
    const long = Math.hypot(ring[0], ring[1], ring[2]) || 1
    const mx = v[0] + (ring[0] / long) * COLLAR.r
    const my = v[1] + (ring[1] / long) * COLLAR.r
    const mz = v[2] + (ring[2] / long) * COLLAR.r
    hook[0] = quad.x + mx * c + mz * s
    hook[1] = quad.y + my
    hook[2] = quad.z - mx * s + mz * c
    const { p } = bones
    const chest = quad.torso * 3
    this.#lump(lumps[0], p[chest], p[chest + 1], p[chest + 2] - 0.4, 1.62, c, s)
    this.#lump(lumps[1], p[chest] * 0.5 + p[0] * 0.5, p[chest + 1] * 0.5 + p[1] * 0.5, p[chest + 2] * 0.5 + p[2] * 0.5, 1.3, c, s)
    this.#lump(lumps[2], p[0], p[1], p[2], 1.36, c, s)
    const head = this.heads.M.bone * 3
    this.#lump(lumps[3], p[head], p[head + 1], p[head + 2] - 0.3, 1.05, c, s)
  }

  #lump(lump: Lump, x: number, y: number, z: number, r: number, c: number, s: number) {
    lump.x = this.quad.x + x * c + z * s
    lump.y = this.quad.y + y
    lump.z = this.quad.z - x * s + z * c
    lump.r = r
  }

  #links(dt: number) {
    const { chain, hook, lumps } = this
    const { stone } = this.den
    chain.step(dt, stone.x, stone.y, stone.z, hook[0], hook[1], hook[2], lumps)
    this.#clink -= dt
    if (chain.stir > 0.9 && this.#clink < 0) {
      this.#clink = 0.5 + this.#random() * 0.7
      const n = Math.floor(chain.count * 0.6) * 3
      this.#out.sound('chainClink', chain.at[n], chain.at[n + 1], chain.at[n + 2], clamp(chain.stir * 0.3, 0.15, 0.8), 0.92 + this.#random() * 0.2)
    }
    const taut = chain.pull > 0.02
    if (taut && this.#tauten <= 0) this.#out.sound('chainTaut', stone.x, stone.y, stone.z)
    this.#tauten = taut ? 2.5 : this.#tauten - dt
  }

  #steps() {
    const { gait } = this.quad
    for (let i = 0; i < 4; i++) if (gait.landed[i] && this.quad.speed > 4) this.#out.dust(gait.x[i], gait.y[i], gait.z[i], 0.7)
  }
}
