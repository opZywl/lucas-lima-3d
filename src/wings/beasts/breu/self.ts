import PERCHES from '../../data/perches.json' with { type: 'json' }
import type { Ride } from '../../../physics/vehicle.ts'
import { closed } from '../../closed.ts'
import { TAU, clamp, damp, ease, lerp, seeded, wrapAngle } from '../../math.ts'
import { HEART } from '../crown.ts'
import { Foresight } from '../foresight.ts'
import type { Realm } from '../realm.ts'
import { Snare } from '../snare.ts'
import { BREU_BONES, BreuBody, LOW, SIZE, TALL } from './body.ts'
import { wreath } from './heft.ts'
import { FACE, PROUD, STOOP, veil } from './sight.ts'
import { LEAD, Volt, type Anchor } from './volt.ts'
import { Ward } from './ward.ts'

export const M = SIZE / 8.2
export const V = Math.sqrt(M)

export type Script = Generator<undefined, unknown, undefined>
export type Floor = (x: number, z: number) => number
export interface Place {
  x: number
  y: number
  z: number
  yaw: number
  proud?: boolean
}

export interface Roost extends Readonly<Place> {
  floor(x: number, z: number): number
  update?(): void
}

const GATHER = 0.2
const BURN = 0.1
const OMEN = 0.34
const SETTLE = 0.62
const ALOFT = 0.3
const SMOKE = 1.6
export const ARRIVE = OMEN + LEAD + SETTLE
export const COURT = 640
export const NEVER = -1e4
const HASTY = 17
const BEYOND = 120
const NARROW = 0.13
const COARSE = 6
const SOUND = 300
const GUST = 3.2
const DIM = 1.5
const FRIGHT = [10, 8, 6.5, 5, 4, 2.5]
const BACK = 7.7
const SKYLINE = 560
const CLOSE = 45 * M + BACK
const EYE = 2.75
const TALLEST = 90
const LOFTY = 0.43
const FRONT = 0.3
const RAISE = PROUD.high - STOOP.high
const LINKS = ([
  ['tipR', 0.1, 'tipL', 0.1], ['tipR', 0.1, 'neck2', 1], ['tipL', 0.1, 'neck2', 1], ['neck3', 0.8, 'chest', 1.3],
  ['chest', 1.3, 'wing2R', 0.5], ['chest', 1.3, 'wing2L', 0.5], ['wing2R', 0.5, 'wing3R', 0.5], ['wing2L', 0.5, 'wing3L', 0.5],
  ['wing3R', 0.5, 'wing4R', 0.4], ['wing3L', 0.5, 'wing4L', 0.4], ['wing4R', 0.4, 'ray3R', 0.2], ['wing4L', 0.4, 'ray3L', 0.2],
  ['chest', 1.3, 'hips', 1.3], ['hips', 1.3, 'tail2', 0.6], ['tail2', 0.6, 'blade', 0.3]
] as const).map(([from, up, to, over]) => [BREU_BONES.indexOf(from), up * M, BREU_BONES.indexOf(to), over * M] as const)
const TIP_R = BREU_BONES.indexOf('tipR')
const TIP_L = BREU_BONES.indexOf('tipL')
const NOSE = BREU_BONES.indexOf('nose')
const HEAD = BREU_BONES.indexOf('head')
const ASIDE = 0.21
const ROOF = -0.085
const FAN = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.7, -1.7, 2.3, -2.3, 3]
const CORNERS = [[1.02, 0.45, -1.9], [-1.02, 0.45, -1.9], [0.86, 1.2, -0.2], [-0.86, 1.2, -0.2], [1.02, 0.5, 1.9], [-1.02, 0.5, 1.9], [0, -0.1, -2.2], [0, -0.1, 2.2]]
const BLUE: [number, number, number] = [0.35, 0.62, 1]
export const CLOAK = { stand: 1, crouch: 0.85, spread: 0.72, cloak: 1, glow: 1.5, slant: 1, squint: 0.4, snarl: 0.55, jaw: 0.08, pupil: 0, perk: -0.2, hunt: 0.7 }
export const RISEN = { stand: 1, crouch: -0.2, spread: 1, cloak: 0, glow: 2, slant: 1, squint: 0.3, snarl: 1, pupil: 0, perk: -0.6, hunt: 1 }
const CROUCHED = { stand: 1, crouch: 1.3, spread: 0.8, cloak: 1, power: 0, glow: 1.6, slant: 1, squint: 0.4, snarl: 0.45, pupil: 0, perk: -0.2, tuck: 0 }
const DARTED = { stand: 0, spread: 0, cloak: 0, power: 0.7, flare: 0.5, glow: 1.6, slant: 1, squint: 0.4, snarl: 0.35, pupil: 0, perk: -0.4 }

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
  readonly scatter = seeded(5227)
  readonly place: Place = { x: 0, y: 0, z: 0, yaw: 0, proud: false }
  readonly right = [0, 0, 0]
  readonly left = [0, 0, 0]
  readonly nose = [0, 0, 0]
  readonly skull = [0, 0, 0]
  act = 'away'
  clock = 0
  dt = 1 / 60
  age = 0
  gap = 1e9
  seen = 0
  blind = 0
  met = false
  bolting = false
  smoke = 0
  guarded = false
  grand = false
  sunk = false
  parting = false
  flinched = false
  inside = false
  flight: (Ride & { readonly far: boolean }) | null = null
  lens = 1
  horn = 0
  hum = 0
  blow = 0
  charged = 0
  tall = 0
  ux = 0
  uz = -1
  pace = 0
  steady = 0
  side = 1
  out = 0
  roost: Roost | null = null
  bed: Roost | null = null
  wanted = ''
  #seat = [0, 0, 0]
  #brink = { x: 0, y: 0, z: 0, s: 0, c: 1, edge: 0 }
  #spin = 0
  #spun = 0
  #crackle = 0
  #glow = 0
  #lit = false
  #thunder: { at: number; x: number; y: number; z: number; volume: number; rate: number }[] = []
  #looked = 0
  #open = true
  #puffed = 0
  #brushed = 0
  #way = 0
  #goal = [0, 0, 0]
  #poured = 0
  #loud = 0
  #burnt = [0, 0, 0]
  #cheers: { at: number; x: number; z: number } | null = null
  #dimmed = DIM
  #drawn = -1
  readonly #snaps = Array.from({ length: 4 }, (_, i) => ({ link: i * 3, seed: i, age: 0, life: 0, rest: i * 0.07, wide: 0 }))
  readonly #gloom = { mood: { lamp: 0.04 }, weight: 0 }

  constructor(realm: Realm) {
    this.realm = realm
    this.field = new Ward(realm)
    this.soon = new Foresight(realm)
    this.body = new BreuBody(this.field as unknown as ConstructorParameters<typeof BreuBody>[0], realm.stage.bones('breu', BREU_BONES), realm.field)
    this.body.flyer.rovers = realm.rovers
    this.body.fade = 1
    this.random = this.body.random
    this.snare = new Snare(realm, 1.7 * SIZE)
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

  readonly bough: Floor = (x, z) => this.bed?.floor(x, z) ?? this.realm.field.floor(x, z)

  readonly sill: Floor = (x, z) => {
    const { x: ox, y, z: oz, s, c, edge } = this.#brink
    const along = (x - ox) * s + (z - oz) * c
    return along < edge ? y : Math.max(this.earth(x, z), y - Math.min(3.4 * M, (along - edge) * 0.8))
  }

  readonly cap: Floor = (x, z) => {
    const { x: ox, y, z: oz } = this.#brink
    const high = Math.hypot(x - ox, z - oz) < 7 * M ? this.height(x, z) : y
    return high === high ? clamp(high, y - 2.4 * M, y + 0.7 * M) : y
  }

  brink(x: number, y: number, z: number, yaw: number, edge = 1.4 * M) {
    Object.assign(this.#brink, { x, y, z, s: Math.sin(yaw), c: Math.cos(yaw), edge })
  }

  floor: Floor = this.earth

  readonly fork: Anchor = (out) => {
    for (let i = 0; i < 3; i++) out[i] = (this.right[i] + this.left[i]) / 2
  }

  readonly lips: Anchor = (out) => {
    for (let i = 0; i < 3; i++) out[i] = this.nose[i]
    out[1] -= 0.5 * M
  }

  readonly #aimed: Anchor = (out) => {
    for (let i = 0; i < 3; i++) out[i] = this.#goal[i]
  }

  enter(act: string) {
    this.act = act
    this.clock = 0
    this.blind = 0
    this.body.flyer.haste = 1
  }

  drop() {
    const { body } = this
    this.guarded = this.bolting = this.flinched = this.grand = this.sunk = this.parting = this.inside = false
    this.hum = this.#spin = this.blind = this.tall = 0
    this.flight = null
    body.extra.force = false
    body.holds.fill(null)
    body.face.wink.fill(0)
    body.charge = body.spin = body.bank = body.twirl = 0
    body.flyer.trusted = false
    body.flyer.haste = 1
  }

  dice(from: number, to: number) {
    return from + (to - from) * this.random()
  }

  stray(from: number, to: number) {
    return from + (to - from) * this.scatter()
  }

  tell(act: string, x = this.spot[0], y = this.spot[1], z = this.spot[2]) {
    this.realm.tell('breu', act, x, y, z)
  }

  sound(name: string, volume: number, rate = 1, near = 24, x = this.spot[0], y = this.spot[1], z = this.spot[2]) {
    this.realm.sound(name, x, y, z, volume, rate, near)
  }

  growl(volume = 1, rate = this.stray(0.94, 1.04), near = 70) {
    this.sound('purr', volume, rate * 0.62, near)
  }

  roar(volume = 1, rate = this.stray(0.95, 1.03)) {
    const { calm, joined } = this.realm
    this.sound('roar', volume, rate, 150)
    const shake = 0.5 * (1 - this.gap / (30 + 80 * M))
    if (shake > 0 && !calm) joined?.rig.kick(shake)
    this.tell('roar')
  }

  flap(volume = 1, rate = 1) {
    this.sound('soft', volume, (0.4 - 0.12 * M) * rate, 40 + 50 * M)
  }

  gust(power = 1) {
    if (!this.realm.calm) this.blow = Math.max(this.blow, power)
  }

  dim() {
    if (!this.realm.calm && this.#dimmed >= DIM) this.#dimmed = 0
  }

  quake(power: number) {
    if (!this.realm.calm && power > 0.01) this.realm.joined?.rig.kick(power * Math.sqrt(14 * this.dt))
  }

  tremble(seconds: number) {
    const letters = (this.realm.joined as any)?.blast?.letters
    if (!this.realm.calm) letters?.tremble?.(seconds)
  }

  heading() {
    const { velocity, forward } = this.car
    const way = Math.atan2(-forward.x, -forward.z)
    this.steady = Math.abs(wrapAngle(way - this.#way)) < 0.3 * this.dt ? this.steady + this.dt : 0
    this.#way = way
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

  glare(quick = 6, strong = 1) {
    const { position: eye } = this.realm.ctx.camera
    const { position } = this.car
    this.body.look(lerp(position.x, eye.x, 0.7), lerp(position.y + 1, eye.y, 0.7), lerp(position.z, eye.z, 0.7), this.dt, quick, strong)
  }

  backlight(power: number) {
    const { spot } = this
    const { position: eye } = this.realm.ctx.camera
    const dx = spot[0] - eye.x
    const dz = spot[2] - eye.z
    const far = Math.hypot(dx, dz) || 1
    this.flash(spot[0] + (dx / far) * 7 * M, spot[1] + 8 * M, spot[2] + (dz / far) * 7 * M, power)
  }

  hush(seconds: number) {
    this.realm.ctx.events.emit('hush', { seconds })
  }

  cheer(x: number, z: number, wait = 0) {
    this.#cheers = { at: this.age + wait, x, z }
  }

  crowded(x: number, z: number, room: number) {
    const people = (this.realm.joined as any)?.people
    const bodies = people?.bodies?.() as readonly { x: number; y: number; z: number }[] | undefined
    if (!bodies) return false
    for (const one of bodies) if (Math.abs(one.x - x) < room && Math.abs(one.z - z) < room && Math.hypot(one.x - x, one.z - z) < room) return true
    return false
  }

  railed(x: number, z: number, seconds = 18) {
    const { train, time } = this.realm
    return !!train?.count && !train.clear(x, z, 3 + 10 * M, time - 1, seconds)
  }

  alert(x: number, z: number, high: number, seconds = 2) {
    ;(this.realm.joined as any)?.people?.mind?.news?.hail(x, z, high, seconds)
  }

  panic(x: number, z: number) {
    for (const radius of FRIGHT) if (!this.crowded(x, z, 1.15 * radius + 0.6)) return this.scare(x, z, radius)
  }

  scare(x: number, z: number, radius: number) {
    ;(this.realm.joined as any)?.people?.mind?.news?.boom({ x, z }, radius)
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

  aloft(x: number, y: number, z: number, vx: number, vz: number) {
    const { field } = this
    for (let up = 0; up < 44; up += 2) if (!field.hits(x, y + up, z, 9 * M, 4 * M) && !field.hits(x + vx * 0.7, y + up, z + vz * 0.7, 9 * M, 4 * M)) return y + up
    return y
  }

  *arrive(x: number, y: number, z: number, yaw: number, { standing = 1 as 0 | 1, speed = 0, climb = 0, floor = this.earth as Floor, quiet = false, pose = CROUCHED as object, ride = null as (() => void) | null } = {}): Script {
    const { body, volt } = this
    const { flyer, wish } = body
    const { spot, velocity } = flyer
    if (!standing && floor === this.earth) y = this.aloft(x, y, z, -Math.sin(yaw) * speed, -Math.cos(yaw) * speed)
    if (body.fade < 1 && spot[1] > NEVER + 1) yield* this.#go()
    this.bolting = true
    body.fade = 1
    this.floor = floor
    this.begin(x, y, z, yaw, standing, speed, climb)
    this.tall = standing && this.place.proud ? 1 : 0
    const foot = () => (standing ? floor(spot[0], spot[2]) : spot[1])
    if (!quiet) {
      this.sound('spark', 0.55, 0.62, 40)
      for (let t = 0; t < OMEN; t += this.dt) {
        ride?.()
        volt.brew(spot[0], foot(), spot[2], (standing ? 7 : 5) * M + 1, t / OMEN)
        yield
      }
      volt.strike(spot[0], foot(), spot[2], { wide: 0.6 + 0.8 * M, forks: 6 })
      this.crack(1, spot[0], foot() + 2, spot[2])
      for (let t = 0; t < LEAD; t += this.dt) {
        ride?.()
        yield
      }
    }
    body.fade = 0
    this.#strikePose(standing ? pose : DARTED, standing)
    if (!quiet) this.#land(spot[0], foot(), spot[2], standing, floor === this.earth)
    for (let t = 0; t < (standing ? SETTLE : ALOFT); t += this.dt) {
      Object.assign(wish, standing ? pose : DARTED, { night: t < BURN && !quiet ? 1 : 0 })
      if (standing) this.stand()
      else for (let i = 0; i < 3; i++) spot[i] += velocity[i] * this.dt
      ride?.()
      this.watch(8)
      yield
    }
    this.bolting = false
    if (!standing) flyer.release()
    return true
  }

  #strikePose(pose: object, standing: 0 | 1) {
    const { body } = this
    for (const [name, value] of Object.entries(pose)) if (name in body.wish && name !== 'stand') body.set(name as never, value)
    body.set('night', 1)
    if (standing) body.plant(this.floor)
  }

  #land(x: number, y: number, z: number, standing: 0 | 1, earthly: boolean) {
    const { volt } = this
    this.smoke = SMOKE
    this.sound('unfold', 1, this.stray(0.95, 1.04), 110, x, y + 2, z)
    this.flash(x, y + 5 * M, z, 1)
    volt.shower(x, y + 0.4, z, standing ? 26 : 16, (standing ? 18 : 12) * V, 0.08 + 0.12 * M, standing ? 0.95 : 0.4)
    this.soot(x, y + (standing ? M : 0), z, standing ? 14 : 8, (standing ? 12 : 7) * V)
    if (!standing) return
    volt.ring(x, y + 0.15, z, 3 + 13 * M, 0.5, 14)
    this.stamp(x, y, z, 1, earthly)
    if (earthly && y > 0.05) (this.realm.joined as any)?.blast?.show?.scorch(x, y, z, 1.6 + 4 * M, 16)
  }

  stamp(x: number, y: number, z: number, power = 1, earthly = true) {
    const { realm } = this
    const { mist, calm, joined } = realm
    const { position } = this.car
    const near = Math.hypot(position.x - x, position.y - y, position.z - z)
    const reach = 18 + 44 * M
    if (y < 0.05) {
      mist.crown(x, 0, z, 1.2 + 2.6 * M, 3 + 5 * M, 1.1)
      for (let i = 0; i < 3; i++) mist.ring(x, 0, z, 1.4 * M, (6 + i * 6) * M + 3, 1.5 + i * 0.2, i * 0.14)
      this.sound('splash', 0.9, 0.62, 60, x, y, z)
      if (near < reach && !calm) joined?.rig.kick(0.3 * power * (1 - near / reach))
      return
    }
    wreath(realm, x, y, z, power)
    this.sound('thump', 1, 0.52 - 0.14 * M, 80, x, y, z)
    if (earthly) {
      joined?.physics?.dynamics?.blast({ x, y: y + 0.2, z }, 2.4 + 6 * M, 3.4 * power)
      this.scare(x, z, 1 + 2.4 * M)
    }
    if (near > reach) return
    const force = power * (1 - near / reach)
    if (!calm) joined?.rig.kick(0.5 * force)
    const vehicle = (joined as any)?.vehicle
    const hull = vehicle?.body
    if (!hull || (joined as any).paused || vehicle.ride || this.car.airborne || this.car.afloat || calm) return
    const v = hull.linvel()
    hull.setLinvel({ x: v.x, y: v.y + 3.2 * force, z: v.z }, true)
  }

  tread() {
    const { body, realm } = this
    const step = body.landed >= 0
    const { x, y, z } = step ? body.feet[body.landed] : body.blow
    const weight = step ? body.weight : body.blow.force
    if (!weight) return
    if (!step) wreath(realm, x, y, z, 0.6 * weight)
    this.sound('thump', 0.4 + 0.4 * weight, this.stray(0.44, 0.52), 50, x, y, z)
    for (let i = 0; i < (realm.calm ? 1 : 3); i++) realm.mist.puff(x + this.stray(-1, 1) * M, y + 0.2, z + this.stray(-1, 1) * M, this.stray(-3, 3), this.stray(0.4, 1.2), this.stray(-3, 3), this.stray(0.5, 1.1) * M + 0.2, 0.8)
    const near = 1 - this.gap / (50 * M)
    if (near > 0 && !realm.calm) realm.joined?.rig.kick((step ? 0.24 : 0.5) * weight * near)
  }

  soot(x: number, y: number, z: number, count: number, pace: number) {
    const { mist, calm } = this.realm
    const many = calm ? Math.ceil(count / 2) : count
    for (let i = 0; i < many; i++) {
      const turn = ((i + this.scatter() * 0.7) / many) * TAU
      const out = pace * this.stray(0.55, 1)
      mist.soot(x + Math.cos(turn) * 2 * M, y + this.stray(0, 4) * M, z + Math.sin(turn) * 2 * M, Math.cos(turn) * out, this.stray(0.8, 3.6), Math.sin(turn) * out, this.stray(1.6, 3) * M + 0.5, this.stray(0.8, 1.6), i % 3 ? 0 : 0.05)
    }
  }

  *#go(): Script {
    const { body, volt } = this
    const { flyer, wish } = body
    const { spot } = flyer
    const still = body.standing > 0.5
    const [vx, vy, vz] = flyer.velocity
    this.bolting = true
    this.sound('spark', 0.6, 0.8, 34)
    const drift = (slow: number) => {
      if (still) return this.stand()
      spot[0] += vx * slow * this.dt
      spot[1] += (vy * slow + 1.5) * this.dt
      spot[2] += vz * slow * this.dt
    }
    const x = () => spot[0]
    for (let t = 0; t < GATHER; t += this.dt) {
      const k = t / GATHER
      this.hum = 0.5 + 0.5 * k
      body.charge = k
      Object.assign(wish, still ? CROUCHED : DARTED, { crouch: still ? 1.3 * k : 0, glow: 1 + k, slant: 1, snarl: 1, jaw: 0.3 * k })
      this.watch(6, 0.8)
      drift(1 - 0.7 * k)
      yield
    }
    this.hum = body.charge = 0
    const y = still ? this.floor(x(), spot[2]) : spot[1]
    volt.strike(x(), y, spot[2], { wide: 0.5 + 0.8 * M, forks: 6 })
    this.sound('fold', 0.8, this.stray(0.95, 1.05), 110)
    this.crack(0.85, x(), y + 2, spot[2])
    for (let t = 0; t < LEAD + BURN; t += this.dt) {
      Object.assign(wish, still ? CROUCHED : DARTED, { night: t >= LEAD ? 1 : 0, glow: 2, snarl: 1 })
      if (t >= LEAD) body.set('night', 1)
      drift(0.3)
      yield
    }
    body.fade = 1
    volt.shower(x(), y + 1, spot[2], still ? 20 : 14, 13 * V, 0.08 + 0.1 * M, 0.9)
    this.flash(x(), y + 4 * M, spot[2], 0.9)
    this.soot(x(), y + (still ? M : 0), spot[2], still ? 14 : 10, 8 * V)
    if (still && this.floor === this.earth && y > 0.05) (this.realm.joined as any)?.blast?.show?.scorch(x(), y, spot[2], 1.4 + 3 * M, 12)
    this.smoke = 0
    this.tell('gone')
    return true
  }

  *vanish(): Script {
    yield* this.#go()
    this.bolting = false
    return true
  }

  *zap(goal: Anchor, move: () => unknown, { time = 0.7, wide = 0.42, forks = 4, land = null as (() => void) | null } = {}): Script {
    const { body, volt } = this
    const { wish } = body
    this.sound('charge', 1, 0.62 / time, 80)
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
    if (Math.hypot(x - position.x, y - position.y, z - position.z) < 320) this.sound('bolt', power, this.stray(0.88, 1.02), 90, x, y, z)
    this.#rumble(power, x, y, z)
  }

  #rumble(power: number, x: number, y: number, z: number) {
    const { position } = this.realm.ctx.camera
    const away = Math.hypot(x - position.x, y - position.y, z - position.z)
    this.#thunder.push({ at: this.age + 0.1 + away / SOUND, x, y, z, volume: power * clamp(1.15 - away / 900, 0.3, 1), rate: lerp(1.05, 0.74, clamp(away / 420, 0, 1)) })
  }

  impact(x: number, y: number, z: number, { power = 5, reach = 5.5, wet = false, mark = true } = {}) {
    const { realm, volt } = this
    const { mist, calm, joined } = realm
    const floor = this.field.floor(x, z)
    const sea = wet || (floor < 0.05 && y < 1.6)
    volt.shower(x, y + 0.3, z, sea ? 16 : 24, sea ? 13 : 15, 0.1 + 0.1 * M, sea ? 1.5 : 1)
    this.flash(x, y + 2, z, 1)
    if (sea) {
      volt.ring(x, 0.1, z, 13, 0.8, 14)
      volt.ring(x, 0.1, z, 7.5, 0.55, 9)
      mist.crown(x, 0, z, 1.6, 4.4, 0.95)
      for (let i = 0; i < 2; i++) mist.ring(x, 0, z, 0.8, 7 + i * 4, 1.5 + i * 0.4, i * 0.16)
      for (let i = 0; i < (calm ? 4 : 10); i++) {
        const turn = (i / (calm ? 4 : 10)) * TAU + this.scatter()
        mist.drop(x, 0.3, z, Math.cos(turn) * 3.6, 6 + this.scatter() * 4, Math.sin(turn) * 3.6, 0.3 + this.scatter() * 0.2, 1.1)
      }
      this.sound('splash', 0.7, 0.9, 34, x, y, z)
    } else {
      const show = (joined as any)?.blast?.show
      if (mark && Math.abs(y - floor) < 2.5) {
        show?.scorch(x, floor, z, 2.6, 14)
        show?.ring(x, floor, z, 7.5, 0.5, BLUE)
      }
      for (let i = 0; i < (calm ? 2 : 4); i++) mist.ash(x, y + 0.5, z, (this.scatter() - 0.5) * 2.4, 2.4 + i * 0.5, (this.scatter() - 0.5) * 2.4, 1.2 + this.scatter(), 1.1 + i * 0.3, i * 0.06)
      this.sound('thump', 0.75, 0.9, 40, x, y, z)
    }
    if (power > 0) joined?.physics?.dynamics?.blast({ x, y: y + 0.2, z }, reach, power)
    const { position } = this.car
    const near = Math.hypot(position.x - x, position.y - y, position.z - z)
    if (near < 11) this.thrill(4)
    if (near < 17 && !calm) joined?.rig.kick(0.35 * (1 - near / 17))
  }

  pour(goal: readonly number[], power: number, push = true, wide = 1.5 * M + 0.1) {
    const { volt, realm, nose } = this
    const { mist, calm, joined } = realm
    for (let i = 0; i < 3; i++) this.#goal[i] = goal[i]
    volt.pour(this.lips, this.#aimed, power, wide)
    this.hum = Math.max(this.hum, 0.8 * power)
    this.#poured -= this.dt
    this.#loud -= this.dt
    if (power < 0.35) return
    const [x, y, z] = goal
    this.flash(x, y + 2 + 2 * M, z, 0.7 + 0.3 * this.scatter())
    if (this.#loud < 0) {
      this.#loud = this.stray(0.16, 0.24)
      this.sound('bolt', 0.7, this.stray(0.62, 0.86), 80, (nose[0] + x) / 2, (nose[1] + y) / 2, (nose[2] + z) / 2)
      if (push) joined?.physics?.dynamics?.blast({ x, y: y + 0.2, z }, 3 + 4 * M, 2.4)
    }
    if (this.#poured > 0) return
    this.#poured = calm ? 0.12 : 0.055
    const dx = x - nose[0]
    const dy = y - nose[1]
    const dz = z - nose[2]
    const long = Math.hypot(dx, dy, dz) || 1
    const k = this.scatter()
    const drift = 16 * V
    if (this.scatter() < 0.5) mist.soot(nose[0] + dx * k, nose[1] + dy * k - 0.6 * M, nose[2] + dz * k, (dx / long) * drift, (dy / long) * drift + 3, (dz / long) * drift, this.stray(0.7, 1.5) * M + 0.3, this.stray(0.5, 0.9))
    volt.shower(x, y + 0.3, z, 4, 15 * V, 0.08 + 0.1 * M, 1.1)
    if (y < 0.06) {
      mist.puff(x, 0.3, z, this.stray(-3, 3), this.stray(3, 6), this.stray(-3, 3), this.stray(1.2, 2.2) * M + 0.4, 1.1)
      mist.ring(x, 0, z, M, 7 * M + 2, 1.1)
      if (k < 0.3) mist.crown(x, 0, z, 1.5 * M + 0.4, 4 * M + 1, 0.8)
      return
    }
    if (this.scatter() < 0.6) mist.soot(x, y + 0.5, z, this.stray(-2, 2), this.stray(3, 6), this.stray(-2, 2), this.stray(0.9, 1.9) * M + 0.4, this.stray(0.8, 1.4))
    if (Math.hypot(x - this.#burnt[0], z - this.#burnt[2]) < 2.6 * M + 0.6) return
    for (let i = 0; i < 3; i++) this.#burnt[i] = goal[i]
    const show = (joined as any)?.blast?.show
    if (Math.abs(y - this.field.floor(x, z)) < 1.6) show?.scorch(x, this.field.floor(x, z), z, 1.2 + 2.2 * M, 9)
  }

  flash(x: number, y: number, z: number, power: number) {
    const light = (this.realm.joined as any)?.engine?.maps?.flash
    if (!light || this.realm.calm) return
    light.place.value.set(x, y, z, 26)
    this.#glow = power
  }

  distant(x: number, y: number, z: number) {
    const { realm, volt } = this
    if (realm.calm) return false
    const { x: ex, y: ey, z: ez } = realm.ctx.camera.position
    const flat = Math.hypot(x - ex, z - ez) || 1
    const far = flat + BEYOND
    const own = Math.atan2(x - ex, z - ez)
    for (const aside of FAN) {
      const turn = own + aside * NARROW
      const px = ex + Math.sin(turn) * far
      const pz = ez + Math.cos(turn) * far
      const mid = ey + ((y - ey) / flat) * far
      if (closed(px, pz) || !realm.field.open(ex, ey, ez, px, mid, pz, COARSE)) continue
      const lean = this.stray(-0.05, 0.05) * far
      const top = [px + Math.cos(turn) * lean, mid + far * 0.3, pz - Math.sin(turn) * lean]
      const foot = [px - Math.cos(turn) * lean, mid - far * 0.12, pz + Math.sin(turn) * lean]
      const at = (from: number[]): Anchor => (out) => {
        for (let i = 0; i < 3; i++) out[i] = from[i]
      }
      volt.bolt(at(top), at(foot), { wide: 0.14, life: 0.46, forks: 5, taper: 0.8 })
      this.#rumble(0.8, px, mid, pz)
      return true
    }
    return false
  }

  thrill(seconds: number) {
    if (this.charged < 0.5) {
      this.tell('spark', this.car.position.x, this.car.position.y, this.car.position.z)
      this.realm.sound('spark', this.car.position.x, this.car.position.y + 0.6, this.car.position.z, 0.8, 1, 14)
    }
    this.charged = Math.max(this.charged, seconds)
    ;(this.realm.joined as any)?.vehicle?.charge?.(seconds)
  }

  clear(x: number, y: number, z: number, vx: number, vy: number, vz: number, time: number, wide = 14 * M, until = 1, room = 5 * M) {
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

  free(x: number, y: number, z: number) {
    const { spot } = this
    const n = Math.ceil(Math.hypot(x - spot[0], z - spot[2]) / 5)
    for (let i = 1; i <= n; i++) {
      const k = i / n
      const rise = 1 - (1 - k) ** 2
      if (this.realm.field.hits(spot[0] + (x - spot[0]) * k, lerp(spot[1] + 2 * M, y, rise), spot[2] + (z - spot[2]) * k, 2.6 * M, 1.6 * M)) return false
    }
    return true
  }

  plain(reach = 150 * M + 16) {
    const { realm, body } = this
    const [x, y, z] = body.flyer.spot
    const { position: eye } = realm.ctx.camera
    const { position } = this.car
    const dx = x - eye.x
    const dz = z - eye.z
    const far = Math.hypot(dx, dz)
    if (body.fade > 0.5 || far > reach + (1 - body.standing) * 130 * M || realm.hidden(x, y + 1.6 * M, z, 4 * M)) return false
    if (this.hidden(0.4 * FACE) > 0) return false
    const near = Math.hypot(position.x - eye.x, position.z - eye.z)
    if (this.#looked++ % 6) return this.#open
    const long = Math.hypot(dx, y + 5 * M - eye.y, dz)
    this.#open = true
    for (let d = Math.max(3, near + 2); d < long - 2.4 && this.#open; d += 2.2) this.#open = !realm.field.shuts(eye.x + (dx / long) * d, eye.y + ((y + 5 * M - eye.y) / long) * d, eye.z + (dz / long) * d)
    return this.#open
  }

  sightly(x: number, y: number, z: number) {
    const { position } = this.car
    return this.realm.field.open(position.x, position.y + 1.6, position.z, x, y, z)
  }

  hidden(round = FACE) {
    if (this.age > this.#drawn + 0.15) this.#guess()
    const { skull, nose, car, realm } = this
    const { position, forward } = car
    return veil(realm.ctx.camera.position, position, Math.atan2(-forward.x, -forward.z), (skull[0] + nose[0]) / 2, (skull[1] + nose[1]) / 2, (skull[2] + nose[2]) / 2, round, realm.ctx.climate.biome)
  }

  get slope() {
    const { skull } = this
    const { position: eye } = this.realm.ctx.camera
    return (skull[1] - eye.y) / Math.max(1, Math.hypot(skull[0] - eye.x, skull[2] - eye.z))
  }

  get lofty() {
    return this.slope > LOFTY
  }

  tower() {
    const { body, dt } = this
    const { wish } = body
    const able = !this.sunk && body.standing > 0.5 && wish.lie < 0.3 && wish.sit < 0.3 && wish.over < 0.3
    const arms = Math.min(1, wish.cloak)
    const need = able ? this.hidden() + RAISE * ease(0, 1, this.tall) * arms : -9
    const up = need > 0 || (able && arms > 0.5 && !this.bolting && this.faced)
    this.tall = clamp(this.tall + (up ? 2.6 : need > -M ? 0 : -0.8) * dt, 0, 1)
    if (!able || this.tall <= 0) return
    const k = ease(0, 1, this.tall)
    wish.spread = lerp(wish.spread, 0.04 * Math.sin(this.clock * 1.3) ** 2, arms * k)
    wish.bow *= 1 - k
    wish.rear = lerp(wish.rear, 0.3 * arms, k)
    wish.crouch = lerp(wish.crouch, -0.12 * (1 - arms), k)
    wish.arch = Math.max(wish.arch, (1 - 0.5 * arms) * k)
    wish.lean = Math.max(wish.lean, 0.3 * (1 - arms) * k)
    wish.droop = Math.min(wish.droop, -0.3 * k)
  }

  get faced() {
    const { spot, yaw } = this.body.flyer
    const { position } = this.car
    const dx = position.x - spot[0]
    const dz = position.z - spot[2]
    return -(Math.sin(yaw) * dx + Math.cos(yaw) * dz) > FRONT * Math.hypot(dx, dz)
  }

  height(x: number, z: number) {
    const { field } = this
    const over = field.cover(x, z, 0.1)
    return over > TALLEST ? NaN : field.floor(x, z) + over
  }

  yard(x: number, z: number, yaw: number, slope = 0.6 + 3.2 * M) {
    const { field } = this
    const y = field.floor(x, z)
    if (y < 0.3) return false
    const s = Math.sin(yaw)
    const c = Math.cos(yaw)
    const half = 2.7 * M + 0.1
    let least = y
    let most = y
    for (let back = -5; back < 6.2; back += 2.2) {
      for (let own = -1; own < 2; own++) {
        const px = x + s * back * M + c * own * half
        const pz = z + c * back * M - s * own * half
        if (field.cover(px, pz, 0.5) > 0.7) return false
        const here = field.floor(px, pz)
        least = Math.min(least, here)
        most = Math.max(most, here)
      }
    }
    if (most - least > slope) return false
    for (let back = 8; back < 14; back += 2.4) if (field.cover(x + s * back * M, z + c * back * M, 0.9) > 2.6 * M) return false
    for (let k = 0.14; k <= 1; k += 0.1) if (field.hits(x + s * 9 * M * k, y + LOW + 44 * M * k, z + c * 9 * M * k, 3 * M, 2.6 * M)) return false
    return true
  }

  stage(near: number, far: number, { time = 0.5, hold = 0, wide = 0.42, tries = 60 } = {}) {
    const { soon, field } = this
    const pace = soon.look()
    soon.at(time)
    const { x: cx, y: level, z: cz, yaw } = soon
    const ex = cx + Math.sin(yaw) * BACK
    const ey = level + EYE
    const ez = cz + Math.cos(yaw) * BACK
    const room = 1 + 4 * M
    let best = -1e9
    for (let i = 0; i < tries; i++) {
      const long = this.dice(near, far)
      let px = 0
      let pz = 0
      if (pace > 3 && i % 3 === 0) {
        soon.at(time + long / pace)
        px = soon.x
        pz = soon.z
      } else {
        const own = yaw + (i % 2 ? 1 : -1) * this.dice(0, wide)
        px = ex - Math.sin(own) * (long + BACK)
        pz = ez - Math.cos(own) * (long + BACK)
      }
      const away = Math.hypot(px - ex, pz - ez)
      const lean = Math.abs(wrapAngle(Math.atan2(ex - px, ez - pz) - yaw))
      const y = field.floor(px, pz)
      const rise = (y - ey) / away
      if (lean > wide || away < near + BACK - 4 || rise < (lean < ASIDE ? ROOF : -0.3) || rise + (4 * M) / away > 0.19) continue
      const face = Math.atan2(px - cx, pz - cz)
      if (!this.yard(px, pz, face) || this.crowded(px, pz, 1 + 5 * M) || this.railed(px, pz)) continue
      soon.at(time)
      if (!soon.open(px, y + 5 * M, pz, room)) continue
      if (hold > 0 && (soon.nearest(px, pz, time + hold) < 3 + 8 * M || !soon.at(time + hold * 0.6).open(px, y + 5 * M, pz, room))) continue
      const low = this.#shows(px, y, pz, face, time + (pace > 3 ? 1.1 : 0))
      if (low === null) continue
      const value = -0.7 * ((long - near) / (far - near)) - Math.abs(lean - 0.25) * 1.6 + (low ? 0.4 : 0) + this.random() * 0.3
      if (value <= best) continue
      best = value
      this.#stand(px, y, pz, face, !low)
    }
    return best > -1e9
  }

  crest(near: number, far: number, { time = 0.5, hold = 1.6, behind = 0, tries = 24, least = 0, most = 0.27, broad = 1.5, sky = false } = {}) {
    const { soon, field } = this
    soon.look()
    let best = -1e9
    for (let i = 0; i < tries; i++) {
      soon.at(time)
      const { x: cx, z: cz, y: level, yaw } = soon
      const ex = cx + Math.sin(yaw) * BACK
      const ey = level + EYE
      const ez = cz + Math.cos(yaw) * BACK
      const own = (i % 2 ? 1 : -1) * this.dice(0, 0.42)
      const s = Math.sin(yaw + own)
      const c = Math.cos(yaw + own)
      let peak = -1
      let at = 0
      let top = 0
      for (let d = BACK + 5; d <= far; d += 2) {
        const high = this.height(ex - s * d, ez - c * d)
        const rise = (high - ey) / d
        if (!(rise > peak)) continue
        peak = rise
        at = d
        top = high
      }
      if (at < near || at > far - 2 || peak < least || peak > most) continue
      const px = ex - s * (at + behind)
      const pz = ez - c * (at + behind)
      let solid = true
      for (const out of [-1, -0.5, 0.5, 1]) solid &&= this.height(ex - s * at + c * broad * M * out, ez - c * at - s * broad * M * out) > top - 3 * M
      if (sky && solid && at > CLOSE) solid = this.#bare(ex, ey, ez, -s, -c, far, peak + (2 * M) / at)
      if (!solid || field.hits(px, top + 4.6 * M, pz, 3.2 * M, 2 * M) || field.hits(px + c * 9 * M, top + 9 * M, pz - s * 9 * M, 3 * M) || field.hits(px - c * 9 * M, top + 9 * M, pz + s * 9 * M, 3 * M)) continue
      if (this.crowded(px, pz, 5 * M) || this.railed(px, pz)) continue
      let shown = true
      for (const k of [1, 0.5, 1.6]) shown &&= soon.at(time + hold * k).open(ex - s * at, top + 5 * M, ez - c * at, 1 + 3 * M)
      soon.at(time + hold)
      if (!shown || Math.abs(wrapAngle(Math.atan2(soon.x - px, soon.z - pz) - soon.yaw)) > 0.55) continue
      const face = Math.atan2(px - cx, pz - cz)
      const low = this.#shows(px, top, pz, face, time + 0.5)
      if (low === null) continue
      const value = Math.min(1, 40 * M / at) + peak * 3 - Math.abs(own) * 0.6 + (low ? 0.4 : 0) + this.random() * 0.4
      if (value <= best) continue
      best = value
      this.brink(ex - s * at, top, ez - c * at, face)
      this.#stand(px, top, pz, face, !low)
    }
    return best > -1e9
  }

  #bare(ex: number, ey: number, ez: number, ux: number, uz: number, from: number, limit: number) {
    for (let d = from; d < SKYLINE; d += 11) if (this.height(ex + ux * d, ez + uz * d) - ey >= limit * d) return false
    return true
  }

  perch(near: number, far: number, { time = 0.5, hold = 3 } = {}) {
    const { soon, field } = this
    soon.look()
    soon.at(time)
    const { x: cx, y: level, z: cz, yaw } = soon
    const ex = cx + Math.sin(yaw) * BACK
    const ey = level + EYE
    const ez = cz + Math.cos(yaw) * BACK
    const shown = (x: number, y: number, z: number) => {
      for (const k of [0, 0.35, 0.7]) if (!soon.at(time + hold * k).open(x, y + 5 * M, z, 1 + 3 * M)) return false
      return true
    }
    let best = -1e9
    for (const [x, y, z] of PERCHES) {
      const dx = x - ex
      const dz = z - ez
      const away = Math.hypot(dx, dz)
      if (away < near || away > far) continue
      const lean = Math.abs(wrapAngle(Math.atan2(-dx, -dz) - yaw))
      const rise = (y - ey) / away
      if (lean > 0.42 || rise < 0.045 || rise > 0.27) continue
      const face = Math.atan2(x - cx, z - cz)
      const low = this.#shows(x, y, z, face, time + 0.5)
      const value = Math.min(1, (60 * M) / away) + rise * 2 - lean * 0.5 + (low ? 0.4 : 0) + this.random() * 0.4
      if (low === null || value <= best || field.hits(x, y + 4.6 * M, z, 3.2 * M, 2 * M) || !shown(x, y, z) || (away > CLOSE && !this.#bare(ex, ey, ez, dx / away, dz / away, away + 16, rise + (2 * M) / away))) continue
      best = value
      this.brink(x, y, z, face)
      this.#stand(x, y, z, face, !low)
    }
    return best > -1e9
  }

  #shows(x: number, y: number, z: number, face: number, time: number) {
    const { x: cx, y: cy, z: cz, yaw } = this.soon.at(time)
    const eye = { x: cx + Math.sin(yaw) * BACK, y: cy + EYE, z: cz + Math.cos(yaw) * BACK }
    const car = { x: cx, y: cy, z: cz }
    const s = Math.sin(face)
    const c = Math.cos(face)
    const over = ({ high, front }: { high: number; front: number }) => veil(eye, car, yaw, x - s * front, y + high, z - c * front, FACE, this.realm.ctx.climate.biome) < 0
    return over(PROUD) ? over(STOOP) : null
  }

  #stand(x: number, y: number, z: number, yaw: number, proud = false) {
    const { place } = this
    place.proud = proud
    place.x = x
    place.y = y
    place.z = z
    place.yaw = yaw
  }

  scout(steep = 0.4) {
    const { spot, flyer } = { spot: this.spot, flyer: this.body.flyer }
    let least = 1e9
    for (const fan of FAN) {
      const way = flyer.yaw + fan
      const s = Math.sin(way)
      const c = Math.cos(way)
      let shut = 0
      for (let d = 10; d <= 100 && !shut; d += 10) if (this.field.hits(spot[0] - s * d, spot[1] + 2 + d * steep, spot[2] - c * d, 11 * M, 5 * M)) shut = 112 - d
      const cost = Math.abs(fan) * 11 + shut
      if (cost >= least) continue
      least = cost
      this.out = way
    }
    return least < 60
  }

  get doomed() {
    const { spot, velocity } = this.body.flyer
    const { field } = this.realm
    for (let t = 0.15; t < 0.6; t += 0.15) if (field.shuts(spot[0] + velocity[0] * t, spot[1] + velocity[1] * t, spot[2] + velocity[2] * t)) return true
    return this.field.hits(spot[0] + velocity[0] * 0.4, spot[1] + velocity[1] * 0.4, spot[2] + velocity[2] * 0.4, 3 * M, 2 * M)
  }

  climb(pace = 25) {
    const { spot, body } = this
    body.flyer.steer(spot[0] - Math.sin(this.out) * 60, spot[1] + 26, spot[2] - Math.cos(this.out) * 60, pace, this.dt)
    Object.assign(body.wish, { power: 1.05, perk: -0.3 })
  }

  *away(seconds = this.dice(1.2, 2.2)): Script {
    const { body } = this
    this.parting = true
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
      if (t > 0.5 && this.gap < 150 * M) this.watch(3, 0.8)
      else body.ahead(this.dt)
      yield
    }
    yield* this.vanish()
    return true
  }

  *plunge(x: number, y: number, z: number, yaw: number, { high = 44 * M, time = 1.15 } = {}): Script {
    const { body } = this
    const { flyer, wish } = body
    const { spot, velocity } = flyer
    const s = Math.sin(yaw)
    const c = Math.cos(yaw)
    this.floor = this.earth
    this.begin(x + s * 9 * M, y + LOW * 1.06 + high, z + c * 9 * M, yaw, 0, 0, (-1.7 * high) / time)
    body.fade = 1
    yield
    body.fade = 0
    this.blind = 0
    body.extra.force = true
    this.sound('fold', 0.7, 0.6, 90, x, y + 8 * M, z)
    let open = false
    for (let left = time; left > 0; left -= this.dt) {
      const k = 1 - left / time
      const drop = (1 - k) ** 1.7
      const to = [x + s * 9 * M * drop, y + LOW * 1.06 + high * drop, z + c * 9 * M * drop]
      for (let i = 0; i < 3; i++) {
        velocity[i] = (to[i] - spot[i]) / this.dt
        spot[i] = to[i]
      }
      flyer.yaw = yaw
      flyer.speed = Math.hypot(velocity[0], velocity[1], velocity[2])
      const brake = ease(0.36, 0.72, k)
      flyer.pitch += (lerp(-0.5, 0.42, brake) - flyer.pitch) * damp(9, this.dt)
      flyer.roll *= Math.exp(-6 * this.dt)
      if (!open && k > 0.42) {
        open = true
        this.sound('unfold', 0.9, 0.72, 90)
        this.gust(1)
      }
      Object.assign(wish, { tuck: 1 - brake, power: 0.5 * brake, flare: 1.1 * brake, stand: left < 0.2 ? 1 : 0, glow: 1.6, snarl: 0.6, slant: 1 })
      this.watch(8)
      yield
    }
    body.extra.force = false
    velocity.fill(0)
    flyer.speed = 0
    body.plant(this.floor)
    body.spring(9)
    this.stamp(x, this.floor(x, z), z, 1)
    if (this.place.proud) this.tall = 1
    return true
  }

  brush() {
    const { realm, body } = this
    this.#brushed -= this.dt
    if (this.#brushed > 0 || body.fade > 0.5 || this.gap > 90) return
    this.#brushed = 0.07
    for (const own of [1, -1]) {
      body.tip(own, a)
      const floor = realm.field.floor(a[0], a[2])
      if (floor + realm.field.cover(a[0], a[2], 0.8) < a[1] - 1.5 * M || floor < 0.05) continue
      for (let i = 0; i < 2; i++) realm.mist.dust(a[0] + this.stray(-3, 3) * M, a[1] + this.stray(-2, 1) * M, a[2] + this.stray(-3, 3) * M, this.stray(-3, 3), this.stray(0, 3), this.stray(-3, 3), 0.16 + 0.12 * M, 1.6)
    }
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
    this.heading()
    realm.raid = this.act === 'raid'
    realm.rushed = realm.raid && this.pace > HASTY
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
    if (this.blow > 0) {
      this.blow = Math.max(0, this.blow - dt * 0.8)
      ;(realm.ctx.climate as { squall?: number }).squall = GUST * ease(0, 1, this.blow)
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
    if (this.#dimmed < DIM) this.#flicker(dt)
    if (this.charged > 0) this.#thrilled(dt)
    if (this.smoke > 0) this.#smoulder(dt)
    if (this.#cheers && this.age > this.#cheers.at) {
      ;(realm.joined as any)?.people?.applaud?.(this.#cheers.x, this.#cheers.z)
      this.#cheers = null
    }
  }

  #flicker(dt: number) {
    const spells = (this.realm.joined as any)?.engine?.sky?.spells as object[] | undefined
    if (!spells) return
    if (!spells.includes(this.#gloom)) spells.push(this.#gloom)
    const t = (this.#dimmed += dt)
    const dip = (a: number, b: number, c: number, d: number) => ease(a, b, t) * (1 - ease(c, d, t))
    this.#gloom.weight = t < DIM ? 0.9 * Math.max(dip(0, 0.1, 0.2, 0.36), 0.75 * dip(0.46, 0.56, 0.7, DIM)) : 0
  }

  #smoulder(dt: number) {
    this.smoke -= dt
    this.#puffed -= dt
    if (this.#puffed > 0 || this.body.fade > 0.5) return
    this.#puffed = this.realm.calm ? 0.16 : 0.075
    const { spot, yaw } = this.body.flyer
    const out = this.stray(-7, 7) * M
    const back = this.stray(-2, 6) * M
    const s = Math.sin(yaw)
    const c = Math.cos(yaw)
    this.realm.mist.soot(spot[0] + c * out + s * back, spot[1] + this.stray(0.6, 4) * M, spot[2] - s * out + c * back, c * out * 0.3, this.stray(1.4, 2.6), -s * out * 0.3, (this.stray(1, 2.2) * M + 0.2) * Math.min(1, 0.4 + this.smoke), this.stray(0.7, 1.2))
  }

  #thrilled(dt: number) {
    this.charged = Math.max(0, this.charged - dt)
    const vehicle = (this.realm.joined as any)?.vehicle
    const { car } = this
    const hull = vehicle?.body
    if (!hull || (this.realm.joined as any).paused || vehicle.ride || car.airborne || car.afloat || !(car.throttle > 0.1) || car.reverse || this.pace > 44) return
    const v = hull.linvel()
    const push = 5.5 * dt
    hull.setLinvel({ x: v.x + car.forward.x * push, y: v.y, z: v.z + car.forward.z * push }, true)
  }

  get busy() {
    return this.volt.live || this.charged > 0 || this.hum > 0
  }

  #guess() {
    const { spot, yaw } = this.body.flyer
    const s = Math.sin(yaw)
    const c = Math.cos(yaw)
    for (const [out, side] of [[this.right, 2.4 * M], [this.left, -2.4 * M]] as const) {
      out[0] = spot[0] - s * 4.4 * M + c * side
      out[1] = spot[1] + 8 * M
      out[2] = spot[2] - c * 4.4 * M - s * side
    }
    this.nose[0] = spot[0] - s * 13 * M
    this.nose[1] = spot[1] + 2.6 * M
    this.nose[2] = spot[2] - c * 13 * M
    for (let i = 0; i < 3; i++) this.skull[i] = lerp(spot[i], this.nose[i], 0.8)
  }

  draw(shown: boolean) {
    const { volt, realm } = this
    const { strokes, eye } = volt
    const { camera } = realm.ctx
    eye.x = camera.position.x
    eye.y = camera.position.y
    eye.z = camera.position.z
    if (shown) {
      realm.stage.spot(TIP_R, this.right)
      realm.stage.spot(TIP_L, this.left)
      realm.stage.spot(NOSE, this.nose)
      realm.stage.spot(HEAD, this.skull)
      this.#drawn = this.age
    } else this.#guess()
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
    if (this.charged > 0) this.#arcs()
    strokes.commit()
  }

  #sparkle() {
    const { volt, hum, realm, dt } = this
    const { calm } = volt
    const many = calm ? 1 : hum > 0.7 ? 4 : hum > 0.35 ? 3 : 2
    for (let i = 0; i < many; i++) {
      const snap = this.#snaps[i]
      if (snap.rest > 0) {
        snap.rest -= dt
        if (snap.rest > 0) continue
        snap.link = (snap.link + 1 + Math.floor(this.scatter() * (LINKS.length - 1))) % LINKS.length
        snap.life = calm ? 0.3 : this.stray(0.1, 0.22)
        snap.wide = this.stray(0.5, 1)
        snap.seed = this.scatter() * 100
        snap.age = 0
      }
      const [from, up, to, over] = LINKS[snap.link]
      realm.stage.spot(from, a)
      realm.stage.spot(to, b)
      if (!snap.age && !calm) volt.spark(b[0], b[1] + over, b[2], this.stray(-4, 4), this.stray(1, 5), this.stray(-4, 4), 0.09, 0.35)
      const k = snap.age / snap.life
      const wide = (0.07 + 0.12 * hum + volt.fat(a[0], a[1], a[2]) * 0.4) * snap.wide * (1 - 0.7 * k)
      volt.jag(a[0], a[1] + up, a[2], b[0], b[1] + over, b[2], snap.seed + (k > 0.5 ? 17.3 : 0), wide, wide * 0.5, 0.2, 0, 1, 0, 1, calm ? 0 : 2)
      snap.age += dt
      if (snap.age >= snap.life) snap.rest = (calm ? 0.8 : this.stray(0.05, 0.34)) / Math.max(0.3, hum)
    }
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
      volt.spark(position.x + this.stray(-1, 1), position.y + 0.8, position.z + this.stray(-1.6, 1.6), car.velocity.x * 0.6 + this.stray(-2, 2), this.stray(1, 4), car.velocity.z * 0.6 + this.stray(-2, 2), 0.05, 0.35)
    }
  }

  dispose() {
    const spells = (this.realm.joined as any)?.engine?.sky?.spells as object[] | undefined
    if (spells?.includes(this.#gloom)) spells.splice(spells.indexOf(this.#gloom), 1)
    this.volt.strokes.mesh.removeFromParent()
    this.volt.strokes.dispose()
  }
}

function turned({ x, y, z, w }: { x: number; y: number; z: number; w: number }, v: readonly number[], out: number[]) {
  const [vx, vy, vz] = v
  const tx = 2 * (y * vz - z * vy)
  const ty = 2 * (z * vx - x * vz)
  const tz = 2 * (x * vy - y * vx)
  out[0] = vx + w * tx + y * tz - z * ty
  out[1] = vy + w * ty + z * tx - x * tz
  out[2] = vz + w * tz + x * ty - y * tx
}

export { LOW, TALL }
