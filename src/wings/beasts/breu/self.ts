import GLADES from '../../data/glades.json' with { type: 'json' }
import LEDGES from '../../data/ledges.json' with { type: 'json' }
import { TAU, clamp, damp, ease, lerp, wrapAngle } from '../../math.ts'
import { HEART } from '../crown.ts'
import { Foresight } from '../foresight.ts'
import type { Limber } from '../limber.ts'
import type { Realm } from '../realm.ts'
import { Snare } from '../snare.ts'
import { BREU_BONES, BreuBody, LOW, TALL } from './body.ts'
import { Volt, type Anchor } from './volt.ts'
import { Ward } from './ward.ts'

export type Script = Generator<undefined, unknown, undefined>
export type Floor = (x: number, z: number) => number
export interface Place {
  x: number
  y: number
  z: number
  yaw: number
}

export interface Roost extends Readonly<Place> {
  floor(x: number, z: number): number
  update?(): void
}

export const CLOSE = 0.36
export const OPEN = 0.4
export const COURT = 640
const NEVER = -1e4
const SOUND = 300
const ARC = [BREU_BONES.indexOf('blade'), BREU_BONES.indexOf('tail4'), BREU_BONES.indexOf('tail2'), BREU_BONES.indexOf('hips'), BREU_BONES.indexOf('chest'), BREU_BONES.indexOf('neck2'), BREU_BONES.indexOf('head')]
const TIP_R = BREU_BONES.indexOf('tipR')
const TIP_L = BREU_BONES.indexOf('tipL')
const NOSE = BREU_BONES.indexOf('nose')
const CORNERS = [[1.02, 0.45, -1.9], [-1.02, 0.45, -1.9], [0.86, 1.2, -0.2], [-0.86, 1.2, -0.2], [1.02, 0.5, 1.9], [-1.02, 0.5, 1.9], [0, -0.1, -2.2], [0, -0.1, 2.2]]
const FAN = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.7, -1.7, 2.3, -2.3, 3]

const a = [0, 0, 0]
const b = [0, 0, 0]

export class Self {
  readonly realm: Realm
  readonly field: Ward
  readonly soon: Foresight
  readonly body: BreuBody
  readonly snare: Snare
  readonly volt = new Volt()
  readonly random: () => number
  readonly place: Place = { x: 0, y: 0, z: 0, yaw: 0 }
  readonly right = [0, 0, 0]
  readonly left = [0, 0, 0]
  readonly nose = [0, 0, 0]
  act = 'away'
  clock = 0
  dt = 1 / 60
  age = 0
  gap = 1e9
  seen = 0
  met = false
  folding = false
  guarded = false
  trick = 0
  flinched = false
  horn = 0
  mood = 0
  hum = 0
  charged = 0
  greeting = 0
  ux = 0
  uz = -1
  pace = 0
  side = 1
  out = 0
  ledge = 0
  roost: Roost | null = null
  bed: Roost | null = null
  wanted = ''
  guest: Limber | null = null
  #seat = [0, 0, 0]
  #trod = new Float32Array(GLADES.length).fill(NEVER)
  #spin = 0
  #spun = 0
  #crackle = 0
  #glow = 0
  #lit = false
  #thunder: { at: number; x: number; y: number; z: number; volume: number; rate: number }[] = []
  #snap = 0
  #looked = 0
  #open = true

  constructor(realm: Realm) {
    this.realm = realm
    this.field = new Ward(realm)
    this.soon = new Foresight(realm)
    this.body = new BreuBody(this.field as unknown as ConstructorParameters<typeof BreuBody>[0], realm.stage.bones('breu', BREU_BONES), realm.field)
    this.body.flyer.rovers = realm.rovers
    this.body.fade = 1
    this.random = this.body.random
    this.snare = new Snare(realm, 5)
    realm.stage.root?.add(this.volt.strokes.mesh)
  }

  get spot() {
    return this.body.flyer.spot
  }

  get car() {
    return this.realm.ctx.car
  }

  get wish() {
    return this.body.wish
  }

  get throne(): Roost | null {
    return this.roost ?? this.realm.crown
  }

  get court() {
    const { position } = this.car
    return Math.hypot(position.x - HEART.x, position.z - HEART.z)
  }

  readonly blade: Floor = (x, z) => this.throne?.floor(x, z) ?? this.realm.field.floor(x, z)

  readonly bough: Floor = (x, z) => this.bed?.floor(x, z) ?? this.realm.field.floor(x, z)

  sit() {
    const { throne } = this
    if (!throne) return
    throne.update?.()
    const { x, y, z } = throne
    this.#seat[0] = x
    this.#seat[1] = y
    this.#seat[2] = z
  }

