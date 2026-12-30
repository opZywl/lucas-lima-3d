import { WALL } from '../../hunt/peak/plan.ts'
import { REACH, TRACES } from '../../hunt/peak/traces.ts'
import type { Ground } from '../../types.ts'
import { clamp, dice, follow, TAU, wrap, type Dice } from '../mind/dice.ts'
import { Footing } from '../mind/footing.ts'
import type { Fence } from '../mind/fence.ts'
import { Herd, type Keeper } from '../mind/herd.ts'
import { move, shove, stand } from '../mind/legs.ts'
import { consider, type Senses, type Speeds } from '../mind/mind.ts'
import { Goat } from './goat.ts'
import { DENS, HOMES, PEAK, PERCHES, type Spot } from './spots.ts'
import { SHAPES, STONES, topOf } from './stones.ts'

export interface Hunter {
  readonly about: boolean
  readonly home?: boolean
  readonly x: number
  readonly y: number
  readonly z: number
}

export type Cry = 'bleat' | 'clack' | 'thud'

interface Perch {
  readonly x: number
  readonly z: number
  readonly top: number
  readonly yaw: number
  readonly wall: boolean
}

const SHADOW = 75
const EYES = 112
const LIT = 5
const TALL = 95
const SLOW = 14
const PETRIFIED = 46
const BACK = 0.98
const WEIGHT = 19
const STEEP = 1.85
const LEAN = [0, 0.35, -0.35, 0.8, -0.8, 1.3, -1.3]
const FEWEST = 5
const LONELY = 0.12
const PLUMP = 1.25
const PLEA = 1.8
const CHILD = 0.55
const GROW = 260
const RUSH = 1.35
const FACED = 1.62
const STEP = 5.6
const CLIMB = 5.2
const NURSERY = 6
const PATIENCE = 2.5
const CIRCLE = 2.3
const SHOULDER = 1.45
const FLAT = 0.55
const BAND = 4
const ELBOW = 0.95
const CRADLE = 3
const NESTS: readonly Spot[] = [[0, 0], [1.7, 0.5], [-1.6, 0.7], [0.3, 1.9], [-0.2, -1.8], [1.9, -1.4], [-1.8, -1.2]]

export class Prey implements Keeper {
  readonly goats: Goat[]
  readonly herd: Herd
  hunter: (() => Hunter | null) | null = null
  cry: ((goat: Goat, name: Cry, volume: number, rate: number) => void) | null = null
  seen: ((x: number, y: number, z: number) => boolean) | null = null
  moved: ((goat: Goat) => void) | null = null
  x = 0
  y = 0
  z = 0
  dread = 0
  #ground: Ground
  #footing: Footing
  #perches: readonly Perch[]
  #random: Dice
  #known = false
  #lit = false
  #from = { x: 0, y: -1e4, z: 0 }
  #swift = 0
  #threatX = PEAK.x
  #threatY = 0
  #threatZ = PEAK.z
  #due = 0
  #hush = 4
  #loss = 0
  #turn = 0
  #speaker: Goat | null = null
  #ring: { x: number; z: number } = { x: 0, z: 0 }
  #slots: Spot[] = []
  #cradle: Spot[] = []
  readonly #posts = new Map<Goat, Spot>()

