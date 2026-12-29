import { TAU, clamp, damp, ease, lerp } from '../../../math.ts'
import type { Script, Self } from '../self.ts'
import { way } from './ground.ts'
import { hold } from './sky.ts'
import { Flyer } from '../../flyer.ts'

const LANES = [5.6, 6.6, 7.6, 8.7]
const UNDER = 4.6
const PEEK = 1.05
const STEP = 0.4
const SLIM = 1.2
const AHEAD = 9.4
const BRINKS = [2.2, 0.4, 3.4]
const HIGH = 8.2
const GAPS = [3.4, 5.6, 7.8, 1.4]
const FLIGHT = 0.5
const GLIDE = 0.4
const POISE = 0.42
const BEAT = 1 / 30
const ROOM = [[0, 0, 0], [0, 1.8, 0], [1.2, 0.6, 0], [-1.2, 0.6, 0], [0, 0.6, 1.2], [0, 0.6, -1.2]] as const
const BESIDE = [[0, 0], [1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]] as const
const SQUARE = { x: 0, z: -330, r: 82 }
const spot = { x: 0, y: 0, z: 0, yaw: 0, free: false, firm: false }

function put(me: Self, front: number, lat: number) {
  const { soon, field } = me
  soon.at(front / Math.max(4, soon.pace))
  const side = lat < 0 ? -1 : 1
  const wide = Math.abs(lat)
  spot.yaw = soon.yaw
  spot.x = soon.x + Math.cos(soon.yaw) * lat
  spot.z = soon.z - Math.sin(soon.yaw) * lat
  spot.y = field.floor(spot.x, spot.z)
  spot.firm = spot.y > 0.3 && Math.abs(spot.y - soon.y + 0.6) < 3.6
  spot.free = spot.firm && wide > LANES[0] - 0.6 && way(me, side, wide, SLIM) === 1
  return spot
}

function entry(me: Self, front: number, lat: number, run: number) {
  const { field } = me.realm
  put(me, front, lat)
  const { x, y, z, yaw } = spot
  const s = Math.sin(yaw)
  const c = Math.cos(yaw)
  for (let on = 0; on <= run; on += 2.4) {
    const px = x - s * on
    const pz = z - c * on
    if (me.field.hits(px, y + HIGH, pz, 2.2, 1.6)) return false
    for (const own of [-4, 4]) if (field.shuts(px + c * own, y + HIGH, pz - s * own)) return false
  }
  return true
}

const line = { vx: 0, vz: 0, lat: 0 }
const picks = Array.from({ length: LANES.length * 2 }, () => ({ side: 0, wide: 0, value: 0 }))
let ghost: Flyer | null = null

function plan(me: Self, flyer: Flyer, front: number, pull: number, vx: number, vz: number, dt: number) {
  const { spot: at } = flyer
  put(me, front, line.lat)
  line.vx += (vx + clamp((spot.x - at[0]) * pull, -9, 9) - line.vx) * damp(6, dt)
  line.vz += (vz + clamp((spot.z - at[2]) * pull, -9, 9) - line.vz) * damp(6, dt)
}

function plummet(me: Self, flyer: Flyer, t: number, now: number, goal: number, plunge: number, vx: number, vz: number, dt: number) {
  const { spot: at } = flyer
  const dive = t - POISE
  if (dive > 0) line.lat += clamp(goal - line.lat, -8 * dt, 8 * dt)
  plan(me, flyer, AHEAD + (dive > 0 ? plunge : 5.6) + now, dive > 0 ? 2.2 : 1.4, vx, vz, dt)
  const rise = dive > 0 ? -5 - dive * 17 : 5.5
  const lead = dive > 0 ? 0.2 : 0.3
  flyer.join(at[0] + line.vx * lead, at[1] + rise * lead, at[2] + line.vz * lead, line.vx, rise, line.vz, flyer.yaw, dt, dive > 0 ? 1.7 : 1.4)
}

function falls(me: Self, flyer: Flyer, goal: number, plunge: number, pace: number, wait: number) {
  const { field } = me.realm
  const { soon } = me
  const { spot: at, velocity } = flyer
  const { vx, vz, lat } = line
  let sure = false
  for (let t = 0; t < 2; t += BEAT) {
    const now = wait + t
    soon.at(now)
    plummet(me, flyer, t, pace * now, goal, plunge, -Math.sin(soon.yaw) * pace, -Math.cos(soon.yaw) * pace, BEAT)
    if (velocity[1] < 0 && at[1] - field.floor(at[0], at[2]) < 1.3) {
      put(me, AHEAD + plunge + pace * now, line.lat)
      const low = field.floor(at[0], at[2]) + 0.6
      sure = spot.free && BESIDE.every(([ox, oz]) => !field.shuts(at[0] + velocity[0] * 0.09 + ox, low, at[2] + velocity[2] * 0.09 + oz))
      break
    }
    if (ROOM.some(([ox, oy, oz]) => field.shuts(at[0] + ox, at[1] + oy, at[2] + oz))) break
  }
  Object.assign(line, { vx, vz, lat })
  return sure
}

