import { peakHeight } from '../../../../lair/bulk.ts'
import { FLOOR, TURN, inward, outward } from '../../../../lair/plan.ts'
import type { Ride } from '../../../../physics/vehicle.ts'
import { TAU, bend, clamp, damp, ease, lerp, wrapAngle } from '../../../math.ts'
import { CLOAK, LOW, M, RISEN, TALL, type Floor, type Script, type Self } from '../self.ts'
import { breathe } from './breath.ts'
import { STEEP, hold, overhead, wash } from './sky.ts'
import { answer } from './strike.ts'

const OUT = TURN + Math.PI
const BED = [0.45, -4.4] as const
const SOFT = 0.55
const NEST = OUT - 1.4
const DOOR = 20
const LIP = 57
const LAND = 43
const BRINK = 52
const SIDE = -1
const PORCH = 50
const CLIMB = 60
const ROOM = 24
const NEAR = 40
const SHY = 8.8
const GIRTH = 8
const CHIN = 3.6
const GATE = [87.7, 30] as const
const SPOTS = [[-50, 70], [-46, 64], [-54, 74], [-42, 58], [-58, 78], [-44, 76]] as const
const REFUGE = [-8, 42] as const
const HULL = { x: 1.4, y: 1.6, z: 2.4 }
const OVER = 14
const STOOP = 58
const CRANE = { high: 2.7, low: 0.4, aside: 3 }
const STAGE = { close: 46, near: 74, far: 240, wide: 1.05, still: 3, slow: 13, rise: 0.29, lift: 0.5, tilt: 0.66, eye: 2.8 }
const STANDING = TALL + 0.02
const ASLEEP = { stand: 1, crouch: 0, spread: 0, cloak: 0, power: 0, slant: 1, squint: 0.5, pupil: 0, perk: -0.3, night: 0 }
export const PROWL = { stand: 1, crouch: 0.1, bow: 0.75, spread: 0, cloak: 0, glow: 1.9, slant: 1, squint: 0.35, snarl: 0.8, pupil: 0, perk: -0.4, hunt: 1 }

const stone: Floor = (x, z) => {
  const [u, v] = inward(x, z)
  if (v > LIP + 1.5 || v < -23 || Math.abs(u) > 21) return peakHeight(x, z)
  return FLOOR + SOFT * (1 - ease(0.85, 1.1, Math.hypot(u / 6.4, (v + 5) / 5)))
}

const brim: Floor = (x, z) => Math.max(stone(x, z), FLOOR)

export const visits = ({ car }: Self) => {
  const { x, y, z } = car.position
  const [u, v] = inward(x, z)
  return y > CLIMB && v > -26 && v < 112 && Math.abs(u) < 60
}

const riding = (me: Self) => !!(me.realm.joined as any)?.vehicle?.ride

export const climbs = (me: Self) => {
  const { x, y, z } = me.car.position
  const far = Math.hypot(...inward(x, z))
  return riding(me) ? far < 260 : far < 170 && y > CLIMB
}

export const guest = ({ car }: Self) => {
  const { x, y, z } = car.position
  const [u, v] = inward(x, z)
  return y > FLOOR - 4 && v > -24 && v < LIP + 4 && Math.abs(u) < 24
}

export class Toss implements Ride {
  readonly hang = true
  readonly leave = { x: 0, y: -2, z: 0 }
  readonly far: boolean
  readonly long: number
  #time = 0
  #path: readonly number[][]
  #yaw: number
  #aim: number
  #turn: number
  #calm: boolean
  #end: (x: number, y: number, z: number) => void
  #at = [0, 0, 0]

  constructor(stops: readonly (readonly [number, number, number, number])[], far: boolean, yaw: number, calm: boolean, end: (x: number, y: number, z: number) => void) {
    this.far = far
    this.long = stops[stops.length - 1][0]
    this.#path = stops.map((stop, i) => {
      const before = stops[Math.max(0, i - 1)]
      const after = stops[Math.min(stops.length - 1, i + 1)]
      const last = i === stops.length - 1 ? 0.6 : 1
      return [...stop, ...[1, 2, 3].map((n) => ((after[n] - before[n]) / (after[0] - before[0])) * last)]
    })
    const [, u, , v] = stops[0]
    this.#yaw = yaw
    this.#aim = facing(u, v)
    this.#turn = wrapAngle(this.#aim - yaw)
    this.#calm = calm
    this.#end = end
  }

  #place(t: number) {
    const path = this.#path
    let i = 0
    while (i < path.length - 2 && t > path[i + 1][0]) i++
    const a = path[i]
    const b = path[i + 1]
    const long = b[0] - a[0]
    const k = clamp((t - a[0]) / long, 0, 1)
    const [p, q, c, d] = [(1 + 2 * k) * (1 - k) ** 2, k * (1 - k) ** 2 * long, k * k * (3 - 2 * k), k * k * (k - 1) * long]
    for (let n = 0; n < 3; n++) this.#at[n] = p * a[n + 1] + q * a[n + 4] + c * b[n + 1] + d * b[n + 4]
    return this.#at
  }

  #heading(u: number, v: number, t: number) {
    const k = ease(0, 0.6, t)
    return this.#yaw + (this.#turn + wrapAngle(facing(u, v) - this.#aim)) * k
  }

  clear(occupied: (at: { x: number; y: number; z: number }, turn: { x: number; y: number; z: number; w: number }, half: typeof HULL) => boolean) {
    for (let t = 0.3; t <= this.long; t += 0.11) {
      const [u, y, v] = this.#place(t)
      const [x, z] = outward(u, v)
      const half = this.#heading(u, v, t) / 2
      if (occupied({ x, y: y + 1.9, z }, { x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) }, HULL)) return false
    }
    return true
  }

  carry(real: number, position: { x: number; y: number; z: number }, rotation: { x: number; y: number; z: number; w: number }) {
    const t = (this.#time = Math.min(this.long, this.#time + real))
    const [u, y, v] = this.#place(t)
    const [x, z] = outward(u, v)
    this.leave.x = ((x - position.x) / real) * 0.4
    this.leave.z = ((z - position.z) / real) * 0.4
    position.x = x
    position.y = y
    position.z = z
    const yaw = this.#heading(u, v, t) / 2
    const k = t / this.long
    const flip = this.far ? TAU * ease(0.3, 0.86, k) : 0.27 * Math.sin(Math.PI * k)
    const pitch = this.#calm ? 0 : flip / 2
    const roll = this.#calm ? 0 : 0.12 * Math.sin(TAU * k)
    const [cy, sy, cx, sx, cz, sz] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)]
    const [w, a, b, c] = [cy * cx, cy * sx, sy * cx, -sy * sx]
    rotation.x = a * cz + b * sz
    rotation.y = b * cz - a * sz
    rotation.z = c * cz + w * sz
    rotation.w = w * cz - c * sz
    if (t < this.long) return true
    this.#end(x, y - 0.6, z)
    return false
  }
}