  sway() {
    const { throne } = this
    if (!throne) return
    const [x, y, z] = this.#seat
    this.sit()
    this.body.carry(this.#seat[0] - x, this.#seat[1] - y, this.#seat[2] - z)
  }

  readonly earth: Floor = (x, z) => this.realm.field.floor(x, z)

  readonly eaves: Floor = (x, z) => {
    const [ox, oy, oz, yaw, fr, fl, hr, hl, pour] = LEDGES[this.ledge]
    const s = Math.sin(yaw)
    const c = Math.cos(yaw)
    const dx = x - ox
    const dz = z - oz
    const along = -(dx * s + dz * c)
    const out = dx * c - dz * s
    const front = lerp(fl, fr, clamp(out / 3.3 + 0.5, 0, 1))
    const rear = lerp(hl, hr, clamp(out / 2 + 0.5, 0, 1))
    if (along > 0) return oy + front * Math.min(1.5, along / 1.82)
    if (along > -1) return oy + rear * -along
    return oy + rear + (-pour - rear) * Math.min(1.25, (-along - 1) / 4.2)
  }

  floor: Floor = this.earth

  readonly fork: Anchor = (out) => {
    for (let i = 0; i < 3; i++) out[i] = (this.right[i] + this.left[i]) / 2
  }

  enter(act: string) {
    this.act = act
    this.clock = 0
    this.body.flyer.haste = 1
  }

  drop() {
    const { body } = this
    this.guarded = this.folding = this.flinched = false
    this.hum = this.#spin = this.greeting = 0
    this.guest = null
    body.face.wink.fill(0)
    body.charge = body.spin = body.bank = body.twirl = 0
    body.flyer.trusted = false
    body.flyer.haste = 1
  }

  dice(from: number, to: number) {
    return from + (to - from) * this.random()
  }

  tell(act: string, x = this.spot[0], y = this.spot[1], z = this.spot[2]) {
    this.realm.tell('breu', act, x, y, z)
  }

  sound(name: string, volume: number, rate = 1, near = 24, x = this.spot[0], y = this.spot[1], z = this.spot[2]) {
    this.realm.sound(name, x, y, z, volume, rate, near)
  }

  heading() {
    const { velocity, forward } = this.car
    this.pace = Math.hypot(velocity.x, velocity.z)
    const fx = this.pace > 3 ? velocity.x : forward.x
    const fz = this.pace > 3 ? velocity.z : forward.z
    const size = Math.hypot(fx, fz) || 1
    this.ux = fx / size
    this.uz = fz / size
    return this.pace
  }

  distance() {
    const { spot } = this
    const { position } = this.car
    this.gap = Math.hypot(position.x - spot[0], position.y - spot[1], position.z - spot[2])
    return this.gap
  }

  watch(quick = 5, strong = 1, high = 0.8) {
    const { position } = this.car
    this.body.look(position.x, position.y + high, position.z, this.dt, quick, strong)
  }

  turn(yaw: number, rate = 1.8) {
    const { flyer } = this.body
    const swing = clamp(wrapAngle(yaw - flyer.yaw) * 3.2, -rate, rate)
    flyer.turning += (swing - flyer.turning) * damp(7, this.dt)
    flyer.yaw = wrapAngle(flyer.yaw + flyer.turning * this.dt)
    return Math.abs(wrapAngle(yaw - flyer.yaw))
  }

  hover(x: number, y: number, z: number, vx: number, vz: number, face: number, keen = 0.8, rate = 2.4) {
    const { flyer } = this.body
    const { yaw, turning } = flyer
    flyer.join(x, y, z, vx, 0, vz, face, this.dt, keen)
    flyer.yaw = yaw
    flyer.turning = turning
    this.turn(face, rate)
  }

  towards(x: number, z: number) {
    return Math.atan2(this.spot[0] - x, this.spot[2] - z)
  }

  stand(hurry = 1) {
    const { flyer } = this.body
    flyer.velocity.fill(0)
    flyer.speed = 0
    if (this.floor === this.blade) this.sway()
    this.body.walk(this.dt, this.floor, hurry)
  }

  step(x: number, z: number, pace: number) {
    const { spot, dt } = this
    const dx = x - spot[0]
    const dz = z - spot[2]
    const flat = Math.hypot(dx, dz)
    if (flat < 0.05) return 0
    const { flyer } = this.body
    const face = Math.cos(wrapAngle(Math.atan2(-dx, -dz) - flyer.yaw))
    const go = Math.min(flat, pace * clamp(face * 1.4, 0.05, 1) * dt)
    spot[0] += (dx / flat) * go
    spot[2] += (dz / flat) * go
    flyer.velocity[0] = ((dx / flat) * go) / dt
    flyer.velocity[2] = ((dz / flat) * go) / dt
    flyer.speed = go / dt
    return flat
  }

  begin(x: number, y: number, z: number, yaw: number, standing: 0 | 1, speed = 0, climb = 0) {
    const { body } = this
    const { flyer } = body
    flyer.trusted = false
    flyer.place(x, y, z, yaw)
    flyer.speed = speed
    flyer.velocity[0] = -Math.sin(yaw) * speed
    flyer.velocity[1] = climb
    flyer.velocity[2] = -Math.cos(yaw) * speed
    body.settle(standing)
    body.charge = body.bolt = body.spin = body.bank = body.twirl = 0
    body.look(x - Math.sin(yaw) * 20, y + 1, z - Math.cos(yaw) * 20, 1, 99)
    if (standing) body.plant(this.floor)
  }

  #aloft(x: number, y: number, z: number, vx: number, vz: number) {
    const { field } = this.realm
    for (let up = 0; up < 22; up += 2) if (!field.hits(x, y + up, z, 4.5, 2.6) && !field.hits(x + vx * 0.7, y + up, z + vz * 0.7, 4.5, 2.6)) return y + up
    return y
  }