function share(me: Self, side: number, wide: number, from: number, many: number) {
  let free = 0
  for (let i = 0; i < many; i++) {
    put(me, from + i * STEP * me.soon.pace, side * wide)
    if (!spot.firm) return 0
    if (spot.free) free++
  }
  return free / many
}

function lane(me: Self, side: number, from: number, many: number, near: number) {
  let best = 0
  let most = 0
  for (const wide of LANES) {
    const value = share(me, side, wide, from, many) - Math.abs(wide - near) * 0.07
    if (value <= most) continue
    most = value
    best = wide
  }
  return { wide: best, open: most }
}

const WHITE = -240
const paved = (x: number, z: number, r: number) => Math.hypot(x - SQUARE.x, z - SQUARE.z) < r

function whump(me: Self, x: number, y: number, z: number, vx: number, vz: number, power: number) {
  const { mist } = me.realm
  const many = me.realm.calm ? 9 : 20
  for (let i = 0; i < many; i++) {
    const turn = (i / many) * TAU + me.dice(-0.2, 0.2)
    const out = me.dice(1.6, 5.4) * power
    const c = Math.cos(turn)
    const s = Math.sin(turn)
    mist.puff(x + c * 1.1, y + 0.4, z + s * 1.1, c * out + vx * 0.35, me.dice(2, 7.5) * power, s * out + vz * 0.35, me.dice(0.6, 1.25) * power, me.dice(0.7, 1.2))
    if (i % 2) mist.drop(x + c, y + 0.6, z + s, c * out * 1.5 + vx * 0.4, me.dice(5, 9.5) * power, s * out * 1.5 + vz * 0.4, me.dice(0.2, 0.36), 1.2)
  }
  mist.ring(x, y + 0.15, z, 1, 6.5 * power, 0.8)
}

