import type { MagicName } from '../../audio/magic.ts'
import { Springs } from '../../wings/beasts/spring.ts'
import { TAU, clamp, damp, ease, lerp, wrapAngle } from '../../wings/math.ts'
import type { Visitor } from '../dog/dog.ts'
import { rounded, type Forest, type Leap as Bridge, type Perch, type Step, type Trail } from '../forest.ts'
import type { Cast } from '../pack.ts'
import type { Ground } from '../shove.ts'
import { detour, shun } from '../shun.ts'
import { Runner } from '../skin/runner.ts'
import { Track } from '../track.ts'
import { WOLF } from './build.ts'
import { Face } from './face.ts'
import { Leap } from './leap.ts'

export type Deed = 'gone' | 'perch' | 'shadow' | 'cross' | 'come' | 'near' | 'circle' | 'smell' | 'stare' | 'snarl' | 'leave' | 'dome' | 'told'

export interface Guest extends Visitor {
  fx: number
  fz: number
  s: number
  off: number
  along: 1 | -1
  depth: number
  lens: { x: number; y: number; z: number }
}

export interface Voice {
  sound(name: MagicName, x: number, y: number, z: number, volume?: number, rate?: number): void
  smoke(x: number, y: number, z: number, size: number, vx: number, vy: number, vz: number, life: number): void
  breath(x: number, y: number, z: number, size: number, vx: number, vy: number, vz: number, life: number): void
  dust(x: number, y: number, z: number, size: number): void
  heed(x: number, y: number, z: number): void
}

type Stance = 'stand' | 'stalk' | 'sit' | 'crouch'

const STANCES: Record<Stance, { hips: number; chest: number; front: [number, number]; back: [number, number]; lean: number }> = {
  stand: { hips: 0, chest: 0, front: [0, 0], back: [0, 0], lean: 0 },
  stalk: { hips: -0.3, chest: -0.46, front: [0, -0.12], back: [0, 0.1], lean: 0 },
  sit: { hips: -1.42, chest: 0.02, front: [-0.04, 0.42], back: [0.14, -0.62], lean: 0.1 },
  crouch: { hips: -0.42, chest: -0.72, front: [0.02, -0.2], back: [0, -0.1], lean: 0.12 }
}
const BODY = 0.8
const RUN = 15.5
const NEARER = [10.5, 8, 5.6]
const ASIDE = [3.4, 3.3, 2.9]
const TAILS = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5'] as const
const HOWL = 5.2
const HOOD = 4.55
const SIDE = 3.7
const LONG = 6.3
const BACK = 4.6
const SEEK = 700
const CLOSE = { from: 5.5, least: 11, most: 24 }
const STRIDE = 0.2
const CORNER = 1.95
const AHEAD = 2.9
const FLANK = 1.85
const SONG = [0.7, 2.4]

export class Wolf {
  readonly quad: Runner
  readonly face: Face
  readonly leap = new Leap()
  readonly forest: Forest
  act: Deed = 'gone'
  age = 0
  veil = 1
  hide = true
  heat = 0.4
  ghost = 0
  told = false
  stance: Stance = 'stand'
  readonly #out: Voice
  readonly #random: () => number
  readonly #tails: number[]
  readonly #blades: number[]
  readonly #springs = new Springs(10)
  readonly #seat = { x: 0, z: 0 }
  readonly #spot = { x: 0, z: 0, yaw: 0 }
  #rock: Perch | null = null
  readonly track = new Track()
  script: ((dt: number) => void) | null = null
  #trail: Trail | null = null
  #bridge: Bridge | null = null
  #step: Step | null = null
  #far: Step | null = null
  #time = 0
  #rest = 1.2
  #howled = 1e3
  #answers = 0
  #breath = 0
  #sent = false
  #turned = 0
  #angry = 0
  #beat = 0
  #lost = 0
  #from: Deed = 'near'
  #puffs = 0
  #last: Deed = 'perch'
  #song: Perch | null = null

  constructor(cast: Cast, forest: Forest, ground: Ground, out: Voice, random: () => number) {
    this.forest = forest
    this.#out = out
    this.#random = random
    const floor = (x: number, z: number) => {
      const rock = this.#rock
      return rock && Math.hypot(x - rock.x, z - rock.z) < 2.7 ? rock.y : ground(x, z)
    }
    this.quad = new Runner(cast, WOLF, floor)
    this.face = new Face(this.quad, random)
    this.#tails = TAILS.map((name) => this.quad.bones.at(name))
    this.#blades = ['bladeR', 'bladeL'].map((name) => this.quad.bones.at(name))
    this.quad.place(forest.rocks[0]?.foot.x ?? 280, forest.rocks[0]?.foot.z ?? -130, 0)
  }

  get here() {
    return this.act !== 'gone'
  }

  begin(act: Deed) {
    this.act = act
    this.age = 0
    this.#beat = 0
  }

  vanish(rest = 5 + this.#random() * 7) {
    this.hide = true
    this.#rest = rest
  }