  *fold(x: number, y: number, z: number, yaw: number, { standing = 1 as 0 | 1, speed = 0, climb = 0, floor = this.earth as Floor, pause = 0, quiet = false, ride = null as (() => void) | null } = {}): Script {
    const { body, volt, realm } = this
    const { flyer, wish } = body
    const { spot } = flyer
    const fresh = body.fade >= 1 || spot[1] < NEVER + 1
    if (!standing && floor === this.earth) y = this.#aloft(x, y, z, -Math.sin(yaw) * speed, -Math.cos(yaw) * speed)
    const way = this.random() < 0.5 ? -1 : 1
    this.folding = true
    if (fresh) {
      const turn = Math.atan2(HEART.x - x, HEART.z - z) + this.dice(-0.7, 0.7)
      const far = this.dice(120, 170)
      a[0] = x + Math.sin(turn) * far
      a[1] = y + this.dice(46, 74)
      a[2] = z + Math.cos(turn) * far
    } else {
      this.sound('fold', 0.9, this.dice(0.94, 1.06), 34)
      const still = body.standing > 0.5
      const [vx, vy, vz] = flyer.velocity
      for (let t = 0; t < CLOSE; t += this.dt) {
        const k = t / CLOSE
        body.fade = k
        body.twirl = way * ease(0, 1, k) * k * 4.4
        Object.assign(wish, { stand: still ? 1 : 0, wrap: 1, night: 1, crouch: still ? 0.9 : 0.2, lids: k > 0.35 ? 1 : 0, perk: -0.6, tuck: 1, lie: 0, sit: 0 })
        const slow = 1 - k
        if (still) this.stand()
        else {
          spot[0] += vx * slow * this.dt
          spot[1] += (vy * slow + 2) * this.dt
          spot[2] += vz * slow * this.dt
        }
        yield
      }
      for (let i = 0; i < 3; i++) a[i] = spot[i] + (i === 1 ? 0.4 : 0)
      if (!quiet) volt.drops(a[0], a[1], a[2], 7, 2.6)
    }
    body.fade = 1
    body.twirl = 0
    const from = [...a]
    const far = Math.hypot(x - from[0], y - from[1], z - from[2])
    const time = clamp(far / 260, 0.16, 0.5)
    const high = Math.min(26, far * 0.16) + 2
    volt.comet(from, [x, y + 0.4, z], high, time + 0.12)
    for (let t = 0; t < time; t += this.dt) {
      const k = ease(0, 1, t / time)
      spot[0] = lerp(from[0], x, k)
      spot[1] = lerp(from[1], y, k) + high * 4 * k * (1 - k)
      spot[2] = lerp(from[2], z, k)
      yield
    }
    this.floor = floor
    this.begin(x, y, z, yaw, standing, speed, climb)
    for (let t = 0; t < pause; t += this.dt) {
      volt.glint(x, y + 0.4, z, 0.9)
      yield
    }
    body.set('wrap', 1)
    body.set('night', 1)
    this.sound('unfold', 0.95, this.dice(0.94, 1.06), 38)
    if (!quiet) volt.drops(x, y + 0.5, z, realm.calm ? 5 : 11, 3.8, 0.34)
    if (realm.field.floor(x, z) < 0.05 && y < 6) for (let i = 0; i < 2; i++) realm.mist.ring(x, 0, z, 0.8, 5 + i * 2.4, 1.2, i * 0.12)
    for (let t = 0; t < OPEN; t += this.dt) {
      const k = Math.min(1, t / OPEN)
      body.fade = 1 - k
      body.twirl = -way * (1 - ease(0, 1, k)) * 2.6
      Object.assign(wish, { stand: standing, wrap: k < 0.45 ? 1 : 0, night: k < 0.6 ? 1 : 0, spread: standing && k > 0.4 ? 1 : 0, flare: standing ? 0 : k > 0.4 ? 0.6 : 0, power: standing ? 0 : 0.6, crouch: 0.8 - k, perk: 0.8, pupil: 1, stars: 1 })
      if (standing) this.stand()
      else {
        spot[0] += flyer.velocity[0] * this.dt
        spot[1] += flyer.velocity[1] * this.dt
        spot[2] += flyer.velocity[2] * this.dt
      }
      ride?.()
      this.watch(8)
      yield
    }
    body.fade = body.twirl = 0
    this.folding = false
    if (!standing) flyer.release()
    this.tell('fold')
    return true
  }

  *vanish(): Script {
    const { body, volt } = this
    const { flyer, wish } = body
    const { spot } = flyer
    const still = body.standing > 0.5
    const way = this.random() < 0.5 ? -1 : 1
    this.folding = true
    this.sound('fold', 0.9, this.dice(0.94, 1.06), 34)
    const [vx, vy, vz] = flyer.velocity
    for (let t = 0; t < CLOSE; t += this.dt) {
      const k = t / CLOSE
      body.fade = k
      body.twirl = way * k * k * 4.4
      Object.assign(wish, { stand: still ? 1 : 0, wrap: 1, night: 1, crouch: 0.6, lids: k > 0.35 ? 1 : 0, tuck: 1, perk: -0.6 })
      if (still) this.stand()
      else {
        const slow = 1 - k
        spot[0] += vx * slow * this.dt
        spot[1] += (vy * slow + 2) * this.dt
        spot[2] += vz * slow * this.dt
      }
      yield
    }
    body.fade = 1
    body.twirl = 0
    const from = [spot[0], spot[1] + 0.4, spot[2]]
    volt.drops(from[0], from[1], from[2], 9, 3)
    const turn = Math.atan2(HEART.x - from[0], HEART.z - from[2]) + this.dice(-0.5, 0.5)
    const far = this.dice(130, 170)
    volt.comet(from, [from[0] + Math.sin(turn) * far, from[1] + 85, from[2] + Math.cos(turn) * far], 6, 0.62)
    for (let t = 0; t < 0.3; t += this.dt) {
      spot[1] += 60 * this.dt
      yield
    }
    this.folding = false
    return true
  }