const facing = (u: number, v: number) => {
  const [x, z] = outward(u, v)
  const [ix, iz] = outward(0, lerp(14, 48, ease(46, 62, v)))
  return Math.atan2(x - ix, z - iz)
}

export function route(me: Self) {
  const { car, realm, spot } = me
  const { joined, calm, ctx } = realm
  const { physics, life } = (joined ?? {}) as any
  const { x, y, z } = car.position
  const [u, v] = inward(x, z)
  const yaw = Math.atan2(-car.forward.x, -car.forward.z)
  const height = (px: number, pz: number): number => (ctx as any).ground?.height(px, pz) ?? me.earth(px, pz)
  const stops: [number, number, number, number][] = [[0, u, y, v]]
  const add = (next: readonly [number, number, number], pace: number) => {
    const [t, ...from] = stops[stops.length - 1]
    stops.push([t + Math.max(0.2, Math.hypot(next[0] - from[0], next[1] - from[1], next[2] - from[2]) / pace), ...next])
  }
  const [own, deep] = inward(spot[0], spot[2])
  if (v < deep + 2) {
    add([u, FLOOR + 4.4, v], 20)
    add([clamp(own + (u < own ? -11.5 : 11.5), -11.5, 11.5), FLOOR + 4.8, deep + 3], 24)
  }
  const inner = stops.length
  if (v < GATE[1] - 4) add([clamp(u * 0.35, -4, 4), GATE[0], GATE[1]], 27)
  const [gate] = stops[stops.length - 1]
  const end = (px: number, py: number, pz: number) => me.stamp(px, py, pz, 0.5, false)
  for (const [a, b] of SPOTS) {
    const [px, pz] = outward(a, b)
    if (life?.prey?.crowded?.(px, pz, 6)) continue
    if (me.crowded(px, pz, 6)) continue
    const toss = new Toss([...stops, [gate + 0.9, -8.8, 91.6, 53], [gate + 1.75, a * 0.48, 80, 53 + (b - 53) * 0.72], [gate + 3.1, a, height(px, pz) + 0.7, b]], true, yaw, calm, end)
    if (!physics?.occupied || toss.clear((at, turn, half) => physics.occupied(at, turn, half))) return toss
  }
  stops.length = inner
  const [from] = stops[inner - 1]
  return new Toss([...stops, [from + 0.8, REFUGE[0] * 0.6, FLOOR + 6, 25], [from + 1.6, REFUGE[0], FLOOR + 0.65, REFUGE[1]]], false, yaw, calm, end)
}

const close = ({ car, spot, nose }: Self, room = SHY) => {
  const { position, velocity } = car
  if (Math.abs(position.y - FLOOR) > 9) return false
  for (const [at, own] of [[spot, 0], [nose, CHIN]] as const) {
    if (own && nose[1] > position.y + 3.5) continue
    const dx = at[0] - position.x
    const dz = at[2] - position.z
    const flat = Math.hypot(dx, dz) || 1
    const closing = Math.max(0, (velocity.x * dx + velocity.z * dz) / flat)
    if (flat < room * M - own + closing * 0.3) return true
  }
  return false
}

const bedded = outward(...BED)