  constructor(ground: Ground, fence: Fence, count = HOMES.length) {
    this.#ground = ground
    this.#footing = new Footing(ground, fence, STEEP)
    this.#perches = [
      ...PERCHES.map(([x, z]) => ({ x, z, top: NaN, yaw: 0, wall: true })),
      ...STONES.map((stone) => ({ x: stone.x, z: stone.z, top: topOf(stone, ground), yaw: stone.yaw, wall: stone.shape === 'slab' || stone.shape === 'shelf' }))
    ]
    for (const stone of STONES) {
      const { radius, tall } = SHAPES[stone.shape]
      const height = Math.max(2.4, tall * stone.size + 1)
      fence.post(stone.x, topOf(stone, ground) - height, stone.z, radius * stone.size, height - 0.02)
    }
    for (const { x, z, r } of WALL) fence.post(x, ground.height(x, z) - 0.8, z, r, 2)
    for (const { kind, at: [x, z], size } of TRACES) if (REACH[kind].post) fence.post(x, ground.height(x, z) - 0.8, z, REACH[kind].post * size, 0.8 + REACH[kind].tall * size)
    this.#random = dice(733)
    this.goats = HOMES.slice(0, count).map(({ at: [x, z], roam, cliff = false, kid, coat }, i) => {
      const goat = new Goat({ id: 'goat', x, z, pose: i % 3 === 1 ? 'stand' : 'graze', radius: roam, crown: !kid, young: kid }, i, cliff, coat)
      goat.y = ground.height(x, z)
      this.#settle(goat)
      return goat
    })
    for (const goat of this.goats) if (goat.young) goat.mother = this.#parent(goat)
    this.herd = new Herd(this.goats, 'prey')
    this.herd.keeper = this
    this.#gather()
  }

  get ready() {
    let free = 0
    for (const goat of this.goats) {
      if (goat.held) return false
      if (!goat.gone && !goat.young) free++
    }
    return free > FEWEST
  }

  crowded(x: number, z: number, radius: number): boolean {
    return this.goats.some((goat) => !goat.gone && !goat.held && Math.hypot(goat.x - x, goat.z - z) < radius)
  }

  nearest(x: number, z: number, radius = 60): Goat | null {
    let best: Goat | null = null
    let score = Infinity
    for (const goat of this.goats) {
      if (goat.held || goat.gone || goat.young || goat.cliff || goat.state === 'fall') continue
      const far = Math.hypot(goat.x - x, goat.z - z)
      if (far > radius) continue
      const own = far - (goat.slow ? 40 : 0) + (goat.state === 'hide' ? 14 : 0) + this.#footing.slope(goat.x, goat.z) * 45
      if (own >= score) continue
      score = own
      best = goat
    }
    if (!best) return null
    best.slow = SLOW
    if (best.state === 'hide' || best.state === 'bolt') {
      best.state = 'dither'
      best.timer = 0
    }
    return best
  }

  take(goat: Goat): boolean {
    if (goat.held || goat.gone) return false
    this.#calm(goat)
    goat.dismount()
    goat.state = 'held'
    goat.mode = 'wary'
    goat.still = 'kick'
    goat.loose = true
    goat.idleHands = 0
    goat.timer = 0.9
    goat.leap.time = -1
    goat.vx = goat.vy = goat.vz = goat.swing = goat.swingSpeed = goat.tip = goat.tipSpeed = 0
    this.cry?.(goat, 'bleat', 1, 1.2)
    this.scare(goat.x, goat.z, 9)
    return true
  }

  carry(goat: Goat, x: number, y: number, z: number, yaw: number, size = 1): void {
    if (!goat.held) return
    goat.idleHands = 0
    goat.leap.tx = x
    goat.leap.ty = y
    goat.leap.tz = z
    goat.yaw = wrap(yaw)
    goat.shrink = clamp(size, 0, 1)
    this.#hang(goat)
    this.moved?.(goat)
  }

  done(goat: Goat): void {
    if (goat.gone) return
    this.#calm(goat)
    goat.state = 'gone'
    goat.shrink = 0
    goat.slow = 0
    goat.timer = 60 + this.#random() * 60
    for (const kid of this.goats) if (kid.mother === goat) kid.mother = this.#parent(kid)
    this.#rally()
  }

  drop(goat: Goat): void {
    if (!goat.held) return
    goat.state = 'fall'
    goat.shrink = 1
    goat.hops = 0
    goat.slow = 0
    goat.swingSpeed = (this.#random() - 0.5) * 9
    goat.tipSpeed = 5
    goat.vy = Math.min(goat.vy, 4)
  }

  scare(x: number, z: number, seconds = 8): void {
    this.#threatX = x
    this.#threatZ = z
    this.#threatY = this.#ground.height(x, z)
    if (!this.dread) this.#startle()
    this.dread = Math.max(this.dread, seconds)
  }

  tick(dt: number): void {
    this.#hush = Math.max(0, this.#hush - dt)
    if (!this.dread && this.#loss) {
      this.#loss = Math.max(0, this.#loss - dt)
      this.#turn -= dt
      if (this.#turn < 0) {
        this.#turn = 1.2 + this.#random() * 2.4
        this.#speaker = this.goats[Math.floor(this.#random() * this.goats.length)]
      }
    }
    this.#watch(dt)
    for (const goat of this.goats) {
      goat.slow = Math.max(0, goat.slow - dt)
      if (goat.held || goat.sheen) goat.sheen = clamp(follow(goat.sheen, goat.held ? 1.02 : -0.02, 2.5, dt), 0, 1)
      if (goat.gone) {
        goat.timer -= dt
        if (goat.timer <= 0 && !this.dread) this.#born(goat)
      } else if (goat.held) {
        goat.idleHands += dt
        if (goat.idleHands > LONELY) this.drop(goat)
      } else if (goat.scale > goat.full) goat.scale = Math.max(goat.full, goat.scale - dt * 0.5)
      else if (goat.scale < goat.full) goat.scale = Math.min(goat.full, goat.scale + ((goat.full * (1 - CHILD)) / GROW) * dt)
      else if (goat.young && !goat.kid && !this.seen?.(goat.x, goat.y + 1, goat.z)) this.#grown(goat)
    }
    this.#due -= dt
    if (this.#due < 0) this.#gather()
  }

  live(animal: Goat, dt: number, senses: Senses, speeds: Speeds, time: number): void {
    const { state } = animal
    if (state === 'gone') return
    if (state === 'held') return this.#dangle(animal, dt)
    if (state === 'fall') return this.#drop(animal, dt)
    if (animal.flying) return this.#fly(animal, dt, senses)
    if (state === 'freeze') this.#stare(animal, dt)
    else if (state === 'bolt') this.#bolt(animal, dt, speeds)
    else if (state === 'dither') this.#dither(animal, dt, speeds)
    else if (state === 'hide') this.#hide(animal, dt)
    else if (state === 'ring') this.#guard(animal, dt, senses, speeds)
    else if (state === 'duel') this.#duel(animal, dt, senses, speeds)
    else if (state === 'emerge') this.#emerge(animal, dt)
    else this.#graze(animal, dt, senses, speeds)
    if (animal.flying) return
    const { x, z } = animal
    move(animal, dt, this.#footing, this.herd)
    animal.lag = animal.speed > 0.2 && Math.hypot(animal.x - x, animal.z - z) < animal.speed * dt * 0.35 ? animal.lag + dt : 0
    shove(animal, senses.danger, dt)
    stand(animal, dt, this.#footing, time)
    if (!animal.high) return
    animal.pitch = follow(animal.pitch, 0, 9, dt)
    animal.roll = follow(animal.roll, 0, 9, dt)
  }

  #gather() {
    this.#due = 0.4
    const { herd } = this
    let n = 0
    let x = 0
    let y = 0
    let z = 0
    for (const goat of this.goats) {
      if (goat.gone || goat.held || goat.cliff) continue
      x += goat.x
      y += goat.y
      z += goat.z
      n++
    }
    if (n) {
      this.x = herd.x = x / n
      this.y = herd.y = y / n
      this.z = herd.z = z / n
    }
    herd.reach = 0
    for (const goat of this.goats) if (!goat.gone) herd.reach = Math.max(herd.reach, Math.hypot(goat.x - herd.x, goat.y - herd.y, goat.z - herd.z) + 4)
  }

  #watch(dt: number) {
    const hunter = this.hunter?.()
    this.dread = Math.max(0, this.dread - dt)
    const lit = hunter?.home === true
    if (lit && !this.#lit) {
      this.scare(PEAK.x, PEAK.z, LIT)
      this.#threatY = EYES
    }
    this.#lit = lit
    if (!hunter?.about || dt <= 0) {
      this.#known = false
      this.#from.y = -1e4
      return
    }
    const { x, y, z } = hunter
    const past = this.#from
    const pace = past.y < -1e3 ? 20 : Math.hypot(x - past.x, y - past.y, z - past.z) / dt
    this.#swift = follow(this.#swift, Math.min(pace, 60), 4, dt)
    past.x = x
    past.y = y
    past.z = z
    if (Math.hypot(x - this.x, z - this.z) > SHADOW || y - this.y > TALL) {
      this.#known = false
      return
    }
    if (this.#swift < 3) {
      if (!this.dread) this.#known = true
      return
    }
    if (this.#known && this.#swift < 7) return
    this.#known = false
    this.scare(x, z)
    this.#threatY = y
  }

  #startle() {
    for (const goat of this.goats) if (!goat.held && !goat.gone && goat.state !== 'fall' && !goat.flying) this.#spook(goat)
  }

  #spook(goat: Goat) {
    this.#calm(goat)
    goat.state = 'freeze'
    goat.timer = 0.75 + this.#random() * 0.6 + (goat.slow ? 0.7 : 0)
    goat.den = -1
  }

  #calm(goat: Goat) {
    goat.leap.length = 0
    goat.loose = false
    goat.tempo = 1
    goat.act = null
    goat.next = null
    goat.going = false
    goat.tx = goat.x
    goat.tz = goat.z
    goat.lag = 0
    goat.air = goat.airSpeed = 0
    goat.startle = -1
    goat.rival = null
    goat.goal = -1
  }

  #free(goat: Goat) {
    this.#calm(goat)
    goat.state = 'free'
    goat.mode = 'wary'
    goat.still = goat.deed = 'idle'
    goat.clock = goat.between(0.6, 3)
    goat.whim = goat.between(6, 18)
    this.#rest(goat)
  }

  #rest(goat: Goat) {
    if (!goat.cliff || goat.high) return
    goat.homeX = goat.x
    goat.homeZ = goat.z
    goat.whim = goat.between(1, 6)
  }

  #look(goat: Goat, x: number, y: number, z: number, dt: number, rate = 8) {
    const dx = x - goat.x
    const dz = z - goat.z
    goat.gazeYaw = follow(goat.gazeYaw, clamp(wrap(Math.atan2(-dx, -dz) - goat.yaw), -1.25, 1.25), rate, dt)
    goat.gazePitch = follow(goat.gazePitch, clamp(Math.atan2(y - goat.y - 1.4, Math.hypot(dx, dz)), -0.35, 0.8), rate, dt)
  }

  #pivot(goat: Goat, off: number, rate: number, slack: number) {
    const far = Math.abs(off)
    goat.spin = far < (Math.abs(goat.spin) > 0.2 ? 0.05 : slack) ? 0 : Math.sign(off) * clamp(far * 5, 0.6, rate)
    return far
  }

  #face(goat: Goat, x: number, z: number, rate: number, slack = 0.3) {
    return this.#pivot(goat, wrap(Math.atan2(-(x - goat.x), -(z - goat.z)) - goat.yaw), rate, slack)
  }

  #stare(goat: Goat, dt: number) {
    goat.mode = 'wary'
    goat.still = 'freeze'
    this.#look(goat, this.#threatX, this.#threatY + 4, this.#threatZ, dt)
    goat.timer -= dt
    if (goat.timer > 0) return
    goat.still = 'idle'
    goat.timer = 0
    goat.state = goat.slow ? 'dither' : 'bolt'
    this.#shelter(goat)
    if (this.#random() < 0.6) this.cry?.(goat, 'bleat', 0.8, 1.05 + this.#random() * 0.25)
  }

  #shelter(goat: Goat) {
    const near = DENS.map(([x, z], i) => {
      const crowd = this.goats.reduce((sum, other) => sum + (other !== goat && other.den === i ? 7 : 0), 0)
      return { i, own: Math.hypot(x - goat.x, z - goat.z) - Math.min(24, Math.hypot(x - this.#threatX, z - this.#threatZ)) * 0.4 + crowd }
    }).sort((a, b) => a.own - b.own)
    for (const { i } of near) {
      const [x, z] = DENS[i]
      const nest = NESTS.find(([dx, dz]) => this.#cosy(x + dx, z + dz, goat))
      if (!nest) continue
      goat.den = i
      goat.nestX = x + nest[0]
      goat.nestZ = z + nest[1]
      return
    }
    goat.den = near[0].i
    ;[goat.nestX, goat.nestZ] = DENS[goat.den]
  }

  #cosy(x: number, z: number, goat: Goat) {
    if (this.goats.some((other) => other !== goat && other.den >= 0 && Math.hypot(other.nestX - x, other.nestZ - z) < 1.2)) return false
    return this.#footing.slope(x, z) < FLAT && this.#clear(x, z, goat)
  }

  #clear(x: number, z: number, goat: Goat) {
    const ground = this.#ground
    if (Math.hypot(x - PEAK.x, z - PEAK.z) < PEAK.radius || ground.surface(x, z) === 'asphalt') return false
    return this.#footing.depth(x, z) < 0.1 && !this.#footing.fence.hit(x, ground.height(x, z), z, goat.trait.half)
  }

  #beside(goat: Goat, x: number, z: number) {
    for (const other of this.goats) if (other !== goat && !other.gone && !other.held && Math.hypot(other.x - x, other.z - z) < ELBOW && Math.abs(other.y - goat.y) < 1.5) return other
    return null
  }

  #squeeze(goat: Goat, speeds: Speeds) {
    const other = this.#beside(goat, goat.x, goat.z)
    if (!other || other.flying) return false
    const base = Math.atan2(goat.x - other.x + 0.01, goat.z - other.z)
    for (const turn of LEAN) {
      const x = goat.x + Math.sin(base + turn) * 1.4
      const z = goat.z + Math.cos(base + turn) * 1.4
      if (this.#beside(goat, x, z) || !this.#footing.open(x, z, goat.trait.half)) continue
      goat.go(x, z, speeds[0], 0.2)
      return true
    }
    return false
  }

  #bounce(goat: Goat, tx: number, tz: number, step: number) {
    const dx = tx - goat.x
    const dz = tz - goat.z
    const left = Math.hypot(dx, dz)
    const base = Math.atan2(dx, dz)
    const reach = Math.min(left, step)
    let best = Infinity
    let bx = tx
    let bz = tz
    for (const turn of LEAN) {
      const far = reach * (1 - Math.abs(turn) * 0.22)
      const x = goat.x + Math.sin(base + turn) * far
      const z = goat.z + Math.cos(base + turn) * far
      if (!this.#clear(x, z, goat)) continue
      const own = Math.hypot(tx - x, tz - z) + this.#footing.slope(x, z) * (left > step ? 1.6 : 0.4) + Math.abs(this.#ground.height(x, z) - goat.y) * 0.25 + (this.#beside(goat, x, z) ? 4 : 0)
      if (own >= best) continue
      best = own
      bx = x
      bz = z
    }
    const y = this.#ground.height(bx, bz)
    const far = Math.hypot(bx - goat.x, bz - goat.z)
    const up = Math.max(0, y - goat.y)
    goat.jump(bx, y, bz, 0.4 + far * 0.1 + up * 0.18, clamp(0.42 + far * 0.045 + Math.abs(y - goat.y) * 0.035, 0.44, 0.92))
  }

  #fly(goat: Goat, dt: number, senses: Senses) {
    const { leap } = goat
    const { danger } = senses
    leap.time += dt
    const t = Math.min(1, leap.time / leap.length)
    const u = clamp((t - 0.13) / 0.74, 0, 1)
    const dx = leap.tx - leap.x
    const dz = leap.tz - leap.z
    goat.x = leap.x + dx * u
    goat.z = leap.z + dz * u
    goat.y = leap.y + (leap.ty - leap.y) * u + 4 * leap.high * u * (1 - u)
    const off = wrap(Math.atan2(-dx, -dz) - goat.yaw)
    goat.yaw = wrap(goat.yaw + clamp(off * 10, -9, 9) * dt)
    const climb = leap.ty - leap.y + 4 * leap.high * (1 - 2 * u)
    const air = u > 0 && u < 1
    goat.pitch = follow(goat.pitch, air ? clamp(Math.atan2(climb, Math.hypot(dx, dz) + 0.5) * 0.7, -0.75, 0.75) : goat.pitch, 12, dt)
    goat.roll = follow(goat.roll, 0, 8, dt)
    goat.settled = true
    if (danger.distance < 6 && shove(goat, danger, dt)) {
      leap.x = goat.x - dx * u
      leap.z = goat.z - dz * u
      leap.tx = leap.x + dx
      leap.tz = leap.z + dz
    }
    if (t < 1) return
    this.#land(goat)
  }

  #land(goat: Goat) {
    goat.leap.length = 0
    goat.loose = false
    goat.tempo = 1
    goat.act = null
    goat.clock = goat.between(1.5, 5)
    this.#settle(goat)
    this.cry?.(goat, 'thud', 0.35, 1 + this.#random() * 0.3)
  }

  #settle(goat: Goat) {
    const { x, y, z } = goat
    const on = this.#perches.findIndex((perch) => Math.hypot(perch.x - x, perch.z - z) < 0.5 && !(Math.abs(perch.top - y) > 1.6))
    if (on < 0) return
    const { top } = this.#perches[on]
    goat.perch = on
    if (on === goat.goal) goat.goal = -1
    if (Number.isNaN(top)) return
    goat.y = top
    goat.mount(x, top, z)
  }

  #bolt(goat: Goat, dt: number, speeds: Speeds) {
    goat.mode = 'flee'
    goat.still = 'idle'
    const { nestX: x, nestZ: z } = goat
    const left = Math.hypot(x - goat.x, z - goat.z)
    if (left < 0.7) {
      this.#calm(goat)
      goat.state = 'hide'
      goat.timer = goat.between(5, 11)
      return
    }
    goat.timer -= dt
    if (goat.timer > 0) return
    if (goat.high) {
      this.#bounce(goat, x, z, goat.between(4, 6))
      return
    }
    if (goat.stuck) this.#bounce(goat, x, z, goat.between(3, 5))
    else if (left > 5.5 && this.#footing.path(goat.x, goat.z, x, z, goat.trait.half)) {
      goat.go(x, z, speeds[2] * RUSH, 0.8)
      goat.timer = 0.35
      if (goat.air === 0 && this.#random() < 0.5) goat.airSpeed = 3 + this.#random()
    } else if (left > 7 && this.#footing.open(goat.x + ((x - goat.x) / left) * 4, goat.z + ((z - goat.z) / left) * 4, goat.trait.half, 0.4) && this.#random() < 0.6) {
      goat.go(goat.x + ((x - goat.x) / left) * 4, goat.z + ((z - goat.z) / left) * 4, speeds[2] * RUSH, 0.8)
      goat.timer = 0.4
    } else {
      this.#bounce(goat, x, z, goat.between(4, 6))
      goat.timer = goat.between(0.02, 0.16)
    }
  }

  #dither(goat: Goat, dt: number, speeds: Speeds) {
    goat.mode = 'flee'
    goat.still = 'idle'
    goat.timer -= dt
    if (!goat.slow) {
      goat.state = 'bolt'
      return
    }
    const { x: hx, y: hy, z: hz } = this.#from
    if (!goat.high && Math.hypot(hx - goat.x, hy - goat.y, hz - goat.z) < PETRIFIED) {
      goat.mode = goat.speed > 0.3 ? 'flee' : 'wary'
      goat.still = 'freeze'
      goat.going = false
      goat.tx = goat.x
      goat.tz = goat.z
      goat.timer = 0.5
      return this.#look(goat, hx, hy, hz, dt, 10)
    }
    if (goat.timer > 0 && goat.going) return
    if (goat.timer > 0) return
    goat.timer = goat.between(0.6, 1.3)
    goat.side = -goat.side
    const base = Math.atan2(goat.x - this.#threatX, goat.z - this.#threatZ) + goat.side * goat.between(0.8, 1.5)
    const far = goat.between(3, 5.5)
    if (goat.high) return this.#bounce(goat, goat.x + Math.sin(base) * far, goat.z + Math.cos(base) * far, far)
    for (const turn of LEAN) {
      const x = goat.x + Math.sin(base + turn) * far
      const z = goat.z + Math.cos(base + turn) * far
      if (this.#footing.slope(x, z) > 0.7 || !this.#footing.path(goat.x, goat.z, x, z, goat.trait.half)) continue
      goat.go(x, z, speeds[2] * goat.between(0.75, 1), 0.5)
      break
    }
    if (this.#random() < 0.5) this.cry?.(goat, 'bleat', 0.9, 1.15 + this.#random() * 0.2)
  }

  #hide(goat: Goat, dt: number) {
    goat.mode = 'wary'
    goat.still = 'freeze'
    this.#face(goat, this.x, this.z, 3)
    this.#look(goat, this.#threatX, this.#threatY + 4, this.#threatZ, dt, 4)
    if (this.dread) return
    goat.timer -= dt
    if (goat.timer > 0) return
    if (!this.#loss || !this.#enlist(goat)) return this.#free(goat)
    goat.state = 'ring'
    goat.hops = 16
    goat.timer = 0
  }

  #rally() {
    const flock = this.goats.filter((goat) => !goat.gone && !goat.held && !goat.cliff)
    this.#posts.clear()
    if (flock.length < BAND) return
    const kids = Math.min(CRADLE, flock.filter((goat) => goat.young).length)
    const guards = flock.length - kids
    const wide = Math.max(CIRCLE, (guards * SHOULDER) / TAU)
    let best = -Infinity
    for (const { at: [x, z], cliff } of HOMES) {
      if (cliff) continue
      let own = -Math.hypot(x - this.x, z - this.z) * 0.12
      for (let i = 0; i < 12; i++) {
        const turn = (i / 12) * TAU
        const px = x + Math.sin(turn) * wide
        const pz = z + Math.cos(turn) * wide
        if (this.#clear(px, pz, flock[0]) && this.#footing.slope(px, pz) < FLAT) own++
      }
      if (own <= best) continue
      best = own
      this.#ring = { x, z }
    }
    const { x, z } = this.#ring
    const first = this.#random() * TAU
    const circle = (count: number, radius: number) => Array.from({ length: count }, (_, i): Spot => {
      const turn = first + (i / count) * TAU
      return [x + Math.sin(turn) * radius, z + Math.cos(turn) * radius]
    })
    this.#slots = circle(guards, wide)
    this.#cradle = circle(kids, kids > 1 ? 0.35 + kids * 0.12 : 0)
    this.#loss = 46 + this.#random() * 16
  }

  #enlist(goat: Goat) {
    if (goat.cliff) return false
    if (this.#posts.has(goat)) return true
    const slots = goat.young && this.#cradle.length ? this.#cradle : this.#slots
    let best = -1
    let near = Infinity
    slots.forEach(([sx, sz], i) => {
      const far = Math.hypot(sx - goat.x, sz - goat.z)
      if (far >= near) return
      near = far
      best = i
    })
    if (best < 0) return false
    this.#posts.set(goat, slots.splice(best, 1)[0])
    return true
  }

  #around(goat: Goat, x: number, z: number): Spot {
    const { x: cx, z: cz } = this.#ring
    const here = Math.atan2(goat.x - cx, goat.z - cz)
    const off = wrap(Math.atan2(x - cx, z - cz) - here)
    const deep = Math.hypot(x - cx, z - cz)
    if (deep < 1 || Math.abs(off) < 0.7) return [x, z]
    const turn = here + Math.sign(off) * 0.6
    const wide = deep + 1.7
    return [cx + Math.sin(turn) * wide, cz + Math.cos(turn) * wide]
  }

  #guard(goat: Goat, dt: number, senses: Senses, speeds: Speeds) {
    const { danger } = senses
    const post = this.#posts.get(goat)
    danger.meet(goat.x, goat.y, goat.z)
    if (!post || !this.#loss || (danger.time < 1.6 && Math.abs(danger.miss) < 3)) return this.#free(goat)
    const [x, z] = post
    const left = Math.hypot(x - goat.x, z - goat.z)
    goat.mode = 'wary'
    goat.still = 'idle'
    goat.timer -= dt
    if (left > 0.5 && goat.hops > 0) {
      if (goat.timer > 0) return
      const [tx, tz] = this.#around(goat, x, z)
      if (goat.high || goat.stuck || !this.#footing.path(goat.x, goat.z, tx, tz, goat.trait.half)) {
        goat.hops--
        return this.#bounce(goat, tx, tz, goat.between(2.2, 3.4))
      }
      goat.go(tx, tz, left > 5 ? speeds[1] * RUSH : speeds[0], 0.3)
      goat.timer = 0.6
      return
    }
    goat.going = false
    const { x: cx, z: cz } = this.#ring
    const inside = Math.hypot(goat.x - cx, goat.z - cz) < 1
    this.#face(goat, inside ? this.#threatX : goat.x + (goat.x - cx) * 6, inside ? this.#threatZ : goat.z + (goat.z - cz) * 6, 2.6)
    if (Math.abs(wrap(Math.atan2(goat.x - this.#threatX, goat.z - this.#threatZ) - goat.yaw)) < 1.5) this.#look(goat, this.#threatX, this.#threatY + 4, this.#threatZ, dt, 3)
    else this.#look(goat, goat.x - Math.sin(goat.yaw + goat.glanceYaw) * 20, goat.y + 9, goat.z - Math.cos(goat.yaw + goat.glanceYaw) * 20, dt, 2)
    if (goat.act) {
      goat.clock -= dt
      if (goat.clock <= 0) goat.act = null
      return
    }
    if (goat !== this.#speaker) return
    this.#speaker = null
    goat.act = goat.young || this.#random() < 0.4 ? 'bleat' : 'stamp'
    goat.actTime = 0
    goat.clock = 1.6
    if (goat.act === 'bleat') this.cry?.(goat, 'bleat', 0.8, goat.young ? 1.45 : 0.9 + this.#random() * 0.2)
  }

  #graze(goat: Goat, dt: number, senses: Senses, speeds: Speeds) {
    if (this.dread) return this.#spook(goat)
    if (goat.lag > 0.6) goat.going = false
    const wary = goat.mode === 'flee'
    if (goat.mother && !goat.mother.gone && !goat.high) {
      const turn = goat.homeYaw
      goat.baseX = goat.homeX = goat.mother.x + Math.sin(turn) * 1.9
      goat.baseZ = goat.homeZ = goat.mother.z + Math.cos(turn) * 1.9
    }
    consider(goat, dt, this.herd, senses, speeds)
    if (goat.act !== 'bleat') goat.voiced = false
    else if (!goat.voiced) this.#call(goat)
    if (goat.high) this.#align(goat)
    if (goat.mode === 'flee' && !wary && !goat.high) {
      const far = Math.hypot(goat.tx - goat.x, goat.tz - goat.z)
      if (far < 7) this.#bounce(goat, goat.tx, goat.tz, 7)
      if (this.#random() < 0.7) this.cry?.(goat, 'bleat', 0.9, 1.1 + this.#random() * 0.2)
      return
    }
    if (goat.mode !== 'calm' || goat.act || goat.going) return
    if (goat.goal >= 0) return this.#climb(goat)
    if (!goat.high && this.#squeeze(goat, speeds)) return
    const off = Math.hypot(goat.x - goat.homeX, goat.z - goat.homeZ)
    if (off > goat.radius + 9 || (off > 1 && !goat.high && this.#footing.slope(goat.x, goat.z) > FLAT)) return this.#return(goat)
    goat.whim -= dt
    if (goat.whim > 0) return
    goat.whim = goat.cliff ? goat.between(4, 11) : goat.between(9, 26)
    if (goat.cliff) return this.#aspire(goat, 16, true)
    if (goat.high) return this.#return(goat)
    if (this.#random() < 0.42 && this.#aspire(goat, 15, false)) return
    if (goat.young || this.#random() < 0.35) return this.#prance(goat)
    this.#challenge(goat)
  }

  #call(goat: Goat) {
    goat.voiced = true
    if (this.#hush > 0) return
    this.#hush = 2.2 + this.#random() * 5
    this.cry?.(goat, 'bleat', 0.75, goat.young ? 1.45 : 0.88 + this.#random() * 0.24)
  }

  #return(goat: Goat) {
    this.#bounce(goat, goat.baseX, goat.baseZ, goat.between(2.6, 4.4))
  }

  #aspire(goat: Goat, reach: number, wall: boolean) {
    let best = -1
    let score = Infinity
    this.#perches.forEach(({ x, z, top, wall: steep }, i) => {
      if (i === goat.perch || (!wall && (steep || Number.isNaN(top)))) return
      const far = Math.hypot(x - goat.x, z - goat.z)
      if (far > reach || this.goats.some((other) => other !== goat && !other.gone && (other.goal === i || Math.hypot(other.x - x, other.z - z) < 2.4))) return
      const own = far * 0.5 + this.#random() * 8 + (wall && !(steep && top) ? 4 : 0)
      if (own >= score) return
      score = own
      best = i
    })
    if (best < 0) return false
    goat.goal = goat.perch = best
    goat.hops = 0
    if (goat.cliff) {
      goat.baseX = this.#perches[best].x
      goat.baseZ = this.#perches[best].z
    }
    this.#climb(goat)
    return true
  }

  #climb(goat: Goat) {
    const { x, z, top } = this.#perches[goat.goal]
    const y = Number.isNaN(top) ? this.#ground.height(x, z) : top
    const far = Math.hypot(x - goat.x, z - goat.z)
    const { goal } = goat
    if (goat.hops++ > 9) {
      goat.goal = -1
      return this.#rest(goat)
    }
    if (far < STEP && y - goat.y < CLIMB) {
      const up = Math.abs(y - goat.y)
      goat.jump(x, y, z, 0.55 + far * 0.08 + Math.max(0, y - goat.y) * 0.16, clamp(0.46 + far * 0.04 + up * 0.04, 0.48, 0.95))
    } else {
      const next = this.#stair(goat, x, y, z)
      if (next) goat.jump(next.x, next.top, next.z, 0.6 + Math.max(0, next.top - goat.y) * 0.16, 0.66)
      else this.#bounce(goat, x, z, goat.between(2.8, 4.4))
    }
    goat.goal = goal
  }

  #stair(goat: Goat, x: number, y: number, z: number) {
    let best: Perch | null = null
    let score = Math.hypot(x - goat.x, (y - goat.y) * 0.8, z - goat.z) - 0.8
    for (const perch of this.#perches) {
      if (Number.isNaN(perch.top) || perch.top - goat.y > CLIMB) continue
      const far = Math.hypot(perch.x - goat.x, perch.z - goat.z)
      if (far > STEP || far < 0.8 || this.goats.some((other) => other !== goat && !other.gone && Math.hypot(other.x - perch.x, other.z - perch.z) < 1.8)) continue
      const own = Math.hypot(x - perch.x, (y - perch.top) * 0.8, z - perch.z)
      if (own >= score) continue
      score = own
      best = perch
    }
    return best
  }

  #align(goat: Goat) {
    if (goat.act || goat.going) return
    const perch = this.#perches[goat.perch]
    if (!perch?.wall || Number.isNaN(perch.top)) return
    const off = wrap(perch.yaw + Math.PI / 2 - goat.yaw)
    const turn = Math.abs(off) > Math.PI / 2 ? wrap(off + Math.PI) : off
    if (goat.tied) goat.homeYaw = wrap(goat.yaw + turn)
    else this.#pivot(goat, turn, 1.6, 0.2)
  }

  #prance(goat: Goat) {
    const turn = this.#random() * TAU
    const far = goat.between(1.6, 3.2)
    const x = goat.x + Math.sin(turn) * far
    const z = goat.z + Math.cos(turn) * far
    if (goat.high || Math.hypot(x - goat.homeX, z - goat.homeZ) > goat.radius + 2 || this.#footing.slope(x, z) > 0.8) return
    this.#bounce(goat, x, z, far)
    goat.leap.high += 0.5
    if (goat.young) goat.whim = goat.between(0.4, 6)
  }

  #challenge(goat: Goat) {
    let rival: Goat | null = null
    let near = 9
    for (const other of this.goats) {
      if (other === goat || other.high || other.state !== 'free' || other.mode !== 'calm' || other.flying || other.act || other.going || other.young || other.cliff) continue
      const far = Math.hypot(other.x - goat.x, other.z - goat.z)
      if (far > near || far < 1) continue
      near = far
      rival = other
    }
    if (!rival) return
    const mx = (goat.x + rival.x) / 2
    const mz = (goat.z + rival.z) / 2
    if (this.#footing.slope(mx, mz) > 0.5) return
    const ux = (goat.x - rival.x) / near
    const uz = (goat.z - rival.z) / near
    const rounds = this.#random() < 0.5 ? 2 : 3
    for (const [one, other, side] of [[goat, rival, 1], [rival, goat, -1]] as const) {
      const x = mx + ux * FACED * side
      const z = mz + uz * FACED * side
      if (!this.#footing.open(x, z, one.trait.half)) return
      this.#calm(one)
      one.state = 'duel'
      one.rival = other
      one.side = side
      one.rounds = rounds
      one.hops = 0
      one.timer = 5
      one.still = 'idle'
      one.go(x, z, 1.5, 0.2)
    }
  }

  #duel(goat: Goat, dt: number, senses: Senses, speeds: Speeds) {
    const { rival } = goat
    const { danger } = senses
    danger.meet(goat.x, goat.y, goat.z)
    if (!rival || rival.rival !== goat || (danger.time < 1.6 && Math.abs(danger.miss) < 3)) return this.#free(goat)
    goat.mode = 'calm'
    goat.timer -= dt
    this.#look(goat, rival.x, rival.y + 1.4, rival.z, dt)
    if (goat.hops === 0) {
      if (goat.timer < 0) return this.#free(goat)
      if (goat.going) return
      const off = this.#face(goat, rival.x, rival.z, 5, 0.1)
      if (goat.side < 0 || off > 0.12 || rival.going || goat.timer > 4.6) return
      this.#play(goat, rival, 'stamp', 1.4)
      return
    }
    this.#face(goat, rival.x, rival.z, 5, 0.1)
    if (goat.hops === 2 && goat.timer < 0.95 && goat.whim < 0) {
      goat.whim = 9
      goat.airSpeed = 1.5
      if (goat.side > 0) this.cry?.(goat, 'clack', 1, 0.95 + this.#random() * 0.15)
    }
    if (goat.timer > 0 || goat.side < 0) return
    if (goat.hops === 1) return this.#play(goat, rival, 'butt', 1.9)
    if (--goat.rounds > 0) return this.#play(goat, rival, 'stamp', 1.2)
    const winner = this.#random() < 0.5 ? goat : rival
    const loser = winner === goat ? rival : goat
    const dx = loser.x - winner.x
    const dz = loser.z - winner.z
    const far = Math.hypot(dx, dz) || 1
    this.#free(winner)
    this.#free(loser)
    winner.deed = winner.act = 'bleat'
    winner.clock = 6
    this.cry?.(winner, 'bleat', 1, 0.86)
    loser.mode = 'flee'
    loser.go(loser.x + (dx / far) * 5, loser.z + (dz / far) * 5, speeds[1] * RUSH, 0.4)
  }

  #play(goat: Goat, rival: Goat, act: 'stamp' | 'butt', seconds: number) {
    for (const one of [goat, rival]) {
      one.act = act
      one.actTime = 0
      one.clock = seconds + 1
      one.timer = seconds
      one.hops = act === 'butt' ? 2 : 1
      one.whim = act === 'butt' ? -1 : 9
    }
  }

  #emerge(goat: Goat, dt: number) {
    goat.mode = 'calm'
    goat.still = 'idle'
    goat.timer -= dt
    this.#look(goat, this.x, this.y + 1, this.z, dt)
    if (goat.timer > 0) return
    if (goat.hops <= 0 || Math.hypot(goat.homeX - goat.x, goat.homeZ - goat.z) < 3) return this.#free(goat)
    goat.hops--
    this.#bounce(goat, goat.homeX, goat.homeZ, goat.between(1.8, 2.8))
    goat.leap.high += 0.45
    goat.timer = goat.between(0.05, 0.3)
    if (goat.hops % 3 === 0) this.cry?.(goat, 'bleat', 0.8, 1.5)
  }

  #born(goat: Goat) {
    const dens = DENS.slice(0, NURSERY).filter(([x, z]) => !this.seen?.(x, this.#ground.height(x, z) + 0.5, z))
    if (!dens.length) {
      goat.timer = PATIENCE
      return
    }
    const [x, z] = dens[Math.floor(this.#random() * dens.length)]
    this.#calm(goat)
    goat.dismount()
    goat.x = x
    goat.z = z
    goat.y = this.#ground.height(x, z)
    goat.scale = goat.full * CHILD
    goat.shrink = 1
    goat.pitch = goat.roll = 0
    goat.settled = false
    goat.young = true
    goat.crown = false
    goat.state = 'emerge'
    goat.hops = 24
    goat.timer = 1.2
    const [hx, hz] = this.#house(goat)
    goat.mother = this.#parent(goat)
    goat.yaw = Math.atan2(-(hx - x), -(hz - z))
    this.cry?.(goat, 'bleat', 0.9, 1.5)
  }

  #house(goat: Goat): Spot {
    const { at } = HOMES[this.goats.indexOf(goat)]
    goat.baseX = goat.homeX = at[0]
    goat.baseZ = goat.homeZ = at[1]
    return at
  }

  #parent(kid: Goat) {
    const [x, z] = HOMES[this.goats.indexOf(kid)].at
    let best: Goat | null = null
    let near = Infinity
    for (const goat of this.goats) {
      if (goat === kid || goat.young || goat.cliff || goat.gone || goat.held) continue
      const far = Math.hypot(goat.baseX - x, goat.baseZ - z)
      if (far >= near) continue
      near = far
      best = goat
    }
    return best
  }

  #grown(goat: Goat) {
    goat.young = false
    goat.crown = true
    goat.mother = null
    if (!goat.high) this.#house(goat)
  }

  #hang(goat: Goat) {
    const { leap } = goat
    const long = BACK * goat.scale * goat.shrink
    const { yaw, tip: pitch, swing: roll } = goat
    const x = -Math.sin(roll)
    const y = Math.cos(roll) * Math.cos(pitch)
    const z = Math.cos(roll) * Math.sin(pitch)
    goat.x = leap.tx - (x * Math.cos(yaw) + z * Math.sin(yaw)) * long
    goat.y = leap.ty - y * long
    goat.z = leap.tz - (z * Math.cos(yaw) - x * Math.sin(yaw)) * long
    goat.pitch = pitch
    goat.roll = roll
    goat.air = 0
  }

  #dangle(goat: Goat, dt: number) {
    const { leap } = goat
    goat.still = 'kick'
    goat.timer -= dt
    if (goat.shrink === 1) {
      goat.scale = follow(goat.scale, goat.full * PLUMP, 2.5, dt)
      if (goat.timer < 0) {
        goat.timer = 0.8 + this.#random() * 0.9
        this.cry?.(goat, 'bleat', PLEA, 1.1 + this.#random() * 0.35)
      }
    }
    if (goat.idleHands > dt * 1.5) {
      leap.tx += goat.vx * dt
      leap.ty += goat.vy * dt
      leap.tz += goat.vz * dt
    }
    const fresh = leap.time < 0
    const vx = fresh ? 0 : clamp((leap.tx - leap.x) / dt, -60, 60)
    const vz = fresh ? 0 : clamp((leap.tz - leap.z) / dt, -60, 60)
    const vy = fresh ? 0 : clamp((leap.ty - leap.y) / dt, -60, 60)
    const ax = clamp((vx - goat.vx) / dt, -40, 40)
    const az = clamp((vz - goat.vz) / dt, -40, 40)
    leap.time = 1
    leap.x = leap.tx
    leap.y = leap.ty
    leap.z = leap.tz
    goat.vx = vx
    goat.vy = vy
    goat.vz = vz
    const ahead = -Math.sin(goat.yaw) * ax - Math.cos(goat.yaw) * az
    const aside = Math.cos(goat.yaw) * ax - Math.sin(goat.yaw) * az
    goat.tipSpeed += (-goat.tip * 34 - goat.tipSpeed * 3.2 + ahead * 0.7) * dt
    goat.swingSpeed += (-goat.swing * 34 - goat.swingSpeed * 3.2 + aside * 0.7) * dt
    goat.tip = clamp(goat.tip + goat.tipSpeed * dt, -1, 1)
    goat.swing = clamp(goat.swing + goat.swingSpeed * dt, -1, 1)
    goat.gazeYaw = goat.gazePitch = 0
    this.#hang(goat)
  }

  #drop(goat: Goat, dt: number) {
    goat.vy -= WEIGHT * dt
    goat.x += goat.vx * dt
    goat.y += goat.vy * dt
    goat.z += goat.vz * dt
    goat.pitch += goat.tipSpeed * dt
    goat.roll += goat.swingSpeed * dt
    const floor = this.#ground.height(goat.x, goat.z)
    if (goat.y > floor) return
    goat.y = floor
    this.cry?.(goat, 'thud', 1, 0.9)
    if (goat.vy < -5 && goat.hops++ < 1) {
      goat.vy *= -0.32
      goat.vx *= 0.5
      goat.vz *= 0.5
      return
    }
    this.#calm(goat)
    goat.pitch = wrap(goat.pitch) * 0.4
    goat.roll = wrap(goat.roll) * 0.4
    goat.settled = true
    goat.state = 'freeze'
    goat.act = 'shake'
    goat.clock = 2
    goat.timer = 1.7
  }
}