  *zap(goal: Anchor, move: () => unknown, { time = 0.7, wide = 0.42, forks = 4, land = null as (() => void) | null } = {}): Script {
    const { body, volt } = this
    const { wish } = body
    this.sound('charge', 0.85, 0.74 / time, 36)
    for (let t = 0; t < time; t += this.dt) {
      const k = t / time
      if (move() === true) {
        this.hum = body.charge = 0
        yield
        return false
      }
      body.charge = 0.02 + k * 0.98
      this.hum = 0.25 + 0.75 * k
      wish.fork = 1
      wish.perk = 0.8
      wish.glow = 0.3 + k
      wish.slant = Math.max(wish.slant, 0.45)
      wish.arch = -0.4 * k
      yield
    }
    this.hum = 0
    for (let t = 0; t < 0.13; t += this.dt) {
      move()
      wish.fork = 1
      wish.perk = 0.8
      wish.glow = 1.7
      wish.pupil = 0
      yield
    }
    body.charge = 0
    body.bolt = 1
    volt.bolt(this.fork, goal, { wide, forks, life: 0.36, land })
    this.crack(1)
    body.spring(7)
    body.flicker(1.4)
    this.tell('bolt')
    for (let t = 0; t < 0.4; t += this.dt) {
      const k = t / 0.4
      move()
      wish.fork = 1 - k
      wish.perk = 0.6
      wish.glow = 1.7 * (1 - k)
      wish.jaw = 0.95 * (1 - k * k)
      wish.snarl = 0.7
      wish.lids = 0
      yield
    }
    return true
  }

  crack(power: number, x = this.spot[0], y = this.spot[1], z = this.spot[2]) {
    const { position } = this.realm.ctx.camera
    const away = Math.hypot(x - position.x, y - position.y, z - position.z)
    if (away < 220) this.sound('bolt', power, this.dice(0.92, 1.08), 60, x, y, z)
    this.#thunder.push({ at: this.age + 0.1 + away / SOUND, x, y, z, volume: power * clamp(1.15 - away / 900, 0.3, 1), rate: lerp(1.05, 0.74, clamp(away / 420, 0, 1)) })
  }

  impact(x: number, y: number, z: number, { power = 5, reach = 5.5, wet = false, mark = true } = {}) {
    const { realm, volt } = this
    const { mist, calm, joined } = realm
    const floor = this.field.floor(x, z)
    const sea = wet || (floor < 0.05 && y < 1.6)
    volt.shower(x, y + 0.3, z, sea ? 16 : 24, sea ? 11 : 13, 0.15, sea ? 1.5 : 1)
    this.flash(x, y + 2, z, 1)
    if (sea) {
      volt.ring(x, 0.1, z, 13, 0.8, 14)
      volt.ring(x, 0.1, z, 7.5, 0.55, 9)
      mist.crown(x, 0, z, 1.6, 4.4, 0.95)
      for (let i = 0; i < 2; i++) mist.ring(x, 0, z, 0.8, 7 + i * 4, 1.5 + i * 0.4, i * 0.16)
      for (let i = 0; i < (calm ? 4 : 10); i++) {
        const turn = (i / (calm ? 4 : 10)) * TAU + this.random()
        mist.drop(x, 0.3, z, Math.cos(turn) * 3.6, 6 + this.random() * 4, Math.sin(turn) * 3.6, 0.3 + this.random() * 0.2, 1.1)
      }
      this.sound('splash', 0.7, 0.9, 34, x, y, z)
    } else {
      const show = (joined as any)?.blast?.show
      if (mark && Math.abs(y - floor) < 2.5) {
        show?.scorch(x, floor, z, 2.6, 14)
        show?.ring(x, floor, z, 7.5, 0.5, BLUE)
      }
      for (let i = 0; i < (calm ? 2 : 4); i++) mist.ash(x, y + 0.5, z, (this.random() - 0.5) * 2.4, 2.4 + i * 0.5, (this.random() - 0.5) * 2.4, 1.2 + this.random(), 1.1 + i * 0.3, i * 0.06)
      this.sound('thump', 0.75, 0.9, 40, x, y, z)
    }
    if (power > 0) joined?.physics?.dynamics?.blast({ x, y: y + 0.2, z }, reach, power)
    const { position } = this.car
    const near = Math.hypot(position.x - x, position.y - y, position.z - z)
    if (near < 11) this.thrill(4)
    if (near < 17 && !calm) joined?.rig.kick(0.35 * (1 - near / 17))
  }

  flash(x: number, y: number, z: number, power: number) {
    const light = (this.realm.joined as any)?.engine?.maps?.flash
    if (!light || this.realm.calm) return
    light.place.value.set(x, y, z, 26)
    this.#glow = power
  }

  thrill(seconds: number) {
    if (this.charged < 0.5) {
      this.tell('spark', this.car.position.x, this.car.position.y, this.car.position.z)
      this.realm.sound('spark', this.car.position.x, this.car.position.y + 0.6, this.car.position.z, 0.8, 1, 14)
    }
    this.charged = Math.max(this.charged, seconds)
    ;(this.realm.joined as any)?.vehicle?.charge?.(seconds)
  }

  clear(x: number, y: number, z: number, vx: number, vy: number, vz: number, time: number, wide = 5.8, until = 1, room = 2.4) {
    const { spot, velocity } = this.body.flyer
    for (let i = 1; i <= 12 * until; i++) {
      const t = i / 12
      const p = (1 + 2 * t) * (1 - t) ** 2
      const q = t * (1 - t) ** 2 * time
      const c = t * t * (3 - 2 * t)
      const d = t * t * (t - 1) * time
      if (this.field.hits(p * spot[0] + q * velocity[0] + c * x + d * vx, p * spot[1] + q * velocity[1] + c * y + d * vy, p * spot[2] + q * velocity[2] + c * z + d * vz, wide, room)) return false
    }
    return true
  }