function throwOut(me: Self) {
  const { car, realm, volt, spot } = me
  const { x, z } = car.position
  const dx = x - spot[0]
  const dz = z - spot[2]
  const far = Math.hypot(dx, dz) || 1
  const near = Math.min(far * 0.7, far - 3.4)
  const goal = [spot[0] + (dx / far) * near, FLOOR + 0.05, spot[2] + (dz / far) * near]
  volt.bolt(me.lips, (out) => {
    for (let i = 0; i < 3; i++) out[i] = goal[i]
  }, { wide: 0.5 + 0.7 * M, forks: 6, life: 0.4, land: () => me.impact(goal[0], goal[1], goal[2], { power: 0, mark: false }) })
  me.crack(1, goal[0], goal[1] + 2, goal[2])
  me.flash(goal[0], goal[1] + 5, goal[2], 1)
  me.gust(1.5)
  me.thrill(3)
  const { mist, calm, joined } = realm
  for (let i = 0; i < (calm ? 6 : 22); i++) {
    const lean = me.stray(-0.7, 0.7)
    const [s, c] = [Math.sin(lean), Math.cos(lean)]
    const pace = me.stray(14, 26)
    mist.puff(spot[0] + dx * 0.3 + me.stray(-3, 3), FLOOR + me.stray(0.4, 4), spot[2] + dz * 0.3 + me.stray(-3, 3), ((dx * c - dz * s) / far) * pace, me.stray(0, 3), ((dz * c + dx * s) / far) * pace, me.stray(1, 2.2), me.stray(0.7, 1.2), i * 0.012)
  }
  if (!calm) joined?.rig.kick(0.8)
  const vehicle = (joined as any)?.vehicle
  if (!vehicle?.carry || vehicle.ride) return
  const flight = route(me)
  if (vehicle.carry(flight) !== false) me.flight = flight
}

const breath = (me: Self, power: number) => {
  const { nose, skull, realm, volt } = me
  const many = realm.calm ? 2 : 6
  const dx = nose[0] - skull[0]
  const dz = nose[2] - skull[2]
  const flat = Math.hypot(dx, dz) || 1
  for (let i = 0; i < many; i++) {
    const pace = me.stray(1.6, 3.2) * power
    realm.mist.puff(nose[0], nose[1] + 0.1, nose[2], (dx / flat) * pace + me.stray(-0.5, 0.5), me.stray(0.2, 0.7), (dz / flat) * pace + me.stray(-0.5, 0.5), me.stray(0.5, 1.1), me.stray(1.5, 2.4), i * 0.12)
  }
  volt.spark(nose[0], nose[1], nose[2], me.stray(-1, 1), me.stray(1, 2), me.stray(-1, 1), 0.06 + 0.06 * M, 0.7, -0.4)
}

function* sleep(me: Self): Script {
  const { body, nose, skull } = me
  const { wish, face } = body
  const { position: eye } = me.realm.ctx.camera
  me.enter('nest')
  me.inside = true
  let near = 0
  let warned = 0
  let told = false
  let left = 0
  let own = 1
  for (;;) {
    const awake = guest(me) ? 1 - ease(NEAR - 12, NEAR, me.gap) : 0
    near += (awake - near) * damp(1.5, me.dt)
    const lid = ease(0.35, 0.75, near)
    const rude = ease(15.5, 10.5, me.gap)
    const lens = Math.atan2(skull[0] - eye.x, skull[2] - eye.z)
    const off = wrapAngle(lens - Math.atan2(skull[0] - nose[0], skull[2] - nose[2]))
    if (Math.abs(off) > 0.1) own = off > 0 ? 1 : 0
    face.wink[own] += (0 - face.wink[own]) * damp(5, me.dt)
    face.wink[1 - own] += (lid * (1 - rude) - face.wink[1 - own]) * damp(5, me.dt)
    Object.assign(wish, ASLEEP, { lie: 1, curl: 0.9 - 0.15 * lid - 0.3 * rude, lids: 1 - 0.8 * lid, glow: 0.25 + 1.5 * lid, snarl: 0.2 + 0.8 * rude, jaw: 0.14 * rude })
    me.turn(NEST, 0.6)
    me.step(...bedded, 1.2)
    const way = lens + 0.5 - 0.2 * rude
    if (lid > 0.2) body.look(skull[0] - Math.sin(way) * 20, skull[1], skull[2] - Math.cos(way) * 20, me.dt, 1.4 + 2 * rude, lid)
    else body.ahead(me.dt, 0.4, -0.35, 1.2)
    me.stand()
    if (body.sigh) {
      breath(me, 1 + rude)
      if (lid < 0.5) me.sound('snore', 0.9, me.stray(0.58, 0.66), 60)
    }
    warned -= me.dt
    if (lid > 0.8 && warned < 0) {
      warned = me.dice(3.2, 4.4)
      me.growl(0.6 + 0.4 * rude, 0.8, 90)
    }
    if (!told && near > 0.3 && !me.realm.hidden(me.spot[0], me.spot[1], me.spot[2], 4)) {
      told = true
      me.tell('nest')
    }
    yield
    if (me.clock > 1.2 && !riding(me)) {
      if (close(me)) return 'hit'
      if ((me.horn > 0.9 && me.gap < 95) || me.flinched) return 'loud'
    }
    left = visits(me) ? 0 : left + me.dt
    if (left > 4) return 'left'
  }
}

const face = (me: Self) => me.towards(me.car.position.x, me.car.position.z)