  appear(x: number, z: number, yaw: number, rock: Perch | null = null) {
    this.#rock = rock
    this.leap.on = false
    this.quad.free(false)
    this.#pose('stand', true)
    this.quad.place(x, z, yaw)
    this.veil = 1
    this.hide = false
  }

  pose(name: Stance) {
    this.#pose(name)
  }

  #pose(name: Stance, now = false) {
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

  route(x: number, z: number, viaX = NaN, viaZ = NaN) {
    const { wild } = this.forest
    const { quad } = this
    const has = !Number.isNaN(viaX)
    if (!wild.path(quad.x, quad.z, has ? viaX : x, has ? viaZ : z, BODY, 1.6, undefined, SEEK)) return false
    this.#trail = null
    let points = rounded(wild, wild.route, wild.size)
    if (has) {
      const grown = new Float32Array(points.length + 2)
      grown.set(points)
      grown.set([x, z], points.length)
      points = grown
    }
    this.track.set(points)
    return true
  }

  ride(trail: Trail, dir: 1 | -1) {
    this.#trail = trail
    this.track.set(trail.points, dir)
    this.track.seek(this.quad.x, this.quad.z)
  }

  run(dt: number, speed: number, quick = 11, stop = true) {
    const left = this.track.run(dt, this.quad, speed, quick, stop)
    this.#keep()
    return left
  }

  #keep(r = BODY - 0.1) {
    const { quad } = this
    if (this.#rock || !this.forest.wild.push(quad.x, quad.z, r, this.#seat)) return
    quad.x = this.#seat.x
    quad.z = this.#seat.z
  }

  turn(dt: number, x: number, z: number, agile = 1.9) {
    const { quad } = this
    const yaw = Math.atan2(quad.x - x, quad.z - z)
    const off = wrapAngle(yaw - quad.yaw)
    quad.drive(dt, 0, Math.abs(off) < 0.1 ? quad.yaw : yaw, 9, agile)
    if (quad.speed > 0.05) this.#keep(0.6)
    return Math.abs(off)
  }

  stay(dt: number) {
    this.quad.drive(dt, 0, this.quad.yaw, 9, 1)
  }

  jump(x: number, y: number, z: number, pace: number, rise = 1) {
    this.leap.begin(this.quad, x, y, z, pace, rise)
    this.#out.dust(this.quad.x, this.quad.y, this.quad.z, 0.8)
  }

  honk(car: Guest) {
    if (!this.here || this.hide || this.act === 'told') return
    this.#angry = 1.6
    if (Math.hypot(car.x - this.quad.x, car.z - this.quad.z) > 45) return
    const { mouth } = this.face
    this.#out.sound('wolfGrowl', mouth[0], mouth[1], mouth[2])
    if (this.act !== 'near' && this.act !== 'circle' && this.act !== 'smell' && this.act !== 'stare') return
    this.#from = this.#from === 'leave' ? 'leave' : this.act
    this.begin('snarl')
  }

