import type { MagicName } from '../audio/magic.ts'
import { TAU, clamp, ease, lerp, wrapAngle } from '../wings/math.ts'
import type { Act, Dog } from './dog/dog.ts'
import { rounded, type Forest, type Trail } from './forest.ts'
import { gapTo, nudge, shun } from './shun.ts'
import { SHUT, type Wild } from './wild.ts'
import type { Guest, Wolf } from './wolf/wolf.ts'

export type Scene = 'rest' | 'test' | 'slip' | 'tiptoe' | 'howl' | 'run' | 'stare' | 'pass' | 'bite' | 'flee' | 'lock' | 'sulk'
type Part = 'away' | 'howl' | 'chase' | 'land' | 'stare' | 'watch' | 'bite' | 'after' | 'escort' | 'wait' | 'leave'
export type Kind = 'bite' | 'eyes' | 'deaf'

export interface Hands {
  sound(name: MagicName, x: number, y: number, z: number, volume?: number, rate?: number): void
  stars(x: number, y: number, z: number, count: number): void
  dust(x: number, y: number, z: number, size: number): void
  kick(x: number, z: number, power: number): void
  survey(x: number, y: number, z: number, high: number, aside: number, still: boolean): void
  hush(seconds: number): void
  busy(): boolean
}

const CALM = new Set<Act>(['idle', 'patrol', 'sniff', 'watch', 'flop', 'home', 'tilt', 'yawn', 'itch'])
const RADIUS = 1.45
const GAP = 8.6
const SIDE = 2.05
const POST = 2.55
const BROAD = 1.12
const VIEW = 21
const SKID = 10
const POUNCE = 13
const DOOR = 161
const NEAR = 75
const LOST = 135
const SPAN = [104, 206]
const BACK = [8, 6.5, 5, 3.5, 2, 0.5]
const YELPS = [['R', 'barkTry', 1.72, 0.02], ['M', 'barkCatch', 1.8, 0.1], ['L', 'barkFinally', 1.62, 0.19]] as const
const TUFT = 0.55
const REACH = 15
const GIVE = 1.2
const SNAP = 0.33
const HUSH = 7
const AGAIN = 5
const DOORS = [161, 157, 165, 153, 169, 149, 173]
const CAR = [2.25, 1.2] as const
const BULK = [[2.35, 1.95], [0.7, 1.6], [-1.3, 1.6]] as const
const ROOM = 5

const pulse = (t: number, at: number) => ease(at - 0.14, at, t) * (1 - ease(at + 0.06, at + 0.42, t))

export class Tale {
  scene: Scene = 'rest'
  part: Part = 'away'
  kind: Kind = 'bite'
  age = 0
  count = 0
  readonly #dog: Dog
  readonly #wolf: Wolf
  readonly #forest: Forest
  readonly #hands: Hands
  readonly #random: () => number
  readonly #door = { x: 0, z: 0 }
  readonly #home = { x: 0, z: 0, yaw: 0 }
  readonly #stop = { x: 0, z: 0 }
  readonly #block = { x: 0, z: 0, yaw: 0, stance: 0 }
  readonly #way = { x: 0, z: 0, yaw: 0 }
  readonly #tax = (x: number, z: number) => this.#toll(x, z)
  readonly #bar = (x: number, z: number) => this.#toll(x, z) >= SHUT
  #car: Guest
  #wait = 0
  #beat = 0
  #part = 0
  #step = 0
  #rest: number
  #frozen = 0
  #snored = false
  #dir: 1 | -1 = 1
  #trail: Trail | null = null
  #from = 0
  #leap = 0
  #yelped = 0
  #puff = 0
  #late = 0
  #run = 0
  #check = 0
  #stuck = 0
  #side: 1 | -1 = 1
  #glance = 0
  #calm = 0
  #staged = false
  #seated = false
  #shut = false
  readonly #mark = { x: 0, z: 0 }
  readonly #seat = { x: 0, z: 0 }
  readonly #skid = { x: 0, z: 0 }

  constructor(dog: Dog, wolf: Wolf, forest: Forest, car: Guest, hands: Hands, random: () => number) {
    this.#dog = dog
    this.#wolf = wolf
    this.#forest = forest
    this.#hands = hands
    this.#random = random
    this.#car = car
    this.#rest = 28 + random() * 12
    this.#lane(DOOR, -3.4, this.#door)
    const { center, stone } = dog.den
    this.#home.x = center.x - 1
    this.#home.z = center.z + 0.5
    this.#home.yaw = Math.atan2(stone.x - this.#door.x, stone.z - this.#door.z)
  }

  get on() {
    return this.scene !== 'rest'
  }

  get spot() {
    return this.#block
  }

  honk() {
    if (this.scene === 'tiptoe') this.#frozen = Math.max(this.#frozen, 1.1)
  }