function* wrath(me: Self, hit: boolean): Script {
  const { body } = me
  const { wish } = body
  me.enter('wrath')
  me.grand = true
  body.face.wink.fill(0)
  me.growl(1, hit ? 1.05 : 0.9, 140)
  yield* hold(me, hit ? 0.55 : 1.2, (k, t) => {
    Object.assign(wish, CLOAK, { cloak: 0, spread: 0.15 * k, lie: Math.max(0, 1 - t / (hit ? 0.2 : 0.7)), crouch: 0.9 - 0.8 * k, glow: 1.4 + 0.8 * k, jaw: 0.3 * k, snarl: 1 })
    me.watch(9)
    me.turn(face(me), 1.2)
    me.stand(1.6)
    return !hit && k > 0.4 && close(me)
  })
  me.roar(1, 0.96)
  body.spring(-8)
  let struck = false
  const stroke = hit ? 0.34 : 0.8
  yield* hold(me, 1.56 + stroke, (k, t) => {
    if (!struck && t > stroke) {
      struck = true
      if (guest(me)) throwOut(me)
      me.tell('wake')
    }
    const loud = ease(0, 0.1, k) * (1 - ease(0.8, 1, k))
    body.charge = 0.8 * loud
    me.hum = 0.7 * loud
    me.quake(0.4 * loud * (riding(me) ? 0 : 1))
    Object.assign(wish, RISEN, { spread: 0.42 * loud + 0.1, cloak: 0.45 * loud + 0.2 * (1 - loud), crouch: 0.1, rear: 0.7 * loud, jaw: loud, lean: -0.2 * loud })
    me.watch(8)
    me.turn(face(me), 1.2)
    me.stand(1.8)
    return me.flight?.far && t > stroke + 0.96
  })
  me.hum = body.charge = 0
  return true
}

export function* stride(me: Self, goal: number, pace: number, pose: object, each?: () => unknown): Script {
  const { body } = me
  let u = 0
  return yield* hold(me, 14, () => {
    const [own, v] = inward(me.spot[0], me.spot[2])
    const [car, ahead] = inward(me.car.position.x, me.car.position.z)
    const met = Math.abs(ahead - v) < 26 && Math.abs(car) < 8.5
    u += ((met ? clamp(car + (car < 0 ? 8.6 : -8.6), -7, 7) : 0) - u) * damp(1.6, me.dt)
    const way = Math.sign(goal - v)
    const [x, z] = outward(lerp(own, u, 0.5), clamp(v + way * 6, Math.min(v, goal), Math.max(v, goal)))
    me.step(x, z, pace)
    me.turn(Math.atan2(me.spot[0] - x, me.spot[2] - z), 1.5)
    Object.assign(body.wish, pose)
    me.stand(1.1 + pace * 0.05)
    return each?.() || Math.abs(goal - v) < 0.8
  })
}

function* plummet(me: Self, seconds = 2.5): Script {
  const { body, field } = me
  const { flyer, wish } = body
  const { spot, velocity } = flyer
  me.enter('plummet')
  me.parting = true
  me.inside = false
  let [u, start] = inward(spot[0], spot[2])
  let pace = start > LAND ? 11 : 4
  yield* hold(me, 7, () => {
    const [, v] = inward(spot[0], spot[2])
    const [car, ahead] = inward(me.car.position.x, me.car.position.z)
    const met = ahead > v - 6 && ahead - v < 34 && Math.abs(car) < 9
    u += clamp((met ? clamp(car + (car < 0 ? 8.8 : -8.8), -7.4, 7.4) : 0) - u, -5 * me.dt, 5 * me.dt)
    pace = Math.min(19, pace + 13 * me.dt)
    const [x, z] = outward(u, v + pace * me.dt)
    velocity[0] = (x - spot[0]) / me.dt
    velocity[1] = 0
    velocity[2] = (z - spot[2]) / me.dt
    spot[0] = x
    spot[2] = z
    flyer.speed = pace
    me.turn(OUT, 2.4)
    Object.assign(wish, PROWL, { bow: 1 - ease(26, 42, v), spread: 0.35 * ease(40, 56, v), jaw: 0.25 })
    body.ahead(me.dt)
    body.gallop(me.dt, brim, pace)
    return v > LIP - 1
  })
  me.flap(1, 1.1)
  me.stamp(spot[0], FLOOR, spot[2], 0.6, false)
  body.extra.force = flyer.trusted = true
  const [ax, az] = outward(0, 0)
  const [bx, bz] = outward(0, 1)
  const ox = bx - ax
  const oz = bz - az
  let fall = 3.4
  let rush = pace
  let open = false
  yield* hold(me, seconds, (_, t) => {
    const wide = ease(0.75, 1.35, t)
    fall += ((4 - fall) * 2.1 * wide - 19 * (1 - wide)) * me.dt
    rush = Math.min(27, rush + 5 * me.dt)
    velocity[0] = ox * rush
    velocity[1] = fall
    velocity[2] = oz * rush
    for (let i = 0; i < 3; i++) spot[i] += velocity[i] * me.dt
    const low = field.lowest(spot[0] + velocity[0] * 0.4, spot[2] + velocity[2] * 0.4, 6 * M, 3 * M)
    if (low > spot[1] && t > 0.9) spot[1] += Math.min(low - spot[1], 16 * me.dt)
    flyer.speed = Math.hypot(rush, fall)
    flyer.pitch += (lerp(-0.62, clamp(fall / 24, -0.4, 0.3), ease(0.8, 1.6, t)) - flyer.pitch) * damp(5, me.dt)
    flyer.roll *= Math.exp(-5 * me.dt)
    if (!open && t > 0.72) {
      open = true
      me.sound('unfold', 1, 0.62, 150)
      me.gust(1)
    }
    Object.assign(wish, { stand: 0, tuck: 1 - wide, power: t > 1.6 ? 1 : 0, flare: 0.5 * wide * (1 - ease(1.5, 2.2, t)), glow: 1.8, snarl: 0.6, hunt: 1 })
    if (t > 1.2 && me.gap < 200) me.watch(4, 0.8)
    else body.ahead(me.dt)
  })
  flyer.trusted = false
  flyer.release()
  return true
}