  sightly(x: number, y: number, z: number) {
    const { position } = this.car
    const dx = x - position.x
    const dy = y - position.y - 1.6
    const dz = z - position.z
    const far = Math.hypot(dx, dy, dz)
    const n = Math.floor(far / 4)
    for (let i = 2; i < n - 1; i++) {
      const t = i / n
      if (this.realm.field.shuts(position.x + dx * t, position.y + 1.6 + dy * t, position.z + dz * t)) return false
    }
    return true
  }

  plain(reach = 62) {
    const { realm, body } = this
    const [x, y, z] = body.flyer.spot
    const { position: eye } = realm.ctx.camera
    const { position } = this.car
    const dx = x - eye.x
    const dz = z - eye.z
    const far = Math.hypot(dx, dz)
    if (body.fade > 0.5 || far > reach + (1 - body.standing) * 46 || realm.hidden(x, y + 0.6, z, 1.4)) return false
    const cx = position.x - eye.x
    const cz = position.z - eye.z
    const near = Math.hypot(cx, cz)
    if (near > 3 && far > near) {
      const lean = Math.abs(wrapAngle(Math.atan2(dx, dz) - Math.atan2(cx, cz)))
      if (lean < 0.13 + 1 / far && (y + 1.4 - eye.y) / far < (position.y + 2.7 - eye.y) / (near - 2)) return false
    }
    if (this.#looked++ % 6) return this.#open
    const long = Math.hypot(dx, y + 1.2 - eye.y, dz)
    this.#open = true
    for (let d = Math.max(3, near + 2); d < long - 2.4 && this.#open; d += 2.2) this.#open = !realm.field.shuts(eye.x + (dx / long) * d, eye.y + ((y + 1.2 - eye.y) / long) * d, eye.z + (dz / long) * d)
    return this.#open
  }

  between(x: number, z: number, room: number) {
    const { camera } = this.realm.ctx
    const { position } = this.car
    const dx = position.x - camera.position.x
    const dz = position.z - camera.position.z
    const t = clamp(((x - camera.position.x) * dx + (z - camera.position.z) * dz) / (dx * dx + dz * dz || 1), 0, 1)
    return Math.hypot(camera.position.x + dx * t - x, camera.position.z + dz * t - z) < room
  }

  verge(x: number, z: number) {
    const { lanes } = this.realm
    const at = lanes.locate(x, z)
    return at < 0 ? 99 : Math.abs(lanes.side(at, x, z))
  }

  kerb(x: number, z: number, half: number) {
    const { lanes } = this.realm
    const at = lanes.locate(x, z, this.field.floor(x, z))
    if (at < 0) return false
    const lat = lanes.side(at, x, z)
    if (Math.abs(lat) < 2.8 || Math.abs(lat) > 7.6) return false
    for (let n = -1; n <= 1; n++) {
      const own = clamp(at + n, lanes.first[at], lanes.last[at])
      if (lanes.need(own, lat, half) > 2.6 || lanes.stands(own, lat, half) > 0.5) return false
    }
    return true
  }

  level(x: number, z: number, room: number, slope = 0.8, tall = 2.6) {
    const { field } = this
    const y = field.floor(x, z)
    if (y < 0.3) return false
    const free = field.cover(x, z, room) === 0
    if (!free && !this.kerb(x, z, Math.min(room, 1.5))) return false
    for (let i = 0; i < 6; i++) {
      const turn = (i / 6) * TAU
      if (Math.abs(field.floor(x + Math.cos(turn) * 2.6, z + Math.sin(turn) * 2.6) - y) > slope) return false
    }
    return !free || !field.hits(x, y + 2.4 + tall * 0.85, z, tall, tall * 0.85)
  }

  worth(x: number, y: number, z: number, from = 1.2, to = 5.3) {
    const { soon } = this
    if (this.pace < 3) return 2.4 * soon.clear(x, y, z, 0, 90)
    let sum = 0
    for (let t = from; t <= to; t += 0.8) sum += soon.clear(x, y, z, t)
    return sum
  }

  ahead(near: number, far: number, { time = 2, beside = 3.4, wide = 11.5, room = 4.2, tries = 34, slope = 0.8, least = 1.7, from = 1.2, to = 5.3, side = 0 } = {}) {
    const { soon, field } = this
    soon.look()
    soon.at(time)
    const { x, y: level, z, yaw } = soon
    const s = Math.sin(yaw)
    const c = Math.cos(yaw)
    let best = least
    let found = false
    for (let i = 0; i < tries; i++) {
      const own = (side || (i % 2 ? 1 : -1)) * this.dice(beside, wide)
      const long = this.dice(near, far)
      const px = x - s * long + c * own
      const pz = z - c * long - s * own
      if (!this.level(px, pz, room, slope) || this.between(px, pz, 7)) continue
      const y = field.floor(px, pz)
      if (Math.abs(y - level) > 14) continue
      const worth = this.worth(px, y + 1.6, pz, from, to) + this.random() * 0.4
      if (worth <= best || (this.pace > 3 && soon.nearest(px, pz, 6) < (this.kerb(px, pz, 1.5) ? 3 : 5.8)) || !this.sightly(px, y + 2, pz)) continue
      best = worth
      found = true
      this.#stand(px, y, pz, Math.atan2(px - x, pz - z))
    }
    return found
  }

  #stand(x: number, y: number, z: number, yaw: number) {
    const { place } = this
    place.x = x
    place.y = y
    place.z = z
    place.yaw = yaw
  }

  ground(near: number, far: number, { time = 2, wide = 0.56, room = 1.9 } = {}) {
    const { soon, field } = this
    const pace = soon.look()
    soon.at(time)
    const { x, y: level, z, yaw } = soon
    const { position } = this.car
    let best = -1
    let least = 1e9
    for (let i = 0; i < GLADES.length; i++) {
      const [px, pz, wideness] = GLADES[i]
      const dx = px - x
      const dz = pz - z
      const away = Math.hypot(dx, dz)
      if (wideness < room || away < near || away > far) continue
      const lean = Math.abs(wrapAngle(Math.atan2(-dx, -dz) - yaw))
      if (lean > wide) continue
      if (Math.hypot(px - position.x, pz - position.z) < 12 || this.between(px, pz, 6)) continue
      const y = field.floor(px, pz)
      if (Math.abs(y - level) > 14) continue
      const worth = this.worth(px, y + 1.6, pz)
      if (worth < 1.5) continue
      const cost = -worth * 1.5 - Math.min(wideness, 6) * 0.25 + this.random() * 2 + 6 * Math.max(0, 1 - (this.age - this.#trod[i]) / 500)
      if (cost >= least || (pace > 3 && soon.nearest(px, pz, 6) < 5.8) || !this.sightly(px, y + 2, pz)) continue
      least = cost
      best = i
    }
    if (best < 0) return false
    const [px, pz] = GLADES[best]
    this.#trod[best] = this.age
    this.#stand(px, field.floor(px, pz), pz, Math.atan2(px - x, pz - z))
    return true
  }

  scout(steep = 0.4) {
    const { spot, flyer } = { spot: this.spot, flyer: this.body.flyer }
    let least = 1e9
    for (const fan of FAN) {
      const way = flyer.yaw + fan
      const s = Math.sin(way)
      const c = Math.cos(way)
      let shut = 0
      for (let d = 8; d <= 88 && !shut; d += 9) if (this.field.hits(spot[0] - s * d, spot[1] + 2 + d * steep, spot[2] - c * d, 6, 3)) shut = 100 - d
      const cost = Math.abs(fan) * 11 + shut
      if (cost >= least) continue
      least = cost
      this.out = way
    }
    return least < 60
  }

  *launch(steep = false): Script {
    const { body } = this
    const { flyer, wish } = body
    const { spot } = flyer
    this.guarded = true
    for (let t = 0; t < 0.46; t += this.dt) {
      this.turn(this.out, 2)
      Object.assign(wish, { stand: 1, crouch: 1.3 * ease(0, 0.36, t), perk: -0.4, droop: 0.2, tuck: 0.3 })
      body.ahead(this.dt, 0, 0.3)
      this.stand()
      yield
    }
    flyer.release()
    body.spring(-9)
    this.sound('soft', 0.9, 0.36, 26)
    for (let t = 0; t < 1.25; t += this.dt) {
      const s = Math.sin(flyer.yaw)
      const c = Math.cos(flyer.yaw)
      const out = steep ? Math.min(13, 4 + t * 9) : Math.min(15, 5 + t * 11)
      const lift = (steep ? 13 : 8.4) - t * 3
      flyer.join(spot[0] - s * out * 0.4, spot[1] + lift * 0.4, spot[2] - c * out * 0.4, -s * out, lift, -c * out, flyer.yaw, this.dt, 1.2)
      Object.assign(wish, { stand: 0, power: 1.15, perk: -0.3 })
      body.ahead(this.dt)
      yield
    }
    flyer.release()
    return true
  }

  get doomed() {
    const { spot, velocity } = this.body.flyer
    const { field } = this.realm
    for (let t = 0.15; t < 0.6; t += 0.15) if (field.shuts(spot[0] + velocity[0] * t, spot[1] + velocity[1] * t, spot[2] + velocity[2] * t)) return true
    return this.field.hits(spot[0] + velocity[0] * 0.6, spot[1] + velocity[1] * 0.6, spot[2] + velocity[2] * 0.6, 2.4, 1.6)
  }

  climb(pace = 25) {
    const { spot, body } = this
    body.flyer.steer(spot[0] - Math.sin(this.out) * 60, spot[1] + 26, spot[2] - Math.cos(this.out) * 60, pace, this.dt)
    Object.assign(body.wish, { power: 1.05, perk: -0.3 })
  }

  *away(seconds = this.dice(1.2, 2.2)): Script {
    const { body } = this
    let probe = 0
    this.guarded = true
    body.flyer.trusted = false
    body.flyer.release()
    this.scout()
    for (let t = 0; t < seconds; t += this.dt) {
      probe += this.dt
      if (probe > 0.45) {
        probe = 0
        this.scout()
      }
      if (this.doomed) break
      this.climb()
      body.bank = 0
      if (t > 0.5 && this.gap < 70) this.watch(3, 0.8)
      else body.ahead(this.dt)
      yield
    }
    yield* this.vanish()
    return true
  }

  *leave(): Script {
    const { spot } = this
    const { standing } = this.body
    this.guarded = true
    if (standing > 0.5 && this.random() < 0.55 && this.scout(0.55)) yield* this.launch()
    else if (standing > 0.5 || spot[1] - this.floor(spot[0], spot[2]) < 4) return yield* this.vanish()
    return yield* this.away()
  }

  *swoopTo(x: number, y: number, z: number, yaw: number, time: number, floor: Floor): Script {
    const { body } = this
    const { flyer, wish } = body
    const s = Math.sin(yaw)
    const c = Math.cos(yaw)
    for (let left = time; left > 0.02; left -= this.dt) {
      flyer.swoop(x, y + LOW + 0.3, z, -s * 2.4, -1.4, -c * 2.4, left, this.dt, 44)
      const brake = ease(1.5, 0.75, left)
      Object.assign(wish, { power: lerp(0.12, 1.15, brake), pace: 1.1, flare: brake * ease(0.05, 0.4, left), stand: left < 0.26 ? 1 : 0, crouch: 1.1 })
      this.watch(5, ease(2.6, 1.2, left))
      yield
    }
    this.floor = floor
    body.plant(floor)
    this.thud(1)
    return true
  }

  thud(power: number) {
    const { spot, realm } = this
    const y = this.floor(spot[0], spot[2])
    const wet = y < 0.05
    this.body.spring(5 * power)
    for (let i = 0; i < 7; i++) realm.mist.puff(spot[0] + Math.cos(i * 0.9) * 2.4, y + 0.2, spot[2] + Math.sin(i * 0.9) * 2.4, Math.cos(i * 0.9) * 3.4, 1, Math.sin(i * 0.9) * 3.4, 0.9, 0.8)
    this.sound(wet ? 'splash' : 'thump', 0.75 * power, 0.44, 34)
  }

  *hop(x: number, z: number, high: number, time: number, floor: Floor = this.floor, face = this.towards(x, z), each: ((k: number) => void) | null = null): Script {
    const { body } = this
    const { flyer, wish } = body
    const { spot } = flyer
    for (let t = 0; t < 0.24; t += this.dt) {
      this.turn(face, 5)
      Object.assign(wish, { stand: 1, crouch: 1.25, perk: -0.3, pupil: 0.6, arch: 0.4 })
      this.stand()
      yield
    }
    const from = [...spot]
    const to = floor(x, z) + TALL
    body.spring(-9)
    this.sound('soft', 0.7, 0.5, 20)
    for (let t = 0; t < time; t += this.dt) {
      const k = Math.min(1, t / time)
      spot[0] = lerp(from[0], x, k)
      spot[1] = lerp(from[1], to, k) + high * 4 * k * (1 - k)
      spot[2] = lerp(from[2], z, k)
      flyer.velocity[0] = (x - from[0]) / time
      flyer.velocity[2] = (z - from[2]) / time
      flyer.velocity[1] = (to - from[1]) / time + (high * 4 * (1 - 2 * k)) / time
      flyer.speed = Math.hypot(flyer.velocity[0], flyer.velocity[1], flyer.velocity[2])
      this.turn(face, 4)
      const slope = clamp(Math.atan2(flyer.velocity[1], Math.max(4, Math.hypot(flyer.velocity[0], flyer.velocity[2]))), -0.6, 0.6)
      flyer.pitch += (slope - flyer.pitch) * damp(8, this.dt)
      Object.assign(wish, { stand: k > 0.86 ? 1 : 0, power: k < 0.5 ? 0.9 : 0.1, flare: ease(0.55, 0.8, k) * 0.8, tuck: k < 0.4 ? 0.3 : 0, crouch: 0.4, perk: 0.4, pace: 1.5 })
      body.ahead(this.dt)
      each?.(k)
      yield
    }
    this.floor = floor
    body.plant(floor)
    this.thud(0.8)
    flyer.velocity.fill(0)
    return true
  }

  roll() {
    this.#spin = this.random() < 0.5 ? 1 : -1
    this.#spun = 0
  }

  tick(dt: number) {
    const { body, volt, realm } = this
    this.dt = dt
    this.age += dt
    this.clock += dt
    this.horn = Math.max(0, this.horn - dt)
    this.greeting = Math.max(0, this.greeting - dt)
    this.mood = Math.max(0, this.mood - dt)
    this.heading()
    this.soon.feel(dt)
    body.bolt *= Math.exp(-3.2 * dt)
    if (this.#spin) {
      this.#spun += dt / 0.85
      body.spin = this.#spin * ease(0, 1, this.#spun) * TAU
      if (this.#spun >= 1) {
        this.#spin = 0
        body.spin = 0
      }
    }
    volt.calm = realm.calm
    volt.update(dt)
    for (let i = this.#thunder.length - 1; i >= 0; i--) {
      const { at, x, y, z, volume, rate } = this.#thunder[i]
      if (this.age < at) continue
      this.#thunder.splice(i, 1)
      this.realm.sound('thunder', x, y, z, volume, rate, 150)
    }
    if (this.#glow > 0 || this.#lit) {
      const light = (realm.joined as any)?.engine?.maps?.flash
      this.#glow = Math.max(0, this.#glow - dt * 2.4)
      const gain = 90 * this.#glow * this.#glow
      light?.color.value.setRGB(gain * 0.34, gain * 0.62, gain)
      this.#lit = this.#glow > 0
    }
    if (this.charged > 0) this.#thrilled(dt)
  }

  #thrilled(dt: number) {
    this.charged = Math.max(0, this.charged - dt)
    const vehicle = (this.realm.joined as any)?.vehicle
    const { car } = this
    const hull = vehicle?.body
    if (!hull || vehicle.charge || vehicle.ride || car.airborne || car.afloat || !(car.throttle > 0.1) || car.reverse || this.pace > 44) return
    const v = hull.linvel()
    const push = 5.5 * dt
    hull.setLinvel({ x: v.x + car.forward.x * push, y: v.y, z: v.z + car.forward.z * push }, true)
  }

  get busy() {
    return this.volt.live || this.charged > 0 || this.hum > 0 || this.greeting > 0
  }

  draw(shown: boolean) {
    const { volt, realm, body } = this
    const { strokes, eye } = volt
    const { camera } = realm.ctx
    eye.x = camera.position.x
    eye.y = camera.position.y
    eye.z = camera.position.z
    if (shown) {
      realm.stage.spot(TIP_R, this.right)
      realm.stage.spot(TIP_L, this.left)
      realm.stage.spot(NOSE, this.nose)
    } else {
      const { spot, yaw } = body.flyer
      const s = Math.sin(yaw)
      const c = Math.cos(yaw)
      for (const [out, side] of [[this.right, 0.9], [this.left, -0.9]] as const) {
        out[0] = spot[0] - s * 1.6 + c * side
        out[1] = spot[1] + 3
        out[2] = spot[2] - c * 1.6 - s * side
      }
      this.nose[0] = spot[0] - s * 5
      this.nose[1] = spot[1] + 1
      this.nose[2] = spot[2] - c * 5
    }
    if (!this.busy) {
      if (strokes.count) {
        strokes.begin()
        strokes.commit()
      }
      return
    }
    strokes.begin()
    volt.draw()
    if (this.hum > 0 && shown) this.#sparkle()
    else if (this.greeting > 0 && shown) this.#glint()
    if (this.charged > 0) this.#arcs()
    strokes.commit()
  }

  #sparkle() {
    const { volt, hum, right, left, realm } = this
    const { beat } = volt
    const wide = 0.05 + 0.1 * hum + volt.fat(right[0], right[1], right[2]) * 0.3
    volt.jag(right[0], right[1], right[2], left[0], left[1], left[2], beat * 3.31, wide, wide, 0.26, 6)
    if (hum > 0.6 && !volt.calm) volt.jag(left[0], left[1], left[2], right[0], right[1], right[2], beat * 5.17 + 9, wide * 0.6, wide * 0.6, 0.34, 6)
    const many = ARC.length - 1
    const reach = hum * many * 1.2
    for (let i = 0; i < many; i++) {
      if (i > reach || (beat * 7 + i * 5) % 3 === 0) continue
      realm.stage.spot(ARC[i], a)
      realm.stage.spot(ARC[i + 1], b)
      const lift = [0.3, 0.4, 0.5, 0.95, 1.15, 0.6, 0.7][i]
      const side = ((beat + i) % 2 ? 0.45 : -0.45) * (i > 2 ? 1 : 0.4)
      const { yaw } = this.body.flyer
      volt.jag(a[0] + Math.cos(yaw) * side, a[1] + lift, a[2] - Math.sin(yaw) * side, b[0] - Math.cos(yaw) * side, b[1] + lift, b[2] + Math.sin(yaw) * side, beat * 2.7 + i * 11, wide * 0.55, wide * 0.3, 0.17, 5)
    }
    if (beat !== this.#snap && hum > 0.4) {
      this.#snap = beat
      const from = beat % 2 ? right : left
      volt.spark(from[0], from[1], from[2], this.dice(-4, 4), this.dice(1, 5), this.dice(-4, 4), 0.09, 0.3)
    }
  }

  hail(seconds = 0.5) {
    if (this.greeting > 0) return
    this.greeting = seconds
    this.body.flicker(0.8)
    this.sound('spark', 0.55, this.dice(1.3, 1.7), 20)
  }

  #glint() {
    const { volt, right, left, greeting } = this
    const { beat, strokes } = volt
    const wide = 0.05 + volt.fat(right[0], right[1], right[2]) * 0.8
    volt.jag(right[0], right[1], right[2], left[0], left[1], left[2], beat * 3.31, wide, wide, 0.3, 6)
    const size = (0.34 + volt.fat(right[0], right[1], right[2]) * 5) * Math.min(1, greeting * 5)
    strokes.star((right[0] + left[0]) / 2, (right[1] + left[1]) / 2 + 0.12, (right[2] + left[2]) / 2, size, volt.time * 3, 1.2)
  }