export function* burrow(me: Self): Script {
  const { body, car, soon, realm, volt } = me
  const { flyer, wish } = body
  const { mist } = realm
  if ((realm.ctx.climate.weights.natal ?? 0) < 0.5 || car.afloat || car.airborne) return false
  const { position } = car
  if (position.z > WHITE || paved(position.x, position.z, SQUARE.r)) return false
  const pace = soon.look()
  if (pace > 26 || pace < 5) return false
  const first = me.random() < 0.5 ? 1 : -1
  let many = 0
  for (const way of [first, -first]) for (const lateral of LANES) {
    const value = share(me, way, lateral, AHEAD + pace * 1.7, 13) - Math.abs(lateral - 7.6) * 0.05
    if (value <= 0.32) continue
    let at = many++
    for (; at > 0 && picks[at - 1].value < value; at--) Object.assign(picks[at], picks[at - 1])
    Object.assign(picks[at], { side: way, wide: lateral, value })
  }
  const shade = (ghost ??= new Flyer(realm.field, flyer.agility))
  const front = AHEAD + pace * 0.95 + 6
  const chosen = { side: 0, wide: 0, start: 0, plunge: 0 }
  let left = 12
  for (let i = 0; i < many && left > 0 && chosen.side === 0; i++) {
    const { side, wide } = picks[i]
    if ([3, 5.2].some((later) => (put(me, AHEAD + pace * later, side * wide), paved(spot.x, spot.z, SQUARE.r - 8) || spot.z > WHITE))) continue
    for (const from of BRINKS) {
      if (chosen.side !== 0 || !entry(me, front, side * from, pace * GLIDE + 3)) continue
      for (const plunge of GAPS) {
        if (left-- <= 0) break
        put(me, front, side * from)
        const vx = -Math.sin(spot.yaw) * pace
        const vz = -Math.cos(spot.yaw) * pace
        shade.place(spot.x + vx * GLIDE, spot.y + HIGH, spot.z + vz * GLIDE, spot.yaw)
        shade.velocity.set([vx, 0, vz])
        Object.assign(line, { vx, vz, lat: side * from })
        if (!falls(me, shade, side * wide, plunge, pace, FLIGHT + GLIDE)) continue
        Object.assign(chosen, { side, wide, start: side * from, plunge })
        break
      }
    }
  }
  if (chosen.side === 0) return false
  let { side, wide, plunge } = chosen
  const { start } = chosen
  put(me, front, start)
  const { x, z, yaw } = spot
  const high = spot.y + HIGH
  if (!me.sightly(x, high, z)) return false
  me.enter('burrow')
  yield* me.arrive(x, high, z, yaw, { standing: 0, speed: Math.max(4, pace), floor: (px, pz) => me.earth(px, pz) })
  me.floor = me.earth
  const { spot: at } = flyer
  Object.assign(line, { vx: car.velocity.x, vz: car.velocity.z, lat: start })
  const now = soon.look()
  const sure = [wide, ...LANES].some((lateral) => [plunge, ...GAPS].some((gap) => {
    shade.place(at[0], at[1], at[2], flyer.yaw)
    shade.velocity.set(flyer.velocity)
    wide = lateral
    plunge = gap
    return falls(me, shade, side * lateral, gap, now, 0)
  }))
  if (!sure) {
    yield* me.away()
    return true
  }
  me.sound('call', 0.9, 1.2, 34)
  flyer.trusted = true
  yield* hold(me, 1.9, (_, t) => {
    soon.look()
    plummet(me, flyer, t, 0, side * wide, plunge, car.velocity.x, car.velocity.z, me.dt)
    if (t < POISE) {
      Object.assign(wish, { power: 0.6, flare: 0.6, stars: 1.2, grin: 1, pupil: 1, perk: 1 - t / POISE })
      me.watch(8)
      return
    }
    body.twirl = 0
    body.spin = (side * TAU * ease(0, 0.62, t - POISE)) % TAU
    Object.assign(wish, { power: 0, flare: 0, tuck: 1, perk: -0.8, crouch: 0.4, pupil: 0.4, hunt: 0.5 })
    body.look(at[0] + line.vx, at[1] - 9, at[2] + line.vz, me.dt, 9)
    return at[1] < me.earth(at[0], at[2]) + 1.3
  })
  flyer.trusted = false
  let { vx, vz, lat } = line
  let deep = 0.4
  const floor = (px: number, pz: number) => me.earth(px, pz) - deep
  const skyward = () => !me.field.hits(at[0] + vx * 0.45, me.earth(at[0], at[2]) + 6, at[2] + vz * 0.45, 3, 4)
  const steer = (front: number, pull: number) => {
    soon.look()
    put(me, front, lat)
    const wx = car.velocity.x + clamp((spot.x - at[0]) * pull, -9, 9)
    const wz = car.velocity.z + clamp((spot.z - at[2]) * pull, -9, 9)
    vx += (wx - vx) * damp(6, me.dt)
    vz += (wz - vz) * damp(6, me.dt)
  }
  body.spin = 0
  whump(me, at[0], me.earth(at[0], at[2]), at[2], vx, vz, 1)
  me.sound('splash', 1, 0.55, 44)
  me.thud(0.8)
  me.guarded = false
  deep = Math.max(0.4, me.earth(at[0], at[2]) + 1 - at[1])
  let hidden = 0.4
  let crowded = false
  let puff = 0
  let probe = 0
  let bold = 0
  let crossed = false
  let turned = me.dice(2.3, 3)
  let shown = 0
  const long = me.dice(6.2, 7.6)
  let risen = false
  let leaving = false
  yield* hold(me, 10, (_, t) => {
    const closing = ((car.velocity.x - vx) * (at[0] - car.position.x) + (car.velocity.z - vz) * (at[2] - car.position.z)) / Math.max(1, me.gap)
    crowded = me.gap - Math.max(0, closing) * 0.45 < 5.2
    if (crowded || me.pace > 27 || me.pace < 3 || (t > 1.2 && (at[2] > WHITE + 2 || paved(at[0], at[2], SQUARE.r - 14)))) return true
    const front = AHEAD + 1.6 * ease(1.6, 0, t) + Math.sin(t * 0.9) * 1.5
    probe -= me.dt
    if (probe < 0) {
      probe = 0.3
      soon.look()
      put(me, front + me.pace * 1.7, lat)
      leaving ||= t > 1 && (spot.z > WHITE || paved(spot.x, spot.z, SQUARE.r - 8))
      if (!crossed && t > turned) {
        const over = lane(me, -side, front + 3 + me.pace * 1.1, 6, 7.6)
        if (over.open > 0.6) {
          side = -side
          wide = over.wide
          crossed = true
          hidden = 0.3
        } else turned = t + 1
      } else if (t > 0.4) {
        const next = lane(me, side, front + 1, 5, Math.abs(lat))
        if (next.open > 0.3) wide = next.wide
      }
    }
    const across = side * wide - lat
    const rush = Math.abs(across) > 6 ? 11 : 4
    lat += clamp(across, -rush * me.dt, rush * me.dt)
    steer(front, 1.8)
    const push = Math.max(0, 8 - me.gap) * 2
    vx += ((at[0] - car.position.x) / me.gap) * push * me.dt * 6
    vz += ((at[2] - car.position.z) / me.gap) * push * me.dt * 6
    at[0] += vx * me.dt
    at[2] += vz * me.dt
    flyer.velocity[0] = vx
    flyer.velocity[1] = 0
    flyer.velocity[2] = vz
    flyer.speed = Math.hypot(vx, vz)
    if (flyer.speed > 1.5) me.turn(Math.atan2(-vx, -vz), 3.4)
    soon.look()
    put(me, front + flyer.speed * 0.3, lat)
    const clear = spot.free
    put(me, front, lat)
    hidden = clear && spot.free ? hidden - me.dt : Math.max(hidden, 0.1)
    const goal = hidden > 0 ? UNDER : PEEK + Math.sin(t * 3.1) * 0.22
    deep += clamp(goal - deep, -10 * me.dt, 14 * me.dt)
    const up = 1 - ease(PEEK + 0.4, 3.4, deep)
    if (up > 0.5) shown += me.dt
    if (up > 0.5 && bold <= 0) {
      bold = 4
      body.flicker(0.9)
      me.sound('purr', 0.9, me.dice(1.1, 1.35), 30)
    }
    bold -= up > 0.5 ? me.dt : me.dt * 4
    body.plant(floor)
    body.walk(me.dt, floor)
    Object.assign(wish, { stand: 1, lie: 1, wag: 1, perk: up > 0.3 ? 1 : -0.6, pupil: 1, grin: 1, brow: 0.8, glow: up, stars: 0.6, tilt: Math.sin(t * 2.2) * 0.25 * up, jaw: 0.15 * up })
    me.watch(7)
    puff -= me.dt * (0.4 + flyer.speed * 0.09)
    if (puff > 0) return
    puff = 0.07
    const s = Math.sin(flyer.yaw)
    const c = Math.cos(flyer.yaw)
    const sway = me.dice(-1, 1)
    const nose = up > 0.4 ? 1.9 : 0.4
    const px = at[0] - s * nose + c * sway
    const pz = at[2] - c * nose - s * sway
    const y = me.earth(px, pz)
    mist.puff(px, y + 0.1, pz, vx * 0.4 + c * sway * 2.6, me.dice(1.2, 2.8), vz * 0.4 - s * sway * 2.6, lerp(0.95, 0.6, up), 0.8)
    if (up > 0.4) mist.drop(px, y + 0.3, pz, vx * 0.5 + c * sway * 4, me.dice(2.4, 4.6), vz * 0.5 - s * sway * 4, 0.22, 0.8)
    risen = (leaving || t > (shown > 3 ? long * 0.5 : long)) && deep < 2 && skyward()
    return risen
  })
  if (crowded || !risen) {
    if (shown > 1.2) me.tell('snow')
    yield* me.vanish()
    return true
  }
  const ground = me.earth(at[0], at[2])
  whump(me, at[0], ground, at[2], vx, vz, 1.15)
  me.sound('splash', 1, 0.7, 44)
  me.sound('call', 1, 1.25, 50)
  body.spring(-9)
  flyer.release()
  soon.look()
  put(me, AHEAD, lat)
  const inward = -Math.sign(lat) * 5.5
  vx += Math.cos(spot.yaw) * inward
  vz -= Math.sin(spot.yaw) * inward
  const yawed = Math.hypot(vx, vz) > 2 ? Math.atan2(-vx, -vz) : flyer.yaw
  at[1] = Math.max(at[1], ground - 0.4)
  let spill = 0
  yield* hold(me, 1.25, (_, t) => {
    if (t > 0.35 && me.doomed) return true
    const lift = 15.5 - t * 12
    flyer.trusted = t < 0.5
    flyer.join(at[0] + vx * 0.25, at[1] + lift * 0.25, at[2] + vz * 0.25, vx, lift, vz, yawed, me.dt, 1.7)
    Object.assign(wish, { stand: 0, lie: 0, power: t < 0.7 ? 1.2 : 0.7, flare: ease(0.35, 0.8, t) * 0.7, stars: 1.4, grin: 1, jaw: 0.6 * ease(0.2, 0.5, t), perk: 1, pupil: 1 })
    if (t > 0.3) me.watch(8)
    spill -= me.dt
    if (spill > 0) return
    spill = 0.04
    const out = me.dice(-5, 5)
    mist.drop(at[0] + Math.cos(yawed) * out, at[1] + 0.4, at[2] - Math.sin(yawed) * out, vx * 0.6 + me.dice(-2, 2), me.dice(0, 3), vz * 0.6 + me.dice(-2, 2), me.dice(0.18, 0.34), 1.1)
    if (out > 1) mist.puff(at[0] + Math.cos(yawed) * out * 0.5, at[1], at[2] - Math.sin(yawed) * out * 0.5, vx * 0.5, me.dice(-1, 1), vz * 0.5, 0.45, 0.6)
  })
  flyer.trusted = false
  me.roll()
  volt.shower(at[0], at[1], at[2], 14, 9, 0.15)
  me.tell('snow')
  yield* me.away()
  return true
}