function* hunt(me: Self): Script {
  const { car, body, realm } = me
  const { flyer, wish } = body
  const { spot } = flyer
  const { position, velocity } = car
  const { position: eye } = realm.ctx.camera
  yield* plummet(me, 1.1)
  body.extra.force = true
  const dx = position.x - spot[0]
  const dz = position.z - spot[2]
  const far = Math.hypot(dx, dz) || 1
  if (far > 170 || guest(me)) return yield* me.away(2.6)
  const [hx, hz] = [dx / far, dz / far]
  const time = clamp(far / 24, 1.5, 6)
  const least = spot[1] - STEEP * time * time
  let beat = 0.3
  let called = false
  for (let left = time; left > 0; left -= me.dt) {
    const high = Math.max(position.y + OVER, eye.y + 11.6, realm.field.floor(position.x, position.z) + OVER, least)
    flyer.trusted = true
    flyer.swoop(position.x + velocity.x * left, high, position.z + velocity.z * left, hx * 27, 2, hz * 27, left, me.dt, 64)
    beat -= me.dt
    if (beat < 0 && left > 0.5) {
      beat = 0.75
      me.flap(1, 1.1)
    }
    if (!called && left < 1.1) {
      called = true
      me.roar(1, 0.98)
      me.gust(1.5)
    }
    const loud = called ? Math.sin(clamp((1.1 - left) / 1.1, 0, 1) * Math.PI) : 0
    Object.assign(wish, { stand: 0, power: left > 0.7 ? 1.1 : 0.2, hunt: 1, glow: 1.9, snarl: 1, jaw: 0.15 + 0.85 * loud })
    me.watch(6, ease(0, 0.4, left))
    yield
  }
  wash(me)
  yield* hold(me, 0.5, () => {
    flyer.trusted = true
    flyer.join(spot[0] + hx * 27 * me.dt, spot[1], spot[2] + hz * 27 * me.dt, hx * 27, 7, hz * 27, flyer.yaw, me.dt, 1)
    Object.assign(wish, { stand: 0, power: 1, glow: 1.8, snarl: 0.6 })
    body.ahead(me.dt)
  })
  body.extra.force = flyer.trusted = false
  flyer.release()
  return yield* me.vanish()
}

function* depart(me: Self): Script {
  const { car, body } = me
  yield* plummet(me)
  body.extra.force = false
  const { x, y, z } = car.position
  const far = Math.hypot(x - me.spot[0], z - me.spot[2])
  const front = -(x - me.spot[0]) * Math.sin(body.flyer.yaw) - (z - me.spot[2]) * Math.cos(body.flyer.yaw)
  if (y > FLOOR - 12 || far > 300 || front < 0 || car.airborne || riding(me) || !(yield* over(me))) return yield* me.away(3.2)
  return yield* overhead(me)
}

function* over(me: Self): Script {
  const { car, body, field, soon } = me
  const { flyer, wish } = body
  const { spot } = flyer
  const { position } = car
  const time = Math.max(1.8, Math.hypot(position.x - spot[0], position.z - spot[2]) / 30)
  soon.look()
  const { x: ax, y: ay, z: az, yaw } = soon.at(time)
  const lean = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9].find((turn) => {
    const [dx, dz] = [-Math.sin(yaw + turn) * STOOP, -Math.cos(yaw + turn) * STOOP]
    for (let k = 0; k <= 1; k += 0.09) if (field.hits(ax + dx * k, ay + OVER + 1 + 18 * k, az + dz * k, 2.6 * M, 1.6 * M)) return false
    return true
  })
  if (lean === undefined) return false
  const [hx, hz] = [Math.sin(yaw + lean), Math.cos(yaw + lean)]
  const [x, z] = [ax - hx * STOOP, az - hz * STOOP]
  const [dx, dz] = [x - spot[0], z - spot[2]]
  let high = ay + OVER + 19
  for (let k = 0.1; k < 0.95; k += 0.1) high = Math.max(high, lerp(field.lowest(spot[0] + dx * k, spot[2] + dz * k, 6 * M, 3 * M), high, k * k))
  const long = Math.max(time, Math.hypot(dx, dz) / 27)
  const goal = [x, high, z]
  const pull = [hx * 27, -9, hz * 27]
  for (let k = 0.08; k < 1; k += 0.08) {
    const [px, py, pz] = goal.map((to, i) => bend(k, spot[i], to, flyer.velocity[i] * long, pull[i] * long))
    if (field.hits(px, py, pz, 5 * M, 3 * M)) return false
  }
  let beat = 0
  for (let left = long; left > 0; left -= me.dt) {
    flyer.swoop(x, high, z, hx * 27, -9, hz * 27, left, me.dt, 50)
    beat -= me.dt
    if (beat < 0) {
      beat = 1.1
      me.flap(1)
    }
    Object.assign(wish, { stand: 0, power: 0.9, hunt: 0.8, glow: 1.8, snarl: 0.6, jaw: 0.1 })
    me.watch(5, 0.8)
    yield
  }
  return true
}