  #arcs() {
    const { volt, car, charged } = this
    const beat = Math.floor(volt.time * (volt.calm ? 3 : 10))
    const { position, quaternion } = car
    const many = volt.calm ? 1 : charged > 1 ? 3 : 1
    const wide = 0.045 * Math.min(1, charged + 0.3)
    for (let i = 0; i < many; i++) {
      const p = CORNERS[(beat * 3 + i * 5) % CORNERS.length]
      const q = CORNERS[(beat * 5 + i * 3 + 1) % CORNERS.length]
      if (p === q) continue
      turned(quaternion, p, a)
      turned(quaternion, q, b)
      volt.jag(position.x + a[0], position.y + a[1], position.z + a[2], position.x + b[0], position.y + b[1], position.z + b[2], beat * 3.7 + i * 13, wide, wide, 0.2, 6)
    }
    if (beat !== this.#crackle && beat % 2 === 0) {
      this.#crackle = beat
      volt.spark(position.x + this.dice(-1, 1), position.y + 0.8, position.z + this.dice(-1.6, 1.6), car.velocity.x * 0.6 + this.dice(-2, 2), this.dice(1, 4), car.velocity.z * 0.6 + this.dice(-2, 2), 0.05, 0.35)
    }
  }

  dispose() {
    this.volt.strokes.mesh.removeFromParent()
    this.volt.strokes.dispose()
  }
}

const BLUE: [number, number, number] = [0.35, 0.62, 1]

function turned({ x, y, z, w }: { x: number; y: number; z: number; w: number }, v: readonly number[], out: number[]) {
  const [vx, vy, vz] = v
  const tx = 2 * (y * vz - z * vy)
  const ty = 2 * (z * vx - x * vz)
  const tz = 2 * (x * vy - y * vx)
  out[0] = vx + w * tx + y * tz - z * ty
  out[1] = vy + w * ty + z * tx - x * tz
  out[2] = vz + w * tz + x * ty - y * tx
}

export { LEDGES, LOW, TALL }