  burst() {
    if (!this.here || this.veil > 0.6) return
    const { quad } = this
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU
      const c = Math.cos(a)
      const s = Math.sin(a)
      this.#out.smoke(quad.x + c * 0.8, quad.y + 0.5 + (i % 4) * 0.5, quad.z + s * 0.8, 1.1, c * 4 + quad.vx * 0.3, 1.2, s * 4 + quad.vz * 0.3, 1.3)
    }
    this.vanish(14)
    this.veil = 0.7
  }

  sigh() {
    const { mouth, way } = this.face
    for (let i = 0; i < 5; i++) this.#out.breath(mouth[0], mouth[1], mouth[2], 0.3 + i * 0.05, way[0] * (2 + i * 0.7), 0.3 - i * 0.05, way[2] * (2 + i * 0.7), 1.4)
  }

  look(car: Guest) {
    this.face.look(car.x, car.y + 1.2, car.z)
  }

  step(dt: number, car: Guest) {
    this.#time += dt
    this.age += dt
    this.#howled += dt
    this.#rest -= dt
    this.#angry = Math.max(0, this.#angry - dt)
    const { quad, face } = this
    const goal = this.hide ? 1 : this.ghost
    const fade = dt * (this.hide ? 1.25 : 1.5)
    this.veil += clamp(goal - this.veil, -fade, fade)
    if (this.#answers > 0) this.#answer(dt)
    if (this.act === 'gone') {
      if (this.#rest < 0 && !this.told) this.#choose(car)
      if (this.act === 'gone') return
    } else if (this.hide && this.veil >= 1) {
      this.begin('gone')
      this.#rock = null
      this.leap.on = false
      quad.free(false)
      return
    }
    quad.tilt = quad.roll = quad.flex = quad.lean = quad.bend = 0
    quad.stiff = 9
    face.quick = 7
    face.roll = 0
    face.jaw = 0
    face.lid = 0
    face.rise = 0
    face.ears = 0.5
    face.snarl = 0
    face.hackle = 0.15
    if (car.speed > 3 && !this.leap.on && !this.told && Math.abs(quad.y - car.y) < 2.2 && Math.hypot(quad.x - car.x, quad.z - car.z) < 2.7) this.burst()
    this[`_${this.act}`](dt, car)
    if (this.#angry > 0) {
      face.snarl = Math.max(face.snarl, ease(0, 0.3, this.#angry))
      face.ears = -1
      face.hackle = 1
    }
    if (this.leap.on) {
      if (this.leap.step(dt, quad)) {
        if (this.act === 'cross') this.age = 0
        this.#land()
      }
    } else {
      const own = STANCES[this.stance]
      quad.hips = own.hips
      quad.chest = own.chest
      quad.lean += own.lean
    }
    this.#solve(dt)
    this.#live(dt)
  }

  #land() {
    const { quad } = this
    if (this.#rock && Math.hypot(quad.x - this.#rock.x, quad.z - this.#rock.z) > 2.7) this.#rock = null
    this.#out.dust(quad.x - Math.sin(quad.yaw) * 1.2, quad.y, quad.z - Math.cos(quad.yaw) * 1.2, 1.1)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + this.#time
      this.#out.smoke(quad.x + Math.cos(a) * 0.7, quad.y + 0.3, quad.z + Math.sin(a) * 0.7, 0.7, Math.cos(a) * 2, 0.5, Math.sin(a) * 2, 0.9)
    }
  }

  #solve(dt: number) {
    const { quad, face } = this
    const { bones, gait } = quad
    const s = this.#springs
    quad.trunk(dt)
    const fast = clamp(quad.speed / 12, 0, 1)
    const sway = Math.sin(this.#time * lerp(1.1, 5, fast)) * lerp(0.13, 0.05, fast)
    const turn = s.pull(0, clamp(-quad.spin * 0.3, -0.6, 0.6), 6, 0.6, dt)
    const up = s.pull(1, this.leap.on ? 0.15 : lerp(face.hackle > 0.6 ? -0.45 : 0.24, -0.32, fast), 5, 0.7, dt)
    const lag = s.pull(2, turn, 4.5, 0.5, dt)
    this.#tails.forEach((bone, k) => {
      const t = k / 4
      bones.spin(bone, lerp(turn, lag, t) * 0.5 + sway * (0.5 + t) * Math.cos(k * 0.7), up * (0.75 - t * 0.55) - (k > 2 ? 0.16 * (1 - fast) : 0), lag * 0.2)
      bones.follow(bone)
    })
    for (let i = 0; i < 2; i++) {
      const load = gait.air[i] > 0 ? -0.05 : 0.02 + (this.stance === 'stalk' ? 0.15 : 0.05) * clamp(quad.speed, 0, 1)
      bones.lift[this.#blades[i] * 3 + 1] = s.pull(3 + i, this.leap.on ? 0 : load, 12, 0.9, dt)
    }
    face.step(dt)
    bones.solve(3)
    quad.legs(dt)
  }

  #live(dt: number) {
    const { quad, face } = this
    const { mouth, way } = face
    const fast = clamp(quad.speed / 10, 0, 1)
    this.#breath += dt / lerp(3.4, 0.62, fast)
    const lungs = Math.sin(TAU * this.#breath)
    quad.breath = lungs * 0.012
    const out = lungs < -0.25
    if (out && !this.#sent && this.veil < 0.5) {
      const n = fast > 0.4 ? 1 : 2
      for (let i = 0; i < n; i++) this.#out.breath(mouth[0], mouth[1], mouth[2], 0.24 + 0.1 * i, way[0] * (1.6 + i) + quad.vx * 0.6, 0.35, way[2] * (1.6 + i) + quad.vz * 0.6, 1.1 + 0.3 * i)
    }
    this.#sent = out
    this.#puffs += dt * (0.7 + quad.speed * 0.55 + (this.veil > 0.02 && this.veil < 0.98 ? 26 : 0))
    while (this.#puffs > 1) {
      this.#puffs--
      const tail = this.#random() < 0.45
      const c = Math.cos(quad.yaw)
      const s = Math.sin(quad.yaw)
      const fading = this.veil > 0.02 && this.veil < 0.98
      const z = tail ? 2.6 + this.#random() * 1.6 : fading ? (this.#random() - 0.5) * 4 : this.#random() < 0.5 ? -1.1 : 1.5
      const y = tail ? 1.5 : fading ? 0.5 + this.#random() * 2.2 : 0.35
      const x = (this.#random() - 0.5) * 0.9
      this.#out.smoke(quad.x + x * c + z * s, quad.y + y, quad.z - x * s + z * c, fading ? 0.8 : 0.5, quad.vx * 0.22, 0.45 + this.#random() * 0.5, quad.vz * 0.22, 0.8 + this.#random() * 0.7)
    }
    if (this.act !== 'told') this.heat += (0.45 + 0.2 * Math.sin(this.#time * 0.8) + face.snarl * 0.8 - this.heat) * damp(3, dt)
  }

  #answer(dt: number) {
    const before = this.#answers
    this.#answers -= dt
    for (const [when, a, rate] of [[2.4, 0.6, 1.04], [0.9, 2.5, 0.92]] as const) {
      if (before <= when || this.#answers > when) continue
      const x = this.quad.x + Math.cos(a + this.#time) * 190
      const z = this.quad.z + Math.sin(a + this.#time) * 190
      this.#out.sound('howlFar', x, this.quad.y + 12, z, 1, rate)
    }
  }

  #choose(car: Guest) {
    if (!car.here || car.depth < -70) return
    const { forest } = this
    const dir = car.along
    if (car.depth > 1 && car.still > 2.4) return this.#visit(car)
    if (this.#howled > 75) {
      const rock = this.#sung(car)
      if (rock) {
        this.appear(rock.x, rock.z, rock.yaw, rock)
        this.#song = rock
        return this.begin('perch')
      }
    }
    if (car.speed < 2.5 || Math.abs(car.off) > 6) return
    if (this.#last !== 'cross' && this.#crossing(car, dir)) return
    if (car.depth < 0) return
    let trail: Trail | null = null
    let most = 14
    for (const item of forest.trails) {
      const room = dir > 0 ? item.to - (car.s + 16) : car.s - 16 - item.from
      if (room < most || car.s + dir * 16 < item.from || car.s + dir * 16 > item.to) continue
      most = room * (0.7 + this.#random() * 0.6)
      trail = item
    }
    if (!trail) return
    const i = this.#on(trail, car.s + dir * 17)
    const j = clamp(i + dir * 2, 0, trail.at.length - 1)
    const { points } = trail
    this.appear(points[i * 2], points[i * 2 + 1], Math.atan2(points[i * 2] - points[j * 2], points[i * 2 + 1] - points[j * 2 + 1]))
    this.quad.speed = Math.min(car.speed, 9)
    this.ride(trail, dir)
    this.#last = 'shadow'
    this.begin('shadow')
  }

  #sung(car: Guest) {
    const { rocks, stage } = this.forest
    const own = Math.abs(car.off) < 6 && car.depth > -34
    const yaw = Math.atan2(-car.fx, -car.fz)
    let best = Infinity
    let found: Perch | null = null
    for (const rock of rocks) {
      let pay = rock === this.#song ? 0.9 : 0
      for (const t of SONG) {
        const on = car.speed * t
        if (own) stage.stand(car.s + car.along * on, car.along)
        else stage.from(car.x + car.fx * on, car.z + car.fz * on, yaw)
        const off = stage.aim(rock.x, rock.y + 2.2, rock.z)
        pay += off > 0.44 || stage.up > 0.42 || stage.far < 17 || stage.far > 76 ? Infinity : off + Math.abs(stage.far - 38) * 0.012
        if (pay >= best) break
      }
      if (pay >= best || !stage.clear(rock.x, rock.y + 2.2, rock.z)) continue
      best = pay
      found = rock
    }
    return found
  }

  #close(speed: number) {
    return clamp(CLOSE.from + speed, CLOSE.least, CLOSE.most)
  }

  #staged(bridge: Bridge, from: Step, dir: number, speed: number) {
    const { stage } = this.forest
    const close = this.#close(speed)
    const x = (bridge.right.lowX + bridge.left.lowX) / 2
    const z = (bridge.right.lowZ + bridge.left.lowZ) / 2
    const y = (bridge.right.lowY + bridge.left.lowY) / 2 + 1.5
    stage.stand(bridge.s - dir * (close + 3), dir)
    if (stage.aim(x, y, z) > 0.4 || !stage.clear(x, y, z)) return false
    stage.stand(bridge.s - dir * (close - 2), dir)
    return stage.aim(from.x, from.y + 1.5, from.z) < 0.56 && stage.clear(from.x, from.y + 1.5, from.z)
  }

  #crossing(car: Guest, dir: 1 | -1) {
    const { forest, quad } = this
    const soon = 30 + car.speed * 2.2
    for (const bridge of forest.leaps) {
      const gap = (bridge.s - car.s) * dir
      if (gap < soon || gap > soon + 16 || bridge === this.#bridge) continue
      const right = this.#random() < 0.5
      const sure = this.#staged(bridge, right ? bridge.right : bridge.left, dir, car.speed)
      const from = right === sure ? bridge.right : bridge.left
      if (!sure && !this.#staged(bridge, from, dir, car.speed)) continue
      const to = from === bridge.right ? bridge.left : bridge.right
      this.#bridge = bridge
      const long = Math.hypot(to.x - from.x, to.z - from.z)
      const back = 9 / long
      if (!forest.wild.near(from.x - (to.x - from.x) * back, from.z - (to.z - from.z) * back, BODY + 0.1, this.#seat, 4)) return false
      this.appear(this.#seat.x, this.#seat.z, Math.atan2(this.#seat.x - from.x, this.#seat.z - from.z))
      if (!this.route(from.x, from.z)) {
        this.hide = true
        return false
      }
      quad.speed = 0
      this.#step = from
      this.#far = to
      this.#last = 'cross'
      this.begin('cross')
      this.#beat = -1
      return true
    }
    return false
  }

  #on({ road }: Trail, s: number) {
    let low = 0
    let high = road.length - 1
    while (low < high) {
      const mid = (low + high) >> 1
      if (road[mid] < s) low = mid + 1
      else high = mid
    }
    return low
  }

  _gone() {}

  _told(dt: number) {
    this.script?.(dt)
  }

  _perch(dt: number, car: Guest) {
    const { face, age, quad } = this
    const rock = this.#rock
    if (this.leap.on) return
    if (!rock) return this.#slip(dt)
    const d = Math.hypot(car.x - quad.x, car.z - quad.z)
    const yaw = Math.atan2(quad.x - car.x, quad.z - car.z)
    const off = clamp(wrapAngle(yaw - rock.yaw), -0.7, 0.7)
    const goal = rock.yaw + off
    quad.drive(dt, 0, Math.abs(wrapAngle(goal - quad.yaw)) < 0.3 ? quad.yaw : goal, 5, 1.2)
    quad.x += (rock.x - quad.x) * damp(1, dt)
    quad.z += (rock.z - quad.z) * damp(1, dt)
    this.look(car)
    face.rise = 0.06
    face.hackle = 0.35
    face.ears = 0.8
    if (this.#beat < 2 && d < 90) this.#out.heed(quad.x, quad.y + 2.4 + d * 0.2, quad.z)
    if (this.#beat === 0 && age > (d < 48 ? 0.45 : 0.9) && (d < 66 || age > 4)) {
      this.#beat = 1
      this.age = 0
      this.#howled = 0
      this.#answers = HOWL + 3.4
      const { mouth } = face
      this.#out.sound('howl', mouth[0], mouth[1], mouth[2])
    }
    if (this.#beat === 1) {
      const up = ease(0.05, 0.8, age) * (1 - ease(3.7, 4.6, age))
      face.quick = 4.5
      face.face(0.05 * Math.sin(age * 0.8), lerp(0.1, 1.22, up))
      face.rise = 0.42 * up
      face.jaw = 0.36 * ease(0.35, 0.9, age) * (1 - ease(2.9, 3.9, age)) * (1 + 0.1 * Math.sin(age * 21))
      face.ears = lerp(0.6, -0.7, up)
      face.lid = 0.9 * up
      if (age > 4.8) {
        this.#beat = 2
        this.age = 0
      }
    }
    if (this.#beat === 2 && (d < 17 || age > 7 || car.speed < 0.5 && age > 4 || (car.x - quad.x) * car.fx + (car.z - quad.z) * car.fz > 6)) {
      this.jump(rock.foot.x, this.#floor(rock.foot.x, rock.foot.z), rock.foot.z, 8, 0.9)
      this.#beat = 3
    }
  }

  #floor(x: number, z: number) {
    const rock = this.#rock
    this.#rock = null
    const y = this.quad.floor(x, z)
    this.#rock = rock
    return y
  }

  #slip(dt: number) {
    const { quad, forest } = this
    if (this.#beat < 4) {
      this.#beat = 4
      this.age = 0
      const away = quad.yaw + (this.#random() - 0.5)
      const x = quad.x - Math.sin(away) * 24
      const z = quad.z - Math.cos(away) * 24
      if (forest.wild.near(x, z, BODY + 0.2, this.#seat, 12)) this.route(this.#seat.x, this.#seat.z)
    }
    this.run(dt, 9)
    if (this.age > 0.9 && !this.hide) this.vanish()
  }

  _shadow(dt: number, car: Guest) {
    const { quad, face, age, forest } = this
    const trail = this.#trail
    if (!trail) return this.#slip(dt)
    const { dir, at } = this.track
    const pace = car.speed * (car.along === dir ? 1 : -0.4)
    const lead = 10 + 3.5 * Math.sin(age * 0.45)
    const want = trail.at[this.#on(trail, car.s + dir * lead)]
    const err = (want - trail.at[at]) * dir
    const speed = clamp(pace + err * 1.1, 0, 17)
    const left = this.track.left(quad.x, quad.z)
    const still = speed < 1.2 && car.speed < 2
    face.hackle = 0.35
    if (still) {
      this.turn(dt, car.x, car.z)
      this.#pose(age % 9 > 4.5 ? 'stalk' : 'stand')
      this.look(car)
      face.rise = -0.3
      this.#turned += dt
      if (car.still > 2.6 && this.#turned > 1.5) return this.#visit(car)
    } else {
      this.#turned = 0
      this.#pose('stand')
      this.run(dt, speed, 10, false)
      const glance = Math.sin(age * 0.9) > -0.35
      if (glance) this.look(car)
      else face.face(0, 0)
      face.rise = lerp(0, -0.22, clamp(quad.speed / 10, 0, 1))
      face.ears = -0.2
    }
    const behind = (car.s - trail.road[this.track.at]) * dir
    if (this.hide) return
    if (left < 9 || behind > 14 || !car.here || Math.abs(car.off) > 12 || car.along !== dir) return this.vanish()
    if (age < 5 || left < 14 || car.speed < 3) return
    for (const bridge of forest.leaps) {
      const from = trail.side > 0 ? bridge.right : bridge.left
      const mine = (from.s - trail.road[this.track.at]) * dir
      if (mine < 11 || mine > 26 || (bridge.s - car.s) * dir < 16 || !this.#staged(bridge, from, dir, car.speed)) continue
      const to = trail.side > 0 ? bridge.left : bridge.right
      const gap = Math.hypot(to.x - from.x, to.z - from.z)
      const bx = from.x - ((to.x - from.x) / gap) * 5
      const bz = from.z - ((to.z - from.z) / gap) * 5
      if (!this.route(from.x, from.z, bx, bz)) continue
      this.#bridge = bridge
      this.#step = from
      this.#far = to
      this.#last = 'cross'
      return this.begin('cross')
    }
    if (age > 13) this.vanish()
  }

  _cross(dt: number, car: Guest) {
    const { quad, face } = this
    const from = this.#step
    const to = this.#far
    if (!from || !to || !this.#bridge) return this.vanish()
    const gap = (this.#bridge.s - car.s) * car.along
    const close = this.#close(car.speed)
    const midX = (from.lowX + to.lowX) / 2
    const midZ = (from.lowZ + to.lowZ) / 2
    face.hackle = 0.5
    face.ears = -0.4
    if (this.leap.on) {
      face.jaw = 0.12
      if (this.#beat < 2 || this.leap.u < 0.4) this.look(car)
      else face.face(0, 0.1)
      return
    }
    if (this.#beat < 0) {
      this.#pose('crouch')
      this.stay(dt)
      this.look(car)
      if (gap < close + 6 || this.age > 6 || !car.here) return this.vanish(1)
      if (gap - close > car.speed * 1.75) return
      this.#pose('stand')
      this.#beat = 0
      this.age = 0
    }
    if (this.#beat === 0) {
      const near = Math.hypot(quad.x - from.x, quad.z - from.z)
      const left = this.run(dt, clamp(car.speed + 5, 10, RUN), 14, false)
      face.face(0, -0.05)
      const straight = Math.abs(wrapAngle(Math.atan2(quad.x - midX, quad.z - midZ) - quad.yaw)) < 0.6
      if ((near < 1.7 && straight) || left < 0.8) {
        if (gap < close - 5 + car.speed * 0.5) return this.vanish(1)
        this.#beat = 1
        this.age = 0
        this.jump(midX, quad.floor(midX, midZ), midZ, 11.5, 0.7)
      } else if (this.age > 4) this.vanish()
      return
    }
    if (this.#beat === 1) {
      this.look(car)
      face.snarl = 0.35
      quad.drive(dt, 11, Math.atan2(quad.x - to.x, quad.z - to.z), 14, 4)
      if (this.age < STRIDE) return
      this.#beat = 2
      this.age = 0
      this.jump(to.x, quad.floor(to.x, to.z), to.z, 11, 0.9)
      return
    }
    if (this.#beat === 2) {
      this.#beat = 3
      this.age = 0
      const yaw = Math.atan2(from.x - to.x, from.z - to.z)
      const x = to.x - Math.sin(yaw) * 16
      const z = to.z - Math.cos(yaw) * 16
      if (this.forest.wild.near(x, z, BODY + 0.2, this.#seat, 12)) this.route(this.#seat.x, this.#seat.z)
    }
    this.run(dt, 11, 12, false)
    if (this.age > 0.55 && !this.hide) this.vanish()
  }

  #facing(car: Guest) {
    const { road } = this.forest
    road.at(car.s, this.#spot)
    return -Math.sin(this.#spot.yaw) * car.fx - Math.cos(this.#spot.yaw) * car.fz >= 0 ? 1 : -1
  }

  #visit(car: Guest) {
    const { forest } = this
    const dir = this.#facing(car)
    let best = Infinity
    let step: Step | null = null
    for (const item of forest.steps) {
      const ahead = (item.s - car.s) * dir
      if (ahead < 8 || ahead > 26) continue
      const pay = Math.abs(ahead - 13) + (this.here ? Math.hypot(item.x - this.quad.x, item.z - this.quad.z) * 0.5 : this.#random() * 3)
      if (pay >= best || !forest.wild.straight(item.lowX, item.lowZ, item.lowX, item.lowZ, 0.6)) continue
      best = pay
      step = item
    }
    if (!step || Math.abs(car.off) > 5) return this.here ? this.vanish() : undefined
    this.#step = step
    this.#from = 'near'
    if (this.here && Math.hypot(step.x - this.quad.x, step.z - this.quad.z) < 30 && this.route(step.x, step.z)) return this.begin('come')
    if (this.here) return this.vanish(1)
    this.appear(step.x, step.z, Math.atan2(step.x - car.x, step.z - car.z))
    this.track.set(new Float32Array(0))
    this.begin('come')
  }

  #startled(car: Guest) {
    if (car.speed < 1.8 && car.here) return false
    this.#off(car)
    return true
  }

  #off(car: Guest) {
    const { quad, forest } = this
    let best = Infinity
    let step: Step | null = null
    for (const item of forest.steps) {
      const d = Math.hypot(item.x - quad.x, item.z - quad.z)
      if (d < 3.4 || d > 17 || Math.hypot(item.lowX - car.x, item.lowZ - car.z) < 3) continue
      const pay = d + Math.max(0, 8 - Math.hypot(item.x - car.x, item.z - car.z))
      if (pay >= best) continue
      best = pay
      step = item
    }
    this.#step = step
    this.begin('leave')
  }

  _come(dt: number, car: Guest) {
    const { quad, face, age } = this
    const step = this.#step
    if (!step) return this.vanish()
    if (this.leap.on) {
      face.face(0, -0.35)
      face.ears = -0.3
      return
    }
    this.look(car)
    face.hackle = 0.4
    if (this.#beat === 0) {
      if (this.track.count && this.run(dt, 5) > 0 && age < 8) return
      this.#beat = 1
      this.age = 0
      return
    }
    if (this.#beat === 1) {
      this.#pose(age > 1.1 ? 'crouch' : 'stand')
      this.turn(dt, step.lowX, step.lowZ, 2.4)
      face.rise = -0.35
      if (car.speed > 2) return this.vanish()
      if (age < 1.9) return
      this.#pose('stand')
      this.jump(step.lowX, step.lowY, step.lowZ, 7.5, 0.5)
      this.#beat = 2
      return
    }
    this.begin('near')
  }

  #to(dt: number, x: number, z: number, speed: number, car: Guest) {
    const { quad } = this
    const last = Math.hypot(x - quad.x, z - quad.z)
    const way = this.#spot
    detour(car, quad, x, z, AHEAD, FLANK, way)
    const dx = way.x - quad.x
    const dz = way.z - quad.z
    const d = Math.hypot(dx, dz)
    const yaw = last < 0.35 ? quad.yaw : Math.atan2(-dx, -dz)
    const off = Math.abs(wrapAngle(yaw - quad.yaw))
    quad.drive(dt, last < 0.3 ? 0 : Math.min(speed, last * 1.4 + 0.2) * clamp(1.25 - off * 0.9, 0.12, 1), yaw, 5, d < 1 ? 2.8 : 2.2)
    this.#keep(0.6)
    shun(car, quad, AHEAD, FLANK)
    return last
  }

  #hood(car: Guest, far: number, aside: number) {
    this.#seat.x = car.x + car.fx * far - car.fz * aside * this.#side
    this.#seat.z = car.z + car.fz * far + car.fx * aside * this.#side
    return this.#seat
  }

  _near(dt: number, car: Guest) {
    const { quad, face, age } = this
    if (this.#startled(car)) return
    this.#pose('stalk')
    this.look(car)
    face.rise = -0.5
    face.ears = 0.1
    face.hackle = 0.45
    if (!this.#beat && age < dt * 2) this.#side = (quad.x - car.x) * -car.fz + (quad.z - car.z) * car.fx > 0 ? 1 : -1
    const { x, z } = this.#hood(car, NEARER[Math.min(2, this.#beat)], ASIDE[Math.min(2, this.#beat)])
    if (age < 0.7) {
      this.turn(dt, car.x, car.z)
      return
    }
    const d = this.#to(dt, x, z, 1.75, car)
    if (d > 0.5 && age < 14) return
    this.turn(dt, car.x, car.z)
    if (age < 1.6) return
    this.age = -0.4
    this.#beat++
    if (this.#beat < 3) return
    this.begin('circle')
  }

  #side: 1 | -1 = 1

  _circle(dt: number, car: Guest) {
    const { quad, face, age } = this
    if (this.#startled(car)) return
    this.#pose(age < 0.6 ? 'stalk' : 'stand')
    const a = Math.atan2((quad.x - car.x) * -car.fz + (quad.z - car.z) * car.fx, (quad.x - car.x) * car.fx + (quad.z - car.z) * car.fz)
    const own = ((a * this.#side + TAU + 0.35) % TAU) - 0.35
    this.#turned = Math.max(age < 0.2 ? 0 : this.#turned, own < this.#turned + 1.2 ? own : 0)
    const next = this.#turned + 0.42
    const c = Math.cos(next)
    const s = Math.sin(next) * this.#side
    const long = c > 0 ? LONG : BACK
    const x = car.x + car.fx * c * long - car.fz * s * SIDE
    const z = car.z + car.fz * c * long + car.fx * s * SIDE
    const { lens } = car
    const seen = Math.hypot(lens.x - quad.x, lens.z - quad.z)
    if (this.#turned > 1.9 && this.#turned < 4.1 && seen < 14) face.look(lens.x, lens.y, lens.z)
    else this.look(car)
    face.rise = -0.22
    face.ears = 0.3
    face.hackle = 0.3
    this.#to(dt, x, z, 2.5, car)
    if (this.#turned > TAU - 0.55 || age > 24) this.begin('smell')
  }

  _smell(dt: number, car: Guest) {
    const { face, age, quad } = this
    if (this.#startled(car)) return
    const { x, z } = this.#hood(car, HOOD, CORNER)
    const d = Math.hypot(x - quad.x, z - quad.z)
    this.#pose('stalk')
    const down = ease(1, 1.9, this.#beat ? age : 0) * (1 - ease(4.2, 4.8, age))
    if (!this.#beat) {
      this.look(car)
      if ((this.#to(dt, x, z, 1.6, car) < 0.45 && this.turn(dt, car.x, car.z) < 0.25) || age > 9) {
        this.#beat = 1
        this.age = 0
      }
      return
    }
    if (d < 0.8) this.turn(dt, car.x + car.fx * 1.3, car.z + car.fz * 1.3)
    else this.#to(dt, x, z, 1, car)
    face.look(car.x + car.fx * 1.6, car.y + 0.5, car.z + car.fz * 1.6)
    face.rise = -0.75 * down
    face.pitch -= 0.25 * down
    face.pitch += Math.sin(age * 16) * 0.03 * down
    face.ears = 0.6
    const sniff = Math.floor(age / 0.42)
    if (down > 0.6 && sniff !== this.#lost) {
      this.#lost = sniff
      const { mouth, way } = face
      this.#out.breath(mouth[0], mouth[1], mouth[2], 0.16, way[0] * 1.4, 0.2, way[2] * 1.4, 0.6)
      if (sniff % 2) this.#out.sound('wolfBreath', mouth[0], mouth[1], mouth[2], 0.8, 0.95 + this.#random() * 0.1)
    }
    if (age > 4.9) this.begin('stare')
  }

  _stare(dt: number, car: Guest) {
    const { face, age } = this
    if (this.#startled(car)) return
    this.#pose('stand')
    this.stay(dt)
    if (Math.hypot(car.lens.x - this.quad.x, car.lens.z - this.quad.z) < 22) face.look(car.lens.x, car.lens.y, car.lens.z)
    else face.look(car.x, car.y + 1.6, car.z)
    face.rise = 0.12
    face.hackle = 0.5 * ease(0.2, 1, age)
    face.ears = 0.8
    if (!this.#beat && age > 1.2) {
      this.#beat = 1
      const { mouth } = face
      this.sigh()
      this.#out.sound('wolfBreath', mouth[0], mouth[1], mouth[2])
    }
    if (age > 2.8) this.#off(car)
  }

  _snarl(dt: number, car: Guest) {
    const { face, age } = this
    if (this.#startled(car)) return
    this.#pose('crouch')
    this.turn(dt, car.x, car.z)
    this.look(car)
    face.rise = -0.4
    face.snarl = ease(0, 0.18, age) * (1 - ease(1.5, 1.9, age))
    face.jaw = 0.3 * face.snarl
    face.ears = -1
    face.hackle = 1
    if (age < 2.1) return
    if (this.#from === 'leave') return this.#off(car)
    const back = this.#from
    this.#from = 'leave'
    this.begin(back === 'circle' ? 'circle' : 'stare')
  }

  _leave(dt: number, car: Guest) {
    const { quad, face, age } = this
    const step = this.#step
    this.#pose('stand')
    if (this.leap.on) {
      face.face(0, 0.2)
      face.ears = -0.5
      return
    }
    if (this.#beat === 0) {
      if (!step) {
        this.quad.drive(dt, 7, quad.yaw, 12, 2)
        this.#keep()
        if (!this.hide) this.vanish()
        return
      }
      const hurry = car.speed > 1.8
      const d = Math.hypot(step.x - quad.x, step.z - quad.z)
      const off = this.turn(dt, step.x, step.z, hurry ? 5 : 2.6)
      if (off < 0.3 || age > (hurry ? 0.35 : 2.4)) {
        this.#beat = 1
        this.jump(step.x, step.y, step.z, clamp(d / 0.9, 6, 12), 1)
      }
      return
    }
    if (this.#beat === 1) {
      this.#beat = 2
      this.age = 0
      const yaw = quad.yaw
      if (this.forest.wild.near(quad.x - Math.sin(yaw) * 14, quad.z - Math.cos(yaw) * 14, BODY + 0.2, this.#seat, 12)) this.route(this.#seat.x, this.#seat.z)
    }
    this.run(dt, 7, 9, false)
    if (this.age > 1.1 && !this.hide) this.vanish(16 + this.#random() * 12)
  }

  _dome() {}
}