export function* bed(me: Self): Script {
  const { body } = me
  const { wish } = body
  yield* stride(me, BED[1], 6.4, { ...PROWL, bow: 0.55, snarl: 0.3, glow: 1.2 }, () => {
    const [, v] = inward(me.spot[0], me.spot[2])
    if (v < DOOR + 6) me.inside = true
    return (guest(me) && close(me, 15)) || (v < 4 && !visits(me))
  })
  if (!visits(me) || (guest(me) && close(me, 16))) return true
  yield* hold(me, 4, () => {
    Object.assign(wish, ASLEEP, { crouch: 0.4, glow: 0.8 })
    body.ahead(me.dt)
    me.step(...bedded, 3)
    me.stand(1.3)
    return me.turn(NEST, 1.05) < 0.1
  })
  return true
}

function* alight(me: Self): Script {
  const [sx, sz] = outward(SIDE * 44, 168)
  const [px, pz] = outward(SIDE * 5 - 3, 96)
  me.enter('landing')
  me.grand = true
  yield* me.arrive(sx, 146, sz, Math.atan2(sx - px, sz - pz), { standing: 0, speed: 24 })
  yield* descend(me, SIDE, BRINK - 1)
  yield* bed(me)
  return true
}

export function* descend(me: Self, side: number, edge = LAND): Script {
  const { body, realm } = me
  const { flyer, wish } = body
  const { spot, velocity } = flyer
  const [px, pz] = outward(side * 5 - 3, 96)
  const [ax, az] = outward(0, 1)
  const [bx, bz] = outward(0, 0)
  const ix = bx - ax
  const iz = bz - az
  body.extra.force = true
  let beat = 0
  const wing = (every: number) => {
    beat -= me.dt
    if (beat > 0) return
    beat = every
    me.flap(1)
  }
  const reach = Math.hypot(spot[0] - px, spot[2] - pz) / 22
  for (let left = reach; left > 0.33; left -= me.dt) {
    flyer.trusted = true
    flyer.swoop(px, 113, pz, ix * 19, -9, iz * 19, left, me.dt, 40)
    Object.assign(wish, { power: 0.5, glow: 1.6, hunt: 0.6 })
    body.ahead(me.dt)
    wing(1.3)
    yield
  }
  const [gx, gz] = outward(edge > LAND ? 0 : -5, edge)
  const down = 3.5
  for (let left = down; left > 0; left -= me.dt) {
    const k = 1 - left / down
    flyer.trusted = true
    flyer.swoop(gx, FLOOR + STANDING + 0.5, gz, ix * 1.5, -2.4, iz * 1.5, left, me.dt, 60)
    const brake = ease(0.4, 0.8, k)
    flyer.pitch += (lerp(-0.25, 0.5, brake) - flyer.pitch) * damp(6, me.dt) * brake
    Object.assign(wish, { power: 0.4 + 0.8 * brake, flare: 1.15 * brake, stand: left < 0.35 ? 1 : 0, glow: 1.6, snarl: 0.6 })
    if (brake > 0.2) {
      me.gust(0.8)
      if (me.scatter() < me.dt * 24) realm.mist.puff(gx + me.stray(-14, 14), FLOOR + 0.4, gz + me.stray(-12, 12), me.stray(-9, 9), 0.8, me.stray(-9, 9), me.stray(1, 2), 1)
    }
    body.ahead(me.dt)
    wing(brake > 0.2 ? 0.85 : 1.3)
    yield
  }
  velocity.fill(0)
  flyer.speed = 0
  flyer.trusted = false
  me.floor = stone
  body.plant(stone)
  body.spring(8)
  me.stamp(spot[0], FLOOR, spot[2], 1, false)
  yield* hold(me, 1.3, () => {
    Object.assign(wish, CLOAK, { cloak: 0, spread: 1, crouch: 0.5 })
    body.ahead(me.dt)
    me.stand()
  })
  me.roar(1, 0.95)
  if (edge > LAND) me.distant(spot[0], FLOOR + 9, spot[2])
  yield* hold(me, 1.9, (k) => {
    const loud = Math.sin(clamp(k * 1.1, 0, 1) * Math.PI)
    Object.assign(wish, RISEN, { jaw: loud, rear: 0.9 * loud, spread: 1 - ease(0.8, 1, k) })
    body.charge = me.hum = loud
    body.ahead(me.dt, 0, 0.25)
    me.stand()
  })
  body.charge = me.hum = 0
  body.extra.force = false
  me.tell('landing')
  return true
}

function* emerge(me: Self): Script {
  const { body } = me
  const { wish } = body
  me.enter('launch')
  me.grand = true
  const quick = me.pace > STAGE.still
  const [x, z] = outward(0, quick ? DOOR + 6 : DOOR)
  me.floor = stone
  me.begin(x, FLOOR + STANDING, z, OUT, 1)
  body.fade = 0
  body.extra.force = true
  me.growl(1, 0.8, 260)
  const { car } = me
  me.alert(car.position.x + me.ux * 14, car.position.z + me.uz * 14, 30, 4)
  yield* stride(me, BRINK, quick ? 13 : 10.5, PROWL)
  me.stamp(me.spot[0], FLOOR, me.spot[2], 0.4, false)
  me.sound('unfold', 1, 0.66, 200)
  me.distant(me.spot[0], FLOOR + 9, me.spot[2])
  yield* hold(me, quick ? 0.4 : 0.7, (k) => {
    Object.assign(wish, RISEN, { spread: k, rear: 0.4 * k, jaw: 0.1 })
    me.watch(6)
    me.stand()
  })
  me.sound('roar', 1, 0.92, 330)
  me.tell('roar')
  let lit = false
  yield* hold(me, quick ? 1.1 : 1.8, (k) => {
    const loud = Math.sin(clamp(k * 1.1, 0, 1) * Math.PI)
    if (!lit && k > 0.42) {
      lit = true
      me.distant(me.spot[0], FLOOR + 9, me.spot[2])
    }
    Object.assign(wish, RISEN, { jaw: loud, rear: 0.9 * loud })
    body.charge = 0.7 * loud
    me.hum = 0.7 * loud
    me.watch(6)
    me.stand()
  })
  me.hum = body.charge = 0
  yield* hold(me, 0.38, (k) => {
    Object.assign(wish, RISEN, { crouch: 1.2 * k, spread: 1 - 0.5 * k, snarl: 0.7, jaw: 0.1 })
    me.watch(6)
    me.stand()
  })
  me.tell('launch')
  return yield* depart(me)
}