  #lane(s: number, off: number, out: { x: number; z: number; yaw?: number }) {
    const way = this.#forest.road.at(s, this.#way)
    out.x = way.x + Math.cos(way.yaw) * off
    out.z = way.z - Math.sin(way.yaw) * off
    if (out.yaw !== undefined) out.yaw = way.yaw
  }

  #within(x: number, z: number, long: number, wide: number) {
    const { fx, fz, x: cx, z: cz } = this.#car
    return Math.abs((x - cx) * fx + (z - cz) * fz) < long && Math.abs((z - cz) * fx - (x - cx) * fz) < wide
  }

  #toll(x: number, z: number) {
    return this.#within(x, z, 4.1, 2.7) ? 60 : this.#within(x, z, 5.6, 3.9) ? 3 : 0
  }

  #go(scene: Scene) {
    this.scene = scene
    this.age = 0
    this.#beat = 0
    this.#step = 0
    this.#late = 0
    this.#stuck = 0
    this.#shut = false
    this.#dog.quad.gait.loft = 1
  }

  #turn(part: Part) {
    this.part = part
    this.#part = 0
    this.#wait = 0
  }

  #path(x: number, z: number) {
    const { burrow } = this.#forest
    const { x: ax, z: az, track } = this.#dog
    const found = burrow.path(ax, az, x, z, RADIUS, 1.4, this.#tax, 1800)
    track.set(rounded(burrow, burrow.route, burrow.size, 1, RADIUS, this.#bar))
    this.#shut = !found || !this.#ahead(track.count)
    this.#check = 0
    this.#mark.x = ax
    this.#mark.z = az
    return !this.#shut
  }

  #ahead(count: number) {
    const { points, at, count: all } = this.#dog.track
    for (let i = at + 2; i < Math.min(all, at + count); i++) if (this.#within(points[i * 2], points[i * 2 + 1], 3.3, 2.1)) return false
    return true
  }

  #trot(dt: number, speed: number, quick: number, stop = true) {
    const dog = this.#dog
    const { track } = dog
    const mark = this.#mark
    this.#check += dt
    if (this.#check > 0.6) {
      this.#check = 0
      const held = Math.hypot(dog.x - mark.x, dog.z - mark.z) < 0.35
      this.#stuck = held ? this.#stuck + 1 : 0
      mark.x = dog.x
      mark.z = dog.z
      if (this.#stuck > 1 || !this.#ahead(8)) {
        const { end, points } = track
        this.#path(points[end * 2], points[end * 2 + 1])
      }
    }
    if (this.#shut) {
      dog.stay(dt, 8)
      return Math.max(2, track.left(dog.x, dog.z))
    }
    return dog.run(dt, speed, quick, stop)
  }

  step(dt: number, near: number) {
    this.age += dt
    this.#wait += dt
    const car = this.#car
    if (this.scene === 'rest') {
      if (near < NEAR && car.here) this.#rest -= dt
      if (this.#rest < 0) this.#ready(near)
      return
    }
    if (near > LOST) return this.cut()
    if ((this.#calm -= dt) < 0) {
      this.#calm = AGAIN
      this.#hands.hush(HUSH)
    }
    this.#meet(dt)
    this.#film(dt)
  }

  #ready(near: number) {
    const car = this.#car
    const dog = this.#dog
    if (!car.here || this.#wolf.act !== 'gone' || !CALM.has(dog.act) || dog.age < 0.8 || this.#hands.busy()) return
    if (Math.hypot(car.x - dog.x, car.z - dog.z) < 5.5 || gapTo(car, this.#home.x, this.#home.z, CAR[0], CAR[1]) < 5.5) return
    if (car.speed < 2.2) {
      const { stage } = this.#forest
      const { lens } = car
      stage.put(lens.x, lens.y, lens.z, 0)
      if (near < 44 && stage.clear(dog.x, dog.quad.y + 2.6, dog.z)) this.start()
      return
    }
    const ahead = ((DOOR - car.s) * car.along) / car.speed
    if (Math.abs(car.off) < 6 && ahead > 5 && ahead < 8.5) this.start(undefined, true)
  }

  #exit(quick: boolean) {
    const door = this.#door
    const spot = this.#mark
    const { burrow } = this.#forest
    let best = Infinity
    for (const s of DOORS) {
      if (quick && s !== DOOR) break
      this.#lane(s, -3.4, spot)
      const gap = gapTo(this.#car, spot.x, spot.z, CAR[0], CAR[1])
      if (!quick && (gap < ROOM || !burrow.open(spot.x, spot.z, RADIUS))) continue
      const pay = Math.abs(s - DOOR) * 0.12 + Math.max(0, 7 - gap)
      if (pay >= best) continue
      best = pay
      door.x = spot.x
      door.z = spot.z
    }
    return best < Infinity
  }

  start(kind?: Kind, quick = false) {
    const dog = this.#dog
    if (!this.#exit(quick) || !this.#path(this.#door.x, this.#door.z)) {
      this.#rest = 4
      return false
    }
    const wolf = this.#wolf
    const dice = this.#random()
    this.kind = kind ?? (this.count === 0 || dice < 0.5 ? 'bite' : dice < 0.75 ? 'eyes' : 'deaf')
    this.count++
    this.#snored = false
    this.#yelped = 0
    this.#staged = this.#seated = false
    this.#glance = 0
    this.#calm = 0
    dog.begin('told')
    dog.script = (dt) => this[`_${this.scene}`](dt)
    wolf.told = true
    wolf.script = (dt) => this[`_w_${this.part}`](dt)
    this.#turn('away')
    this.#go(quick ? 'slip' : 'test')
    return true
  }

  #end(rest: number) {
    const dog = this.#dog
    const wolf = this.#wolf
    this.#go('rest')
    this.#rest = rest
    dog.script = null
    if (wolf.act === 'told') wolf.vanish(16)
    wolf.told = false
    wolf.ghost = 0
  }

  cut() {
    const { x, z, yaw } = this.#home
    this.#dog.rest(x, z, yaw)
    this.#end(60)
    this.#dog.begin('idle')
  }

  #meet(dt: number) {
    const car = this.#car
    const dog = this.#dog
    const wolf = this.#wolf
    if (wolf.act === 'told' && !wolf.leap.on && !wolf.hide && car.speed > 3 && Math.hypot(wolf.quad.x - car.x, wolf.quad.z - car.z) < 2.8) {
      wolf.burst()
      this.#turn('away')
      if (this.scene === 'run' || this.scene === 'stare' || this.scene === 'pass') this.#go('flee')
    }
    if (dog.chain.loose && !dog.hop.on) {
      if (Math.abs(car.y - dog.quad.y) < 3) nudge(car, dog.quad, BULK, CAR[0], CAR[1], dt * 5)
      this.#free(this.#forest.burrow, dog.quad, 1.3)
    }
    if (wolf.act === 'told' && !wolf.leap.on && this.part !== 'bite' && Math.abs(car.y - wolf.quad.y) < 3 && shun(car, wolf.quad, 3.3, 1.9)) this.#free(this.#forest.wild, wolf.quad, 0.7)
  }

  #free(wild: Wild, body: { x: number; z: number }, r: number) {
    const seat = this.#seat
    if (!wild.push(body.x, body.z, r, seat)) return
    body.x = seat.x
    body.z = seat.z
  }

  #film(dt: number) {
    const car = this.#car
    const dog = this.#dog
    const wolf = this.#wolf
    const { quad } = dog
    const both = this.scene === 'run' || this.scene === 'stare' || this.scene === 'pass' || this.scene === 'bite'
    const k = both && wolf.act === 'told' && this.part !== 'howl' ? 0.45 : 0
    const x = lerp(quad.x, wolf.quad.x, k)
    const z = lerp(quad.z, wolf.quad.z, k)
    const far = Math.hypot(x - car.x, z - car.z)
    if (far > 52 || far < 3) return
    const still = car.still > 0.7 || (this.#seated && car.speed < 2.4)
    this.#seated = still
    if (!still && ((x - car.x) * car.fx + (z - car.z) * car.fz) / far < 0.8) return
    if (!this.#staged && (this.#glance -= dt) < 0) this.#flank(x, quad.y + 2, z)
    this.#hands.survey(x, quad.y + 2, z, still ? 1.5 : 0.8, this.#side * (still ? 1 : 0.4), still)
  }

  #flank(x: number, y: number, z: number) {
    const { stage } = this.#forest
    let best = Infinity
    this.#glance = 0.5
    const was = this.#side
    for (const side of [was, -was] as (1 | -1)[]) {
      const climb = stage.beside(this.#car, x, z, side)
      const pay = climb * 0.6 + (stage.clear(x, y, z) ? 0 : 3) + (side === was ? 0 : 0.5)
      if (pay >= best) continue
      best = pay
      this.#side = side
    }
  }

  #plan() {
    const sides = this.#pick(0)
    if (!sides || this.#path(this.#stop.x, this.#stop.z)) return sides
    return this.#pick(this.#dir > 0 ? -1 : 1) && this.#path(this.#stop.x, this.#stop.z)
  }

  #pick(only: number) {
    const car = this.#car
    const dog = this.#dog
    const { road, stage, steps, trails, burrow } = this.#forest
    const own = road.near(dog.x, dog.z).s
    const driving = car.speed > 3
    const face = Math.atan2(-car.fx, -car.fz)
    const view = Math.atan2(car.lens.x - car.x, car.lens.z - car.z)
    let best = Infinity
    const spot = this.#block
    for (const step of steps) {
      if (step.side < 0 || step.s < SPAN[0] || step.s > SPAN[1]) continue
      const trail = trails.find(({ side, from, to }) => side > 0 && from <= step.s - 1 && to >= step.s + 1)
      if (!trail) continue
      for (const dir of [1, -1] as const) {
        const run = (step.s - own) * dir
        if (only && dir !== only) continue
        if (run < (driving ? 15 : 10) || run > 58 || (driving && dir !== car.along)) continue
        this.#lane(step.s, POST, spot)
        const { x, z } = spot
        this.#lane(step.s - dir * GAP, -0.4, this.#stop)
        const stop = this.#stop
        const away = Math.hypot(x - car.x, z - car.z)
        const close = Math.hypot(stop.x - car.x, stop.z - car.z)
        if (away < 8.5 || close < 7.5) continue
        const leap = this.#takeoff(trail, dir, x, z)
        if (leap < 0 || !burrow.open(stop.x, stop.z, RADIUS)) continue
        const y = dog.den.soil(x, z) + 1.7
        const stance = this.#stance(spot.yaw + (dir > 0 ? Math.PI : 0), dir)
        const wx = x + Math.sin(stance) * GIVE
        const wz = z + Math.cos(stance) * GIVE
        const wy = dog.den.soil(wx, wz) + 1.5
        const mx = lerp(stop.x, x, 0.45)
        const mz = lerp(stop.z, z, 0.45)
        let shown = Infinity
        let side = this.#side
        for (const hand of driving ? [1] : [1, -1]) {
          const climb = driving ? 0 : stage.beside(car, mx, mz, hand)
          if (driving) stage.stand(step.s - dir * 25, dir)
          stage.aim(x, y, z)
          let toll = Math.abs(stage.far - VIEW) * 0.09 + climb * 0.5
          if (!stage.clear(x, y, z)) toll += 5
          if (!stage.clear(wx, wy, wz)) toll += 3
          if (!stage.clear(stop.x, y, stop.z)) toll += 4
          if (toll >= shown) continue
          shown = toll
          if (!driving) side = hand as 1 | -1
        }
        const past = !driving && Math.abs(car.off) < 5 && (car.s - own) * dir > 0 && (step.s - car.s) * dir > 0
        let pay = shown + Math.abs(run - 27) * 0.03 + Math.max(0, 17 - run) * 0.2 + this.#random() * 0.4 + Math.max(0, 13 - away) * 0.4 + Math.max(0, 11 - close) * 0.5 + (past ? 1.6 : 0)
        if (!driving) pay += Math.abs(wrapAngle(Math.atan2(car.x - x, car.z - z) - (car.still > 1 ? view : face))) * 0.35
        if (pay >= best) continue
        best = pay
        this.#side = side
        this.#staged = !driving
        this.#run = run - GAP
        this.#dir = dir
        this.#trail = trail
        this.#leap = leap
        this.#from = step.s
      }
    }
    if (best === Infinity) return false
    this.#lane(this.#from, POST, spot)
    this.#lane(this.#from - this.#dir * GAP, -0.4, this.#stop)
    if (this.#dir > 0) spot.yaw = wrapAngle(spot.yaw + Math.PI)
    spot.stance = this.#stance(spot.yaw, this.#dir)
    return true
  }

  #stance(yaw: number, dir: number) {
    return wrapAngle(yaw - dir * BROAD)
  }

  #takeoff({ points, at }: Trail, dir: 1 | -1, x: number, z: number) {
    const { wild } = this.#forest
    let i = 0
    let near = Infinity
    for (let k = 0; k < at.length; k++) {
      const d = Math.hypot(points[k * 2] - x, points[k * 2 + 1] - z)
      if (d >= near) continue
      near = d
      i = k
    }
    if (near > 12.5) return -1
    for (const back of BACK) {
      let k = i
      while (k - dir >= 0 && k - dir < at.length && Math.abs(at[k] - at[i]) < back) k -= dir
      const dx = x - points[k * 2]
      const dz = z - points[k * 2 + 1]
      let free = true
      for (let t = 0; t < 1 && free; t += 0.06) free = wild.room(points[k * 2] + dx * t, points[k * 2 + 1] + dz * t) > 0.85
      if (free) return k
    }
    return -1
  }

  #each(open: (head: Dog['heads']['R'], i: number) => void) {
    const { R, M, L } = this.#dog.heads
    open(R, 0)
    open(M, 1)
    open(L, 2)
  }

  #dream(t: number, bounce = 0, turn = 0.36) {
    const { L } = this.#dog.heads
    L.lid = 1
    L.drop = 0.72
    L.quick = 4
    L.ears = -0.2
    L.face(turn + Math.sin(t * 0.8) * 0.06, -0.3 + bounce * Math.sin(t * 11) * 0.12)
    L.roll = -0.2 + bounce * Math.sin(t * 11 + 1) * 0.16
  }

  #glances(yes = 0) {
    const { R, M } = this.#dog.heads
    R.face(0.42, 0.02 + yes)
    M.face(-0.8, -0.04 + yes)
    R.ears = M.ears = 0.6
  }

  _rest() {}

  _test(dt: number) {
    const dog = this.#dog
    const { age: t } = this
    const { R, M } = dog.heads
    const { stone } = dog.den
    dog.pose('stand')
    dog.stay(dt)
    this.#dream(t)
    const tug = pulse(t, 1) + pulse(t, 1.8)
    dog.quad.lean = 0.62 * tug
    dog.quad.tilt = 0.09 * tug
    dog.wag = 0.2
    if (t < 0.7) {
      R.face(-1.3, 0.12)
      M.look(stone.x, stone.y, stone.z)
    } else if (t < 2.3) {
      R.look(stone.x, stone.y, stone.z)
      M.look(stone.x, stone.y, stone.z)
      R.brow = M.brow = 0.8 * Math.min(1, tug + 0.4)
      R.ears = M.ears = 0.4
    } else {
      this.#glances(0.16 * Math.sin((t - 2.3) * 12) * ease(2.5, 2.7, t) * (1 - ease(3.1, 3.3, t)))
      R.brow = M.brow = -0.4
    }
    if (this.#beat < 2 && t > 0.9 + this.#beat * 0.8) {
      this.#beat++
      this.#hands.sound('chainClink', dog.hook[0], dog.hook[1], dog.hook[2], 1.2, 0.95 + this.#beat * 0.05)
    }
    if (t > 3.4) this.#go('slip')
  }

  _slip(dt: number) {
    const dog = this.#dog
    const { age: t } = this
    const { quad, chain, hook } = dog
    const { R, M } = dog.heads
    dog.pose('stand')
    this.#dream(t)
    const last = chain.at.length - 3
    if (t < 0.55) {
      quad.drive(dt, -1.2, quad.yaw, 6, 1)
      quad.lean = 0.3
      R.drop = M.drop = 0.3
      R.face(-0.1, -0.7)
      M.face(0, -0.75)
      R.brow = M.brow = 0.9
      return
    }
    dog.stay(dt)
    if (!this.#beat) {
      this.#beat = 1
      chain.shut(false)
      dog.tether = false
      this.#hands.sound('chainClink', hook[0], hook[1], hook[2], 1.5, 0.86)
      this.#hands.sound('pop', hook[0], hook[1], hook[2], 1, 0.9)
      this.#hands.stars(hook[0], hook[1], hook[2], 3)
      quad.springs.kick(1, 2.4)
    }
    if (t < 1.35) {
      for (const head of [R, M]) {
        head.look(chain.at[last], chain.at[last + 1], chain.at[last + 2])
        head.brow = -1
        head.ears = 0.9
        head.lid = 0
      }
    } else {
      this.#glances()
      R.jaw = M.jaw = 0.42
      R.tongue = M.tongue = 0.75
      R.brow = M.brow = -0.8
      dog.wag = 1.7
      dog.tail = -0.3
    }
    if (t > 2.1) this.#go('tiptoe')
  }

  _tiptoe(dt: number) {
    const dog = this.#dog
    const car = this.#car
    const { age: t } = this
    const { quad } = dog
    const { R, M, L } = dog.heads
    if (!this.#beat) {
      this.#beat = 1
      this.#path(this.#door.x, this.#door.z)
      this.#from = dog.track.count
    }
    dog.pose('creep')
    dog.tail = 0.25
    dog.wag = 0
    quad.gait.loft = 1.75
    this.#dream(t)
    if (!this.#snored && t > 2) {
      this.#snored = true
      this.#step = 1.35
      this.#hands.sound('dogSnore', L.mouth[0], L.mouth[1], L.mouth[2], 1.3, 0.94)
    }
    if (this.#step > 0) {
      this.#step -= dt
      dog.stay(dt, 12)
      L.jaw = 0.22 * Math.sin(Math.PI * clamp(this.#step, 0, 1))
      M.face(1, -0.25)
      R.face(0.42, -0.1)
      for (const head of [R, M]) {
        head.ears = 1
        head.brow = this.#step > 0.55 ? -1 : 0.9
        head.lid = 0
        head.quick = 13
      }
      return
    }
    if (this.#frozen > 0) {
      this.#frozen -= dt
      dog.stay(dt, 12)
      for (const head of [R, M]) {
        head.look(car.lens.x, car.lens.y, car.lens.z)
        head.ears = 1
        head.brow = -1
        head.lid = 0
        head.quick = 14
      }
      return
    }
    if (this.#beat === 1) {
      if (dog.turn(dt, this.#door.x, this.#door.z, 2.7) < 0.7) this.#beat = 2
      M.drop = R.drop = 0.35
      M.face(Math.sin(t * 3) * 0.3, -0.1)
      R.look(car.x, car.y + 1, car.z)
      return
    }
    const left = this.#trot(dt, (1.7 + 3.8 * Math.max(0, Math.sin(t * 5))) * Math.max(1, this.#from / 14), 10)
    M.face(Math.sin(t * 1.9) * 0.6, -0.12)
    M.drop = 0.42
    R.drop = 0.3
    if (Math.sin(t * 1.3) > 0) R.look(car.x, car.y + 1, car.z)
    else R.face(-1.1 + Math.sin(t * 2.3) * 0.2, 0.05)
    R.ears = M.ears = 0.5
    R.lid = M.lid = 0
    if (left > 0.8 && t < 13) return
    const coming = car.speed > 3 && Math.hypot(car.x - dog.x, car.z - dog.z) > 36 && (DOOR - car.s) * car.along > 0
    if (coming && t < 15) {
      dog.stay(dt)
      R.face(Math.sin(t * 2.4) > 0 ? -1.25 : 0.3, 0.05)
      M.face(Math.sin(t * 2.4) > 0 ? -0.8 : 1, 0.05)
      return
    }
    this.#go('howl')
  }

  _howl(dt: number) {
    const dog = this.#dog
    const wolf = this.#wolf
    const { age: t } = this
    const { quad } = dog
    const { R, M } = dog.heads
    if (!this.#beat) {
      this.#beat = 1
      if (!this.#plan()) this.kind = 'eyes'
      this.#late = this.#shut ? 1 : 0
      this.#enter()
      quad.springs.kick(1, 3)
      quad.springs.kick(0, 2.2)
    }
    dog.pose('stand')
    dog.stay(dt, 14)
    this.#dream(t)
    dog.tail = 0.3
    const far = this.kind === 'eyes'
    if (t < 0.85) {
      for (const head of [R, M]) {
        if (far) head.face(head === R ? -0.9 : 0.5, 0.35)
        else head.look(wolf.quad.x, wolf.quad.y + 2, wolf.quad.z)
        head.quick = 13
      }
    } else this.#glances()
    for (const head of [R, M]) {
      head.ears = 1
      head.brow = -1
      head.lid = 0
    }
    if (t > 1.3) this.#go(this.#late ? 'flee' : 'run')
  }

  #enter() {
    const wolf = this.#wolf
    const trail = this.#trail!
    const { points, at } = trail
    const dir = this.#dir
    if (this.kind === 'eyes') {
      const { quad } = this.#dog
      this.#hands.sound('howlFar', quad.x - Math.sin(this.#block.yaw) * 90, quad.y + 14, quad.z - Math.cos(this.#block.yaw) * 90, 1.2)
      this.#turn('away')
      return
    }
    const back = clamp((this.#run / 9.6 - 0.1) * 16, 15, 60)
    let k = this.#leap
    while (k - dir >= 0 && k - dir < at.length && Math.abs(at[k] - at[this.#leap]) < back) k -= dir
    const n = clamp(k + dir * 2, 0, at.length - 1)
    wolf.appear(points[k * 2], points[k * 2 + 1], Math.atan2(points[k * 2] - points[n * 2], points[k * 2 + 1] - points[n * 2 + 1]))
    wolf.ghost = 0
    wolf.begin('told')
    wolf.ride(trail, dir)
    this.#turn('howl')
  }

  _run(dt: number) {
    const dog = this.#dog
    const car = this.#car
    const { age: t } = this
    const { quad } = dog
    const { R, M, L } = dog.heads
    if (!this.#beat) {
      this.#beat = 1
      this.#path(this.#stop.x, this.#stop.z)
    }
    const there = this.kind === 'eyes' || this.part === 'land' || this.part === 'stare'
    const speed = car.speed > 4 ? clamp(car.speed + 2.5, 9.6, 13) : 9.6
    const left = this.#trot(dt, !there && this.part !== 'chase' && dog.track.left(dog.x, dog.z) < 12 ? 6 : speed, 9)
    dog.pose('stand')
    dog.tail = -0.5
    dog.wag = 0.25
    this.#dream(t, 1)
    L.tongue = 0.6
    L.jaw = 0.2
    for (const head of [R, M]) {
      head.tongue = 1
      head.jaw = 0.42 + 0.08 * Math.sin(t * 13 + (head === R ? 1 : 0))
      head.brow = -0.7
      head.ears = 0.2
      head.lid = 0
    }
    M.face(0, 0.08)
    if (t > 0.6 && t < 1.5) R.look(this.#wolf.quad.x, this.#wolf.quad.y + 1.5, this.#wolf.quad.z)
    else R.face(-0.35, 0.08)
    if (this.#beat === 1 && t > 0.35) {
      this.#beat = 2
      R.speak(0.24)
      this.#hands.sound('barkTry', R.mouth[0], R.mouth[1], R.mouth[2], 0.9, 1.12)
    }
    if (this.kind === 'eyes' && this.part === 'away' && left < 15) this.#eyes()
    if (left < 1 || (there && left < 5.5)) this.#go('stare')
    else if (t > 10) this.#go('flee')
  }

  #eyes() {
    const wolf = this.#wolf
    const { x, z, stance } = this.#block
    wolf.appear(x, z, stance)
    wolf.ghost = 0.72
    wolf.begin('told')
    this.#turn('stare')
  }

  _stare(dt: number) {
    const dog = this.#dog
    const waiting = this.kind !== 'eyes' && (this.part === 'chase' || this.part === 'howl')
    if (waiting && this.age > 0.95) {
      this.age = 0.95
      this.#late += dt
      if (this.#late > 4) return this.#go('flee')
    }
    const { age: t } = this
    const { quad } = dog
    const { gait } = quad
    const { R, M } = dog.heads
    dog.run(dt, 7, 12, true)
    const sliding = quad.speed > 1.2 && t < 1.2
    dog.pose(sliding ? 'brake' : 'cower')
    this.#dream(t)
    dog.wag = 0
    dog.tail = 0.9
    const { face } = this.#wolf
    this.#puff -= dt
    if (sliding && this.#puff < 0) {
      this.#puff = 0.07
      for (let i = 0; i < 2; i++) this.#hands.dust(gait.x[i], gait.y[i], gait.z[i], 1.1)
    }
    const cold = ease(0.5, 0.95, t)
    for (const head of [R, M]) {
      if (this.#wolf.act === 'told') head.look(face.eyes[0][0], face.eyes[0][1], face.eyes[0][2])
      head.ears = lerp(1, -1, cold)
      head.brow = -1
      head.lid = 0
      head.tuck = 0.7 * cold
      head.drop = 0.3 * cold
      head.quick = 11
    }
    quad.roll = Math.sin(t * 41) * 0.012 * cold
    if (!this.#beat && t > 1.45) {
      this.#beat = 1
      this.#hands.sound('dogWhimper', M.mouth[0], M.mouth[1], M.mouth[2], 0.8, 1.1)
    }
    if (t > 2.15) this.#glances()
    if (t > 2.75 && this.kind !== 'eyes') this.#innocent(t)
    if (this.#wolf.act !== 'told' && t > 1) return this.#go('flee')
    if (t > 3.1) this.#go(this.kind === 'eyes' ? 'flee' : 'pass')
  }

  #innocent(t: number) {
    const { R, M } = this.#dog.heads
    const away = this.#dir
    M.face(away * 0.85, 0.5 + 0.08 * Math.sin(t * 2.1))
    R.face(away > 0 ? 0.42 : -1.1, 0.55 + 0.08 * Math.sin(t * 1.7 + 1))
    for (const head of [R, M]) {
      head.jaw = 0.1 + 0.05 * Math.sin(t * 5)
      head.ears = 0.1
      head.brow = -0.6
      head.lid = 0.12
      head.quick = 5
      head.roll = 0.12 * Math.sin(t * 2.4)
    }
  }

  _pass(dt: number) {
    const dog = this.#dog
    const wolf = this.#wolf
    const { age: t } = this
    const { quad } = dog
    const { M } = dog.heads
    if (!this.#beat) {
      this.#beat = 1
      this.#aside()
    }
    dog.pose('creep')
    quad.gait.loft = 1.6
    dog.tail = 0.5
    dog.wag = 0
    this.#dream(t, 0, this.#dir > 0 ? 0.36 : -0.3)
    this.#innocent(t)
    if (Math.sin(t * 2.7) > 0.8) {
      M.look(wolf.quad.x, wolf.quad.y + 2, wolf.quad.z)
      M.quick = 14
      M.lid = 0
    }
    dog.run(dt, 1.6 + 2.2 * Math.max(0, Math.sin(t * 4.4)), 8, false)
    if (wolf.act !== 'told') return this.#go('flee')
    if (this.part !== 'bite' && this.#along() > 0.5) this.#turn('bite')
    if (t > 9) this.#go('flee')
  }

  #along() {
    const { quad } = this.#wolf
    const { yaw } = this.#block
    return (this.#dog.x - quad.x) * Math.sin(yaw) + (this.#dog.z - quad.z) * Math.cos(yaw)
  }

  #aside() {
    const { track, x, z } = this.#dog
    const dir = this.#dir
    const spot = { x: 0, z: 0 }
    const rows = [x, z]
    for (let far = -GAP + 1.5; far <= 9; far += 1) {
      this.#lane(this.#from + dir * far, lerp(-0.4, -SIDE, ease(-GAP + 1, -4, far)), spot)
      rows.push(spot.x, spot.z)
    }
    track.set(Float32Array.from(rows))
  }

  #touch() {
    const dog = this.#dog
    const { quad } = dog
    const wolf = this.#wolf
    const [x, y, z] = [quad.x + Math.sin(quad.yaw) * 2.2, quad.y + 2.2, quad.z + Math.cos(quad.yaw) * 2.2]
    this.#hands.stars(x, y, z, 9)
    this.#hands.kick(x, z, 0.24)
    wolf.heat = 3
    this.#go('bite')
    const spot = { x: 0, z: 0 }
    this.#lane(this.#from - this.#dir * 2.4, -SIDE, spot)
    dog.jump(spot.x, spot.z, wrapAngle(this.#block.yaw), 1.75, 0.7, this.#dir)
    dog.heat = 1
  }

  _bite(dt: number) {
    const dog = this.#dog
    const { age: t } = this
    const { heads } = dog
    const deaf = this.kind === 'deaf'
    dog.tail = -0.7
    dog.wag = 0
    if (!dog.hop.on) dog.stay(dt, 12)
    this.#each((head) => {
      head.lid = 0
      head.brow = -1
      head.ears = 1
      head.quick = 12
      head.face(head.tag === 'R' ? -0.5 : head.tag === 'L' ? 0.5 : 0, 0.35)
    })
    if (deaf) this.#dream(t, 1.4)
    const next = YELPS[this.#yelped]
    if (next && t > next[3]) {
      this.#yelped++
      const [tag, name, rate] = next
      if (tag !== 'L' || !deaf) {
        const { mouth } = heads[tag]
        heads[tag].speak(0.22)
        this.#hands.sound(name, mouth[0], mouth[1], mouth[2], 0.8, rate)
      }
    }
    if (!dog.hop.on && t > 0.72) this.#go('flee')
  }

  _flee(dt: number) {
    const dog = this.#dog
    const { age: t } = this
    const { quad, heads, den } = dog
    const { R, M, L } = heads
    if (!this.#beat) {
      this.#beat = 1
      this.#path(this.#home.x, this.#home.z)
    }
    const hurt = this.kind === 'bite'
    const fast = this.kind === 'eyes' ? t < 1.4 : t < 1.7
    const left = this.#trot(dt, fast ? 9.6 : 4.8, fast ? 12 : 5)
    dog.pose(this.#shut && t > 2 ? 'sit' : 'stand')
    const low = ease(1.4, 2.4, t)
    dog.wag = 0
    dog.tail = 1.55
    quad.tilt = 0.05 * (1 - low)
    this.#each((head) => {
      head.ears = -1
      head.brow = -1
      head.drop = 0.22 + 0.4 * low
      head.lid = 0.18 * low
      head.quick = 8
      head.face(head.tag === 'R' ? -0.3 : head.tag === 'L' ? 0.3 : 0, -0.1 - 0.35 * low)
    })
    if (Math.sin(t * 1.7) > 0.55) R.face(-1.35, 0.05)
    if (!hurt) this.#dream(t, fast ? 1 : 0.3)
    else if (Math.sin(t * 1.7 + 2.4) > 0.6) L.face(1.35, 0.05)
    if (this.kind === 'deaf' && t > 2.4 && t < 4.4) {
      L.lid = 1 - 0.7 * ease(2.4, 2.8, t) * (1 - ease(3.9, 4.3, t))
      L.jaw = 0.9 * ease(2.7, 3.2, t) * (1 - ease(3.5, 3.9, t))
      L.drop = 0.3
    }
    if (this.#beat < 3 && t > (this.#beat === 1 ? 0.75 : 3)) {
      this.#beat++
      this.#hands.sound('dogWhimper', M.mouth[0], M.mouth[1], M.mouth[2], this.#beat === 2 ? 0.8 : 0.5, this.#beat === 2 ? 1.15 : 0.95)
    }
    if (left > 0.7 && t < 26) return
    if (Math.hypot(dog.x - den.stone.x, dog.z - den.stone.z) > den.reach - 2) return this.cut()
    this.#go('lock')
  }

  _lock(dt: number) {
    const dog = this.#dog
    const { age: t } = this
    const { chain, hook, heads } = dog
    dog.pose('stand')
    dog.turn(dt, this.#door.x, this.#door.z, 2)
    dog.wag = 0
    dog.tail = 1.4
    const last = chain.at.length - 3
    this.#each((head) => {
      head.ears = -0.8
      head.brow = -0.9
      head.drop = 0.45
      head.lid = 0.15
      head.face(head.tag === 'R' ? -0.7 : head.tag === 'L' ? 0.6 : 0, -0.5)
    })
    if (this.kind !== 'bite') this.#dream(t)
    if (t > 0.3) heads.M.look(chain.at[last], chain.at[last + 1], chain.at[last + 2])
    if (t > 0.4 && this.#beat === 0) chain.call(clamp((t - 0.4) / 0.55, 0.001, 1))
    if (t > 0.95 && this.#beat === 0) {
      this.#beat = 1
      chain.shut(true)
      dog.tether = true
      this.#hands.sound('chainClink', hook[0], hook[1], hook[2], 1.5, 1.1)
      this.#hands.stars(hook[0], hook[1], hook[2], 3)
      dog.quad.springs.kick(1, -2)
    }
    if (t > 1.7) this.#go('sulk')
  }

  _sulk(dt: number) {
    const dog = this.#dog
    const car = this.#car
    const { age: t } = this
    const { R, M, L } = dog.heads
    dog.pose(t < 0.35 ? 'cower' : 'rest')
    dog.stay(dt)
    dog.wag = t > 3.2 ? 0.5 : 0
    dog.tail = lerp(1.2, 0.5, ease(2, 3, t))
    this.#each((head) => {
      head.drop = 0.85
      head.lid = 0.42
      head.ears = -0.7
      head.brow = -0.8
      head.quick = 3.4
      head.face(head.tag === 'R' ? -0.6 : head.tag === 'L' ? 0.6 : 0, -0.05)
    })
    if (t > 1.6) this.#dream(t)
    if (t > 2.2 && t < 3.4) M.look(car.x, car.y + 0.8, car.z)
    if (t > 2.5 && t < 3.2) R.face(0.42, 0)
    if (!this.#beat && t > 0.9) {
      this.#beat = 1
      this.#hands.sound('dogWhimper', M.mouth[0], M.mouth[1], M.mouth[2], 0.4, 0.78)
      this.#hands.dust(M.mouth[0] + M.way[0], M.mouth[1] - 0.5, M.mouth[2] + M.way[2], 0.5)
    }
    if (t < 4) return
    L.lid = 1
    this.#end(120 + this.#random() * 120)
    dog.begin(car.here && Math.hypot(car.x - dog.x, car.z - dog.z) < 30 && car.speed < 1.5 ? 'flop' : 'idle')
  }

  _w_away() {}

  _w_howl(dt: number) {
    const wolf = this.#wolf
    const { face } = wolf
    const t = this.#wait
    wolf.pose('stand')
    wolf.stay(dt)
    if (!this.#part) {
      this.#part = 1
      this.#hands.sound('howl', face.mouth[0], face.mouth[1], face.mouth[2], 1.1)
    }
    const up = ease(0, 0.42, t) * (1 - ease(1.25, 1.6, t))
    face.quick = 6
    face.face(0.04 * Math.sin(t * 2), lerp(0.05, 1.2, up))
    face.rise = 0.42 * up
    face.jaw = 0.36 * ease(0.2, 0.6, t) * (1 - ease(1.3, 1.6, t)) * (1 + 0.1 * Math.sin(t * 21))
    face.ears = lerp(0.4, -0.7, up)
    face.lid = 0.9 * up
    face.hackle = 0.5
    wolf.heat = 0.9
    if (t > 1.45) this.#turn('chase')
  }

  _w_chase(dt: number) {
    const wolf = this.#wolf
    const dog = this.#dog
    const { face, quad, track, leap } = wolf
    const { at } = this.#trail!
    face.face(0, -0.04)
    face.ears = -0.6
    face.hackle = 0.6
    wolf.pose('stand')
    if (leap.on) {
      face.look(dog.x, dog.quad.y + 2, dog.z)
      this.#part = 2
      return
    }
    if (this.#part === 2) {
      this.#skid.x = quad.vx
      this.#skid.z = quad.vz
      this.#turn('land')
      return this._w_land(dt)
    }
    const left = (at[this.#leap] - at[track.at]) * this.#dir
    const due = dog.track.left(dog.x, dog.z) / Math.max(6, dog.quad.speed) - 0.55
    wolf.run(dt, clamp(left / Math.max(0.3, due), 13, 19.5), 16, false)
    if (left > 1.6 && this.#wait < 7) return
    const { x, z } = this.#block
    const far = Math.hypot(x - quad.x, z - quad.z) || 1
    const short = 1 - POUNCE / SKID / far
    const tx = quad.x + (x - quad.x) * short
    const tz = quad.z + (z - quad.z) * short
    wolf.jump(tx, quad.floor(tx, tz), tz, POUNCE, 0.9)
  }

  #glare(snarl: number) {
    const wolf = this.#wolf
    const dog = this.#dog
    const { face } = wolf
    const { M } = dog.heads
    face.look(M.mouth[0], M.mouth[1] + 0.3, M.mouth[2])
    face.snarl = snarl
    face.jaw = 0.26 * snarl
    face.ears = -1
    face.hackle = 1
    face.quick = 9
    face.rise = -0.3
  }

  _w_land(dt: number) {
    const wolf = this.#wolf
    const { quad } = wolf
    const { stance } = this.#block
    const skid = this.#skid
    const slow = Math.exp(-SKID * dt)
    skid.x *= slow
    skid.z *= slow
    const c = Math.cos(quad.yaw)
    const s = Math.sin(quad.yaw)
    quad.speed = -skid.x * s - skid.z * c
    wolf.pose('crouch')
    quad.drive(dt, quad.speed, stance, 0, 8, skid.x * c - skid.z * s)
    this.#glare(0.9)
    this.#puff -= dt
    if (this.#puff < 0 && Math.hypot(skid.x, skid.z) > 1) {
      this.#puff = 0.05
      this.#hands.dust(quad.x + s * 1.2, quad.y, quad.z + c * 1.2, 0.9)
    }
    if (Math.abs(wrapAngle(stance - quad.yaw)) < 0.22 || this.#wait > 1.4) this.#turn('stare')
  }

  _w_stare(dt: number) {
    const wolf = this.#wolf
    const { quad, face } = wolf
    const t = this.#wait
    const step = t > 0.9 && t < 1.7
    wolf.pose('crouch')
    quad.drive(dt, step ? 0.3 : 0, this.#block.stance, 4, 3)
    this.#glare(lerp(1, 0.75, ease(1.2, 2.2, t)))
    wolf.heat += (1.5 + 0.4 * Math.sin(t * 9) - wolf.heat) * Math.min(1, dt * 5)
    if (!this.#part && t > 0.15) {
      this.#part = 1
      this.#hands.sound('wolfGrowl', face.mouth[0], face.mouth[1], face.mouth[2], 1.2)
    }
    if (this.scene === 'pass') return this.#turn('watch')
    if (this.scene === 'flee' && this.kind === 'eyes' && this.age > 0.9) {
      wolf.vanish(18)
      this.#turn('away')
    }
  }

  _w_watch(dt: number) {
    const wolf = this.#wolf
    const dog = this.#dog
    const { face, quad } = wolf
    wolf.pose('stalk')
    const { x, z, stance } = this.#block
    const given = (quad.x - x) * Math.sin(stance) + (quad.z - z) * Math.cos(stance)
    quad.drive(dt, -clamp((GIVE - given) * 2.4, 0, 1.15), stance, 6, 2)
    const back = ease(-3.2, 0, this.#along())
    const { quad: body } = dog
    face.look(lerp(dog.heads.M.mouth[0], body.x + Math.sin(body.yaw) * 1.8, back), body.y + lerp(3, 2, back), lerp(dog.heads.M.mouth[2], body.z + Math.cos(body.yaw) * 1.8, back))
    face.snarl = 0.3 * (1 - back)
    face.lid = 0.3
    face.ears = lerp(-0.6, 0.9, ease(0.2, 1, this.#wait))
    face.hackle = lerp(1, 0.55, ease(0, 1.2, this.#wait))
    face.rise = -0.35
    face.quick = 6
    wolf.heat += (0.7 - wolf.heat) * Math.min(1, dt * 3)
    if (this.scene === 'flee') this.#turn('escort')
  }

  _w_bite(dt: number) {
    const wolf = this.#wolf
    const { quad: body } = this.#dog
    const { face, quad } = wolf
    const t = this.#wait
    const side = this.#dir * 0.75
    const [x, z] = [body.x + Math.sin(body.yaw) * 2 + Math.cos(body.yaw) * side, body.z + Math.cos(body.yaw) * 2 - Math.sin(body.yaw) * side]
    const yaw = Math.atan2(quad.x - x, quad.z - z)
    face.look(x, body.y + 2.1, z)
    face.quick = 20
    face.ears = -1
    face.hackle = 1
    face.snarl = 1
    wolf.pose('crouch')
    if (t < 0.17) {
      quad.lean = 0.28
      face.jaw = 0.5 * ease(0.06, 0.17, t)
      quad.drive(dt, 0, yaw, 8, 6)
      wolf.heat += (2 - wolf.heat) * Math.min(1, dt * 12)
      return
    }
    wolf.pose('stand')
    if (!this.#part) {
      this.#part = 1
      this.#hands.sound('wolfSnap', face.mouth[0], face.mouth[1], face.mouth[2], 1.2)
    }
    if (this.#part === 1) {
      face.jaw = 1
      quad.drive(dt, 0, yaw, 12, 9)
      const { mouth } = face
      const k = Math.min(1, dt / Math.max(dt, SNAP - t))
      quad.x += clamp((x - mouth[0]) * k, -REACH * dt, REACH * dt)
      quad.z += clamp((z - mouth[2]) * k, -REACH * dt, REACH * dt)
      if (t < SNAP) return
      this.#part = 2
      this.#touch()
      return
    }
    face.jaw = 0
    quad.drive(dt, t < 0.55 ? -1.5 : 0, quad.yaw, 30, 3)
    if (t > 0.7) this.#turn('after')
  }

  _w_after(dt: number) {
    const wolf = this.#wolf
    const dog = this.#dog
    const { face } = wolf
    const t = this.#wait
    wolf.pose('stand')
    const shake = ease(0.1, 0.25, t) * (1 - ease(0.55, 0.75, t))
    face.look(dog.x, dog.quad.y + 2, dog.z)
    face.roll = Math.sin(t * 31) * 0.4 * shake
    face.yaw += Math.sin(t * 31 + 1) * 0.3 * shake
    face.quick = 16
    face.ears = 0.5
    face.hackle = lerp(0.8, 0.3, ease(0.4, 1.2, t))
    wolf.heat += (0.6 - wolf.heat) * Math.min(1, dt * 2.4)
    if (!this.#part && t > 0.34) {
      this.#part = 1
      this.#hands.dust(face.mouth[0] + face.way[0] * 0.3, face.mouth[1] - 0.1, face.mouth[2] + face.way[2] * 0.3, TUFT)
    }
    if (t > 0.6) wolf.turn(dt, dog.x, dog.z, 3)
    else wolf.stay(dt)
    if (t > 1.25) this.#turn('escort')
  }

  _w_escort(dt: number) {
    const wolf = this.#wolf
    const dog = this.#dog
    const { face, quad, track } = wolf
    const { center } = dog.den
    if (!this.#part) {
      this.#part = 1
      track.set(dog.track.points)
      track.seek(quad.x, quad.z)
    }
    wolf.pose('stand')
    face.look(dog.x, dog.quad.y + 1.8, dog.z)
    face.rise = 0.14
    face.ears = 0.9
    face.hackle = 0.2
    wolf.heat += (0.5 - wolf.heat) * Math.min(1, dt * 2)
    if (Math.hypot(quad.x - center.x, quad.z - center.z) < 14.8 || this.#wait > 14) return this.#turn('wait')
    const gap = Math.hypot(dog.x - quad.x, dog.z - quad.z)
    wolf.run(dt, clamp(dog.quad.speed + clamp((gap - 6) * 1.5, -5, 2.4), 0, 9.5), 9, false)
  }

  _w_wait(dt: number) {
    const wolf = this.#wolf
    const dog = this.#dog
    const { face } = wolf
    const off = wolf.turn(dt, dog.x, dog.z, 2.2)
    wolf.pose(off < 0.3 && this.#wait > 0.5 ? 'sit' : 'stand')
    face.look(dog.x, dog.quad.y + 1.6, dog.z)
    face.rise = 0.2
    face.ears = 0.9
    face.lid = 0.18
    if (this.scene !== 'sulk' && this.scene !== 'rest') return
    if (!this.#part && this.age > 0.5) {
      this.#part = 1
      this.#hands.sound('wolfBreath', face.mouth[0], face.mouth[1], face.mouth[2], 1.3, 0.92)
      wolf.sigh()
    }
    if (this.age > 1.3) this.#turn('leave')
  }

  _w_leave(dt: number) {
    const wolf = this.#wolf
    const { center } = this.#dog.den
    const { quad, face } = wolf
    wolf.pose('stand')
    const yaw = Math.atan2(center.x - quad.x, center.z - quad.z) + 0.25 * Math.sin(this.#wait * TAU * 0.2)
    quad.drive(dt, 3, yaw, 4, 2.4)
    face.face(0, 0)
    face.ears = 0.3
    if (this.#wait > 1.1 && !wolf.hide) wolf.vanish(18)
  }
}