function* surge(me: Self): Script {
  const { body, realm } = me
  const { flyer, wish } = body
  const { spot } = flyer
  const [u, v] = inward(me.car.position.x, me.car.position.z)
  if (v > LIP + 6) return false
  me.enter('surge')
  me.grand = true
  const own = clamp(u * 0.6, -9, 9)
  const [x, z] = outward(own, 80)
  me.growl(1, 0.8, 160)
  yield* hold(me, 0.9, (k) => me.gust(0.5 + 0.6 * k))
  flyer.trusted = true
  me.begin(x, 64, z, TURN, 0, 0, 14)
  flyer.trusted = true
  body.fade = 0
  body.extra.force = true
  let beat = 0
  const wing = () => {
    beat -= me.dt
    if (beat > 0) return
    beat = 0.8
    me.flap(1, 1.1)
    me.gust(1)
    if (realm.calm) return
    for (let i = 0; i < 10; i++) {
      const [px, pz] = outward(me.stray(-10, 10), me.stray(40, 56))
      realm.mist.puff(px, FLOOR + 0.4, pz, me.stray(4, 12) * 0.788, 1, me.stray(4, 12) * -0.616, me.stray(0.9, 2), 0.9)
    }
  }
  let high = 64
  const hover = (lift: number) => {
    high += (FLOOR + 6 + Math.sin(me.clock * 1.4) * 1.4 - high) * damp(lift, me.dt)
    flyer.trusted = true
    me.hover(x, high, z, 0, 0, me.towards(me.car.position.x, me.car.position.z))
    wing()
    me.watch(7)
  }
  yield* hold(me, 2, () => {
    hover(1.7)
    Object.assign(wish, { stand: 0, power: 1.15, flare: 0.6, glow: 1.9, snarl: 1, hunt: 1 })
  })
  me.roar(1, 0.95)
  yield* hold(me, 1.7, (k) => {
    hover(2)
    const loud = Math.sin(clamp(k * 1.1, 0, 1) * Math.PI)
    Object.assign(wish, { stand: 0, power: 1.1, flare: 0.7, glow: 2, snarl: 1, jaw: loud, rear: 0.5 * loud, hunt: 1 })
  })
  const [, deep] = inward(me.car.position.x, me.car.position.z)
  const line = clamp(deep + 13, 34, 55)
  yield* breathe(me, 1.5, (k, out) => {
    const [px, pz] = outward(lerp(-11, 11, k), line)
    out[0] = px
    out[1] = FLOOR + 0.05
    out[2] = pz
  }, () => hover(2), 0.6, false)
  me.tell('breath')
  yield* hold(me, 0.8, () => hover(2))
  flyer.trusted = false
  body.extra.force = false
  return yield* me.vanish()
}

function* dwell(me: Self): Script {
  const { body } = me
  for (;;) {
    const why = yield* sleep(me)
    body.face.wink.fill(0)
    if (why === 'left') return true
    yield* wrath(me, why === 'hit')
    if (me.flight?.far) return yield* hunt(me)
    if (yield* rouse(me)) return true
  }
}

function* rouse(me: Self): Script {
  const { body } = me
  for (;;) {
    let again = 0
    yield* stride(me, DOOR - 6, 8.5, PROWL, () => {
      again += me.dt
      return again > 0.6 && !riding(me) && close(me, 13)
    })
    if (riding(me) || !close(me, 14)) break
    yield* wrath(me, true)
    if (me.flight?.far) return yield* hunt(me)
  }
  if (!visits(me)) {
    yield* bed(me)
    return false
  }
  me.roar(1, 0.94)
  yield* hold(me, 1.7, (k) => {
    const loud = Math.sin(clamp(k * 1.1, 0, 1) * Math.PI)
    Object.assign(body.wish, CLOAK, { cloak: 0.7, spread: 0.3, crouch: 0.35, jaw: loud + answer(me), snarl: 1, glow: 2 })
    body.charge = 0.6 * loud
    me.hum = 0.6 * loud
    me.glare(7)
    me.turn(face(me), 0.7)
    me.stand()
  })
  me.hum = body.charge = 0
  yield* depart(me)
  return true
}

export function* lair(me: Self, home = false): Script {
  if (!visits(me)) return false
  const { body } = me
  if (home) {
    const [x, z] = bedded
    me.floor = stone
    me.begin(x, stone(x, z) + LOW, z, NEST, 1)
    for (const [name, value] of [['lie', 1], ['curl', 0.9], ['lids', 1], ['glow', 0.25], ['crouch', 0], ['perk', -0.3], ['slant', 1], ['squint', 0.5]] as const) body.set(name, value)
    body.plant(stone)
    body.fade = 0
    return yield* dwell(me)
  }
  const [, deep] = inward(me.car.position.x, me.car.position.z)
  if (guest(me) && deep > 14) return yield* surge(me)
  yield* alight(me)
  if (guest(me)) {
    yield* wrath(me, true)
    if (me.flight?.far) return yield* hunt(me)
    if (yield* rouse(me)) return true
  }
  return yield* dwell(me)
}

export function attend(me: Self) {
  fend(me)
  film(me)
}

function fend(me: Self) {
  const { car, body, spot, nose } = me
  const vehicle = (me.realm.joined as any)?.vehicle
  const hull = vehicle?.body
  if (!hull?.setLinvel || vehicle.ride || body.standing < 0.5 || Math.abs(car.position.y - FLOOR) > 5) return
  let dx = car.position.x - spot[0]
  let dz = car.position.z - spot[2]
  let far = Math.hypot(dx, dz) || 1
  if (far > GIRTH) {
    dx = car.position.x - nose[0]
    dz = car.position.z - nose[2]
    far = Math.hypot(dx, dz) || 1
    if (far > GIRTH - CHIN || nose[1] > car.position.y + 3.5) return
  }
  const { x, y, z } = hull.linvel()
  const into = (x * dx + z * dz) / far
  if (into > -0.3) return
  const back = 0.6 - 1.35 * into
  hull.setLinvel({ x: x + (dx / far) * back, y, z: z + (dz / far) * back }, true)
  me.flinched = true
  me.sound('thump', clamp(-into / 8, 0.3, 1), 0.7, 40, car.position.x, car.position.y, car.position.z)
}

function film(me: Self) {
  const rig = me.realm.joined?.rig
  if (!rig?.survey) return
  const { body, car, flight, skull, spot, dt } = me
  const { x, y, z } = car.position
  if (flight) {
    const flying = riding(me)
    if (!flight.far || (!flying && me.pace > 9) || me.bolting) return
    const [, v] = inward(spot[0], spot[2])
    const [px, pz] = outward(0, 50)
    const out = ease(34, 54, v)
    const [ax, ay, az] = [lerp(px, spot[0], out), lerp(FLOOR + 5, spot[1] + 2, out), lerp(pz, spot[2], out)]
    const flat = Math.hypot(ax - x, az - z)
    const low = ease(-0.1, 0.45, (ay - y) / Math.max(12, flat))
    return rig.survey(at(ax, ay, az), lerp(0.5, -2, low), 2.4 * low, dt, flat > 24)
  }
  const [u, v] = inward(x, z)
  if (!me.inside || y < FLOOR - 3 || v > ROOM || v < -24 || Math.abs(u) > 21) return
  const up = ease(0.8, 0.2, body.wish.lie)
  const own = beside(me, skull)
  const share = 0.5 + 0.5 * up
  rig.survey(at(lerp(spot[0], skull[0], share), lerp(FLOOR + 2, skull[1], up), lerp(spot[2], skull[2], share)), lerp(CRANE.high, CRANE.low, up), CRANE.aside * me.lens, dt, up > 0.3 && Math.abs(own) > 1.1)
}

const beside = (me: Self, [x, , z]: ArrayLike<number> & Iterable<number>) => {
  const { position, forward } = me.car
  const own = wrapAngle(Math.atan2(position.x - x, position.z - z) - Math.atan2(-forward.x, -forward.z))
  if (Math.abs(own) > 0.12) me.lens = own > 0 ? -1 : 1
  return own
}

export function gaze(me: Self) {
  const rig = me.realm.joined?.rig
  const { spot, car, dt } = me
  if (!rig?.survey || me.pace > STAGE.slow || me.body.fade > 0.5 || me.gap > STAGE.far + 20 || me.gap < STAGE.close || spot[1] < car.position.y + 12 || visits(me)) return
  beside(me, spot)
  rig.survey(at(spot[0], spot[1] + 3, spot[2]), -1.2, 2.2 * me.lens, dt, me.pace < STAGE.still)
}

const point = { x: 0, y: 0, z: 0 }
const at = (x: number, y: number, z: number) => {
  point.x = x
  point.y = y
  point.z = z
  return point
}

export function vista(me: Self, most = 26) {
  const { soon, realm, car } = me
  const { position: eye } = realm.ctx.camera
  const [u, v] = inward(eye.x, eye.z)
  const far = Math.hypot(u, v - PORCH)
  if (far < STAGE.near || far > STAGE.far || Math.atan2(Math.abs(u), v - PORCH) > STAGE.wide || car.afloat || visits(me)) return false
  const pace = soon.look()
  if (pace > most) return false
  const still = pace < STAGE.still
  const [x, z] = outward(0, PORCH)
  const steep = still ? STAGE.tilt : pace < STAGE.slow ? STAGE.lift : STAGE.rise
  let shut = 0
  for (const t of [0.5, 2.5, 4.5]) {
    soon.at(t)
    const lean = Math.abs(wrapAngle(Math.atan2(soon.x - x, soon.z - z) - soon.yaw))
    if (lean > (still ? 0.9 : 0.55) || (FLOOR + 9 - soon.y - STAGE.eye) / Math.hypot(soon.x - x, soon.z - z) > steep) return false
    if (!soon.open(x, FLOOR + 9, z, 7)) shut++
  }
  return shut < 2
}

export function* launch(me: Self): Script {
  return vista(me) && (yield* emerge(me))
}

export function* landing(me: Self): Script {
  return vista(me, 6) && (yield* alight(me))
}
