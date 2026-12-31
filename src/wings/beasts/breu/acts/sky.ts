import { TAU, bend, clamp, damp, ease, lerp, wrapAngle } from '../../../math.ts'
import { uOrbDirection, uSunDirection } from '../../../../core/uniforms.ts'
import { M, V, type Script, type Self } from '../self.ts'
import { breathe } from './breath.ts'

const EYE = 2.8
const BACK = 7.4
const OVER = 3 + 11.6 * M
const GIRTH = 8 * M
const DEPTH = 3.6 * M
const ROUND = 16
const BRISK = 42
export const STEEP = 6.5
const SLIM = 4.4 * M
const EXIT = 40
const LIFTS = 12
const HOP = 0.34

interface Line {
  along: number
  lat: number
  high: number
}

export function* hold(me: Self, seconds: number, each: (k: number, t: number) => unknown): Script {
  for (let t = 0; t < seconds; t += me.dt) {
    const over = each(t / seconds, t)
    yield
    if (over) return true
  }
  return false
}

export function wash(me: Self) {
  const { realm, car, field, ux, uz, spot, side } = me
  const { mist, calm, joined } = realm
  const { position, velocity } = car
  const wet = car.afloat
  const floor = field.floor(position.x, position.z)
  const count = calm ? 8 : 22
  for (let i = 0; i < count; i++) {
    const own = i % 2 ? 1 : -1
    const along = (i / count) * (8 + 18 * M) - 3
    const wide = 2.8 + (i % 4) * (0.5 + 1.3 * M)
    const x = position.x + ux * along - uz * own * wide + velocity.x * 0.15
    const z = position.z + uz * along + ux * own * wide + velocity.z * 0.15
    mist.puff(x, floor + 0.2, z, velocity.x * 0.9 - uz * own * 7 + ux * 8, 1, velocity.z * 0.9 + ux * own * 7 + uz * 8, 0.5 + me.scatter() * (0.4 + 0.6 * M), 0.7 + me.scatter() * 0.45, i * 0.012)
    if (wet && i % 2) mist.drop(x, 0.4, z, velocity.x + ux * 4, 3.4, velocity.z + uz * 4, 0.3, 0.9)
    if (i % 3 === 0) mist.dust(x, position.y + 2 + me.scatter() * 3, z, velocity.x * 0.8 + ux * 6, -0.6, velocity.z * 0.8 + uz * 6, 0.13, 1.8)
  }
  me.gust(1.2)
  me.sound('thump', 1, 0.3, 60)
  me.flap()
  if (!calm) joined?.rig.kick(0.35 + 0.45 * M)
  joined?.physics?.dynamics?.blast({ x: position.x + ux * 4, y: position.y, z: position.z + uz * 4 }, 5 + 7 * M, 1.6)
  const vehicle = (joined as any)?.vehicle
  const hull = vehicle?.body
  if (hull && !vehicle.ride && !(joined as any).paused) {
    const v = hull.angvel()
    const rock = 0.7 + 0.7 * M
    hull.setAngvel({ x: v.x + ux * side * rock, y: v.y + side * 0.14, z: v.z + uz * side * rock }, true)
  }
  me.alert(spot[0] + ux * 10, spot[2] + uz * 10, 12, 1.8)
  me.tell('pass', spot[0], spot[1], spot[2])
}

const ahead = { x: 0, z: 0, yaw: 0 }

function onward(me: Self, along: number, lat: number) {
  const { car, soon } = me
  const { position } = car
  if (me.pace < 4 || car.afloat) {
    ahead.yaw = Math.atan2(-me.ux, -me.uz)
    ahead.x = position.x + me.ux * along - me.uz * lat
    ahead.z = position.z + me.uz * along + me.ux * lat
    return ahead
  }
  soon.at(0)
  const keep = 1 - clamp(Math.abs(along) / 36, 0, 1)
  const ox = (position.x - soon.x) * keep
  const oz = (position.z - soon.z) * keep
  soon.at(along / me.pace)
  ahead.x = soon.x + ox + Math.cos(soon.yaw) * lat
  ahead.z = soon.z + oz - Math.sin(soon.yaw) * lat
  ahead.yaw = soon.yaw
  return ahead
}

export function* convoy(me: Self, seconds: number, line: (t: number, at: Line) => void, pose: (t: number, k: number) => unknown, girth = GIRTH): Script {
  const { body, car, field, soon } = me
  const { flyer } = body
  const { spot, velocity: own } = flyer
  const { position } = car
  const at: Line = { along: 0, lat: 0, high: 0 }
  let crest = spot[1]
  let probe = 0
  let shut = false
  line(0, at)
  soon.look()
  onward(me, at.along, at.lat)
  let gx = ahead.x
  let gz = ahead.z
  yield* hold(me, seconds, (k, t) => {
    line(t, at)
    soon.look()
    probe = (probe + 13 * M + 1.7) % (62 * M)
    let need = field.lowest(spot[0] + own[0] * 0.25, spot[2] + own[2] * 0.25, girth, DEPTH)
    onward(me, at.along + 4 * M + probe, at.lat)
    need = Math.max(need, field.lowest(ahead.x, ahead.z, girth, DEPTH))
    const { x, z } = onward(me, at.along, at.lat)
    const vx = clamp((x - gx) / me.dt, -80, 80)
    const vz = clamp((z - gz) / me.dt, -80, 80)
    gx = x
    gz = z
    crest = Math.max(crest - 17 * V * me.dt, need, position.y + at.high + Math.max(0, 14 * M - me.gap) * 1.4)
    if (need > spot[1] + 30 * M + 6 || (k > 0.05 && me.doomed)) shut = true
    flyer.haste = 1.7
    flyer.trusted = true
    flyer.join(x, crest, z, vx, clamp((crest - spot[1]) * 1.8, -18 * V, 18 * V), vz, Math.atan2(-vx, -vz), me.dt, 0.9)
    return pose(t, k) || shut
  })
  flyer.haste = 1
  flyer.trusted = false
  return !shut
}

const under = (me: Self, from: number, to: number, lat: number, girth: number, limit: number) => {
  const { field, car } = me
  let top = 0
  for (let along = from; along <= to; along += 9) {
    const { x, z } = onward(me, along, lat)
    const need = field.lowest(x, z, girth, DEPTH) - car.position.y
    if (need > limit) return -1
    top = Math.max(top, need)
  }
  return top
}

const behind = (me: Self, back: number, lat: number, high: number, girth = 9 * M) => {
  const { car, field, realm, body } = me
  const { flyer } = body
  me.soon.look()
  const { x, z, yaw } = onward(me, -back, lat)
  const y = field.lowest(x, z, girth, 4 * M, car.position.y + high)
  if (y > car.position.y + high + 9 * M || !realm.hidden(x, y, z, 19 * M)) return false
  flyer.place(x, y, z, yaw, -0.12)
  flyer.speed = me.pace + 26 * V
  flyer.velocity[0] = -Math.sin(yaw) * flyer.speed
  flyer.velocity[1] = -2
  flyer.velocity[2] = -Math.cos(yaw) * flyer.speed
  body.settle(0)
  body.fade = 0
  return true
}

export function* omen(me: Self, time = 1.3): Script {
  const { body, car, realm, field, soon } = me
  const { flyer, wish } = body
  const { position, velocity } = car
  const sun = uSunDirection.value
  const lit = realm.ctx.climate.night < 0.45 && realm.dark < 0.4 && sun.y > 0.32 && !car.afloat
  const ground = me.earth(position.x, position.z)
  const back = 44 * M + 12
  const pace = (back + 74 * M + 22) / time
  const free = (up: number) => {
    for (let t = 0; t <= time; t += 0.06) {
      const { x, z, yaw } = soon.at(t)
      const d = pace * t - back
      if (field.hits(x - Math.sin(yaw) * d + (sun.x * up) / sun.y, ground + up, z - Math.cos(yaw) * d + (sun.z * up) / sun.y, GIRTH, DEPTH)) return false
    }
    return true
  }
  soon.look()
  let high = 34 * M + 8
  while (lit && high <= 60 * M + 20 && !free(high)) high += 4
  me.parting = true
  me.alert(position.x + me.ux * 12, position.z + me.uz * 12, 16, 1.7)
  me.sound('soft', 1, 0.3, 90)
  if (!lit || high > 60 * M + 20) {
    yield* hold(me, time * 0.6, (k) => me.gust(0.4 + 0.8 * k))
    me.parting = false
    return true
  }
  const lean = high / sun.y
  let along = -back
  const at = (out: number[]) => {
    out[0] = position.x + me.ux * along + sun.x * lean
    out[1] = ground + high
    out[2] = position.z + me.uz * along + sun.z * lean
  }
  const goal = [0, 0, 0]
  at(goal)
  const face = Math.atan2(-me.ux, -me.uz)
  flyer.place(goal[0], goal[1], goal[2], face)
  flyer.velocity[0] = me.ux * pace + velocity.x
  flyer.velocity[2] = me.uz * pace + velocity.z
  body.settle(0)
  body.fade = 0
  body.extra.force = true
  let beat = 0.2
  yield* hold(me, time, (k) => {
    along += pace * me.dt
    at(goal)
    flyer.trusted = true
    flyer.join(goal[0], goal[1], goal[2], me.ux * pace + velocity.x, 0, me.uz * pace + velocity.z, face, me.dt, 1.4)
    Object.assign(wish, { power: 0.15, glow: 1.4 })
    body.ahead(me.dt)
    if (k > 0.2) me.gust(1.1 - k * 0.5)
    beat -= me.dt
    if (beat > 0) return
    beat = 0.55
    me.sound('soft', 1, 0.3, 90, position.x, position.y + 8, position.z)
  })
  flyer.trusted = false
  flyer.release()
  body.extra.force = me.parting = false
  return true
}

export function* pass(me: Self): Script {
  const { soon, car, body } = me
  const { wish } = body
  const pace = soon.look()
  if (pace > 30) return false
  const bend = soon.at(1).yaw
  if (Math.abs(wrapAngle(soon.at(4.4).yaw - bend)) > 0.6) return false
  const over = under(me, -50 * M, pace * 2.6 + 4, 0, SLIM, 18 * M + 4)
  if (over < 0 || under(me, pace * 2.8 + 20 * M, pace * 4.4 + 44 * M + 8, 0, SLIM, 13 * M + 4) < 0) return false
  const top = Math.max(OVER, over)
  const side = me.random() < 0.5 ? 1 : -1
  const back = 62 * M + 14
  if (!behind(me, back, side * 7 * M, top + 6 * M, SLIM)) return false
  me.enter('pass')
  me.grand = true
  me.side = side
  body.extra.force = true
  me.alert(car.position.x + me.ux * 12, car.position.z + me.uz * 12, 12, 2.4)
  const coming = 2.15
  const ahead = 48 * M + 12
  let washed = false
  let loud = false
  let beat = 0
  yield* convoy(me, 6.6, (t, at) => {
    const k = clamp((t - coming) / 2.6, 0, 1)
    at.along = t < coming ? -back * (1 - t / coming) ** 1.15 : ahead * (1 - (1 - k) ** 2)
    at.lat = side * lerp(7, 2.4, ease(0, coming, t)) * M + side * 9 * M * ease(0.2, 1, k)
    at.high = lerp(top, 9 * M + 3, ease(0.1, 0.7, k))
  }, (t) => {
    beat -= me.dt
    if (beat < 0 && t < coming) {
      beat = 0.62
      me.flap(1, 0.9 + t * 0.06)
      me.gust(0.5 + 0.3 * t)
    }
    if (!washed && t > coming - 0.08) {
      washed = true
      wash(me)
    }
    const turned = ease(3.4, 4.1, t)
    Object.assign(wish, { power: t < 1.4 ? 0.8 : t < 3 ? 0.15 : 1, hunt: 0.8, perk: -0.6, glow: 1 + turned, snarl: turned, jaw: loud ? Math.sin(clamp((t - 3.7) / 1.3, 0, 1) * Math.PI) : 0 })
    if (!loud && t > 3.7) {
      loud = true
      me.roar(0.95)
    }
    if (turned > 0.05 || t < 1.6) me.watch(5, 0.9)
    else body.ahead(me.dt)
    me.brush()
  }, SLIM)
  body.extra.force = false
  return yield* me.away(1.4)
}

export function* leap(me: Self, seconds = 0.8): Script {
  const { body } = me
  const { flyer, wish } = body
  const { spot } = flyer
  if (body.standing > 0.5) {
    yield* hold(me, 0.24, () => {
      Object.assign(wish, { stand: 1, crouch: 1.35, spread: 1, glow: 1.6, snarl: 0.6 })
      me.glare()
      me.stand()
    })
    body.spring(-9)
    me.flap(1, 1.1)
    me.stamp(spot[0], me.floor(spot[0], spot[2]), spot[2], 0.5, me.floor === me.earth)
  }
  flyer.release()
  const s = Math.sin(flyer.yaw)
  const c = Math.cos(flyer.yaw)
  yield* hold(me, seconds, (_, t) => {
    const out = (6 + t * 14) * V
    const lift = (15 - t * 6) * V
    flyer.join(spot[0] - s * out * 0.4, spot[1] + lift * 0.4, spot[2] - c * out * 0.4, -s * out, lift, -c * out, flyer.yaw, me.dt, 1.3)
    Object.assign(wish, { stand: 0, power: 1.2, glow: 1.4, snarl: 0.4 })
    me.watch(6)
  })
  return true
}

export function* overhead(me: Self): Script {
  const { body, car, realm, field } = me
  const { flyer, wish } = body
  const { spot } = flyer
  const { position, velocity } = car
  const { position: eye } = realm.ctx.camera
  me.guarded = false
  me.parting = true
  me.side = me.random() < 0.5 ? 1 : -1
  const lat = me.side * 2.6 * M
  const rush = 20 + 8 * V
  const wait = body.standing > 0.5 ? HOP : 0
  let lift = 0
  const top = () => Math.max(position.y + OVER, eye.y + 10 + 1.6 * M) + lift
  const aim = () => {
    const dx = position.x - spot[0]
    const dz = position.z - spot[2]
    const far = Math.hypot(dx, dz) || 1
    const time = clamp(far / (17 + 13 * V), 0.9, 7.5)
    return { time, hx: dx / far, hz: dz / far, least: spot[1] - STEEP * time * time }
  }
  const open = () => {
    const { time, hx, hz, least } = aim()
    const late = wait + time
    const goal = [position.x + velocity.x * late - hz * lat, Math.max(top(), least), position.z + velocity.z * late + hx * lat]
    const leave = wait ? [0, 11 * V, 0] : flyer.velocity
    const reach = [hx * rush, 2, hz * rush]
    for (let t = 0.2; t < time + 0.5; t += 0.07) {
      const [x, y, z] = goal.map((to, i) => bend(Math.min(1, t / time), spot[i], to, leave[i] * time, reach[i] * time) + reach[i] * Math.max(0, t - time))
      if (Math.hypot(x - spot[0], z - spot[2]) > 4 && field.hits(x, y, z, 3 * M, 2.4 * M)) return false
    }
    return true
  }
  while (lift <= LIFTS && !open()) lift += 3
  if (lift > LIFTS) return yield* me.vanish()
  if (wait) {
    me.sound('charge', 0.5, 0.7, 60)
    yield* hold(me, HOP, (k) => {
      Object.assign(wish, { stand: 1, crouch: 1.35 * ease(0, 0.6, k), spread: 1, glow: 1.8, snarl: 0.7, jaw: 0.2 })
      me.glare()
      me.stand()
    })
    me.stamp(spot[0], me.floor(spot[0], spot[2]), spot[2], 0.55, me.floor === me.earth)
    body.spring(-10)
    flyer.velocity[1] = 11 * V
  }
  flyer.release()
  body.extra.force = true
  me.flap(1, 1.1)
  me.gust(1)
  const { time, hx, hz, least } = aim()
  let washed = false
  let beat = 0
  for (let left = time; left > 0; left -= me.dt * clamp((BRISK * left) / Math.hypot(position.x + velocity.x * left - spot[0], position.z + velocity.z * left - spot[2]), 0.4, 1)) {
    const soon = spot[1] + flyer.velocity[1] * 0.4
    if (lift < LIFTS && field.lowest(spot[0] + flyer.velocity[0] * 0.4, spot[2] + flyer.velocity[2] * 0.4, 3 * M, 2.4 * M, soon) > soon) lift += 18 * me.dt
    const high = Math.max(top(), least)
    flyer.swoop(position.x + velocity.x * left - hz * lat, high, position.z + velocity.z * left + hx * lat, hx * rush, 2, hz * rush, left, me.dt, 64)
    beat -= me.dt
    if (beat < 0 && left > 0.4) {
      beat = 0.7
      me.flap(1)
    }
    Object.assign(wish, { stand: 0, power: left > 0.6 ? 1.15 : 0.15, hunt: 0.7, glow: 1.8, snarl: 0.6, jaw: 0.25 })
    me.watch(6, ease(0, 0.4, left))
    if (left < 0.2 && !washed) {
      washed = true
      wash(me)
    }
    yield
  }
  if (!washed) wash(me)
  yield* hold(me, 0.16, () => {
    flyer.join(spot[0] + hx * rush * me.dt, spot[1], spot[2] + hz * rush * me.dt, hx * rush, 3, hz * rush, flyer.yaw, me.dt, 1)
    Object.assign(wish, { power: 0.6, glow: 1.8, snarl: 0.6 })
  })
  yield* me.vanish()
  body.extra.force = false
  const { position: lens } = realm.ctx.camera
  const wide = realm.calm ? 6 : 22
  for (let i = 0; i < wide; i++) me.volt.spark(lens.x + hx * 6 + me.stray(-7, 7), lens.y + me.stray(2, 7), lens.z + hz * 6 + me.stray(-7, 7), -hx * me.stray(9, 20), me.stray(-1, 4), -hz * me.stray(9, 20), 0.05 + 0.05 * me.scatter(), me.stray(0.5, 1))
  me.flash(lens.x + hx * 4, lens.y + 7, lens.z + hz * 4, 0.8)
  return true
}

export function* race(me: Self): Script {
  const { body, car, soon } = me
  const { flyer, wish } = body
  const { spot } = flyer
  const pace = soon.look()
  let side = me.random() < 0.5 ? 1 : -1
  const free = (own: number, girth: number) => under(me, -18 * M, front + pace * 3, own, girth, 11 * M + 4) >= 0
  const wide = 15 * M + 3
  const front = 31 * M + 9
  let slim = false
  if (body.fade >= 1) {
    if (pace < 7 || pace > 32) return false
    if (!free(side * wide, GIRTH) && !free((side = -side) * wide, GIRTH)) {
      slim = true
      if (!free(0, SLIM)) return false
    }
    if (!behind(me, 46 * M + 14, slim ? side * 5 * M : side * (wide + 2 * M), 12 * M + 3, slim ? SLIM : 9 * M)) return false
  } else {
    side = Math.sign((spot[2] - car.position.z) * me.ux - (spot[0] - car.position.x) * me.uz) || 1
    if (pace > 5) slim = !free(side * wide, GIRTH)
    if (pace > 5 && slim && !free(0, SLIM)) return yield* me.vanish()
    if (body.standing > 0.5) yield* leap(me)
  }
  me.enter('race')
  me.grand = true
  body.extra.force = true
  let along = (spot[0] - car.position.x) * me.ux + (spot[2] - car.position.z) * me.uz
  let lat = (spot[2] - car.position.z) * me.ux - (spot[0] - car.position.x) * me.uz
  let beat = 0
  let roared = false
  let cut = -1
  yield* convoy(me, 10, (t, at) => {
    const gap = front + (cut >= 0 ? 10 * M : 0) - along
    along += clamp(gap * 1.6, -9, 13 + 15 * V) * me.dt
    if (cut < 0 && t > 4 && along > front * 0.86) cut = t
    const want = slim ? side * 2.4 * M * Math.sin(t * 1.1) : cut < 0 ? side * wide : -side * (13 * M + 2)
    lat += clamp((want - lat) * 1.5, -17 * V, 17 * V) * me.dt
    at.along = along
    at.lat = lat
    at.high = (slim ? 8 : 6.5) * M + 2.2 + (cut < 0 ? 0 : 2 * M) + (slim && along < 16 * M ? 6 * M : 0)
  }, (t) => {
    beat -= me.dt
    if (beat < 0) {
      beat = 0.9
      me.flap(0.8)
    }
    const eyed = ease(1.8, 2.4, t) * (1 - ease(4.6, 5.2, t))
    if (!roared && t > 2.9 && along > 0) {
      roared = true
      me.roar(0.9)
    }
    body.bank = cut < 0 ? 0 : side * 0.5 * Math.sin(clamp((t - cut) / 1.6, 0, 1) * Math.PI)
    Object.assign(wish, { power: 0.95, hunt: 1, glow: 1.4, snarl: 0.5 + 0.5 * eyed, jaw: roared ? Math.sin(clamp((t - 2.9) / 1.4, 0, 1) * Math.PI) : 0.05 })
    if (eyed > 0.1) me.watch(6)
    else body.ahead(me.dt)
    if (slim) me.brush()
    return (cut >= 0 && t > cut + 2.1) || me.pace < 2.5
  }, slim ? SLIM : GIRTH)
  body.bank = 0
  body.extra.force = false
  me.tell('race')
  return yield* me.vanish()
}

export function* sweep(me: Self, pour = false): Script {
  const { soon, field, body, car, realm, spot } = me
  const { flyer, wish } = body
  const { mist } = realm
  const pace = soon.look()
  if (pace > 34) return false
  const speed = 9 + 18 * V
  const half = 58 * M + 6
  const lead = half / speed
  const time = lead + 0.3
  let found = false
  let wet = false
  let cx = 0
  let cz = 0
  let top = 0
  let dx = 0
  let dz = 0
  let nx = 0
  let nz = 0
  let first = 0
  let last = 0
  const at = [0, 0, 0]
  const mark = (k: number) => {
    const d = lerp(-0.42, 0.44, k) * half + 12 * M
    at[0] = cx + dx * d + nx * 11 * M
    at[2] = cz + dz * d + nz * 11 * M
    at[1] = field.floor(at[0], at[2])
    return at
  }
  for (let i = 0; i < 12 && !found; i++) {
    const side = i % 4 < 2 ? 1 : -1
    const far = me.dice(34, 78) * M + 10
    soon.at(time)
    const { x: ox, y: level, z: oz, yaw } = soon
    const ex = ox + Math.sin(yaw) * BACK
    const ez = oz + Math.cos(yaw) * BACK
    if (pace > 3 && i % 2) {
      soon.at(time + far / pace)
      cx = soon.x
      cz = soon.z
    } else {
      const own = yaw + me.dice(-0.18, 0.18)
      cx = ex - Math.sin(own) * (far + BACK)
      cz = ez - Math.cos(own) * (far + BACK)
    }
    const line = Math.atan2(ex - cx, ez - cz)
    const away = Math.hypot(ex - cx, ez - cz)
    if (Math.abs(wrapAngle(line - yaw)) > 0.34 || away < 30 * M + 10) continue
    const tilt = me.dice(-0.32, 0.32)
    dx = Math.cos(line + tilt) * side
    dz = -Math.sin(line + tilt) * side
    nx = Math.sin(line)
    nz = Math.cos(line)
    wet = field.floor(cx, cz) < 0.05
    top = level + (wet ? me.dice(6.5, 10) : me.dice(10, 16)) * M + 1.6
    const most = level + EYE + away * 0.3
    for (let d = -half - 22 * M; d <= half && top <= most; d += 8 * M + 2) top = Math.max(top, field.lowest(cx + dx * d, cz + dz * d, GIRTH, DEPTH))
    if (top > most) continue
    let shown = true
    for (let d = 6; d <= EXIT && shown; d += 6) shown = !field.hits(cx + dx * (half + d), top + d * 0.3, cz + dz * (half + d), GIRTH, DEPTH)
    if (!shown) continue
    for (const own of [0, -0.4, 0.4]) shown &&= soon.at(time + own * lead).open(cx + dx * own * half, top, cz + dz * own * half, 4 + 4 * M)
    if (!shown) continue
    found = !pour
    for (let k = 0, run = 0; k <= 1 && pour; k += 0.125) {
      const [x, y, z] = mark(k)
      const free = field.cover(x, z, 1.2 * M) < 2.4 && Math.hypot(x - ox, z - oz) > 18 * M + 8 && !me.crowded(x, z, 3 + 5 * M) && soon.open(x, y + 1.6, z, 3)
      run = free ? run + 1 : 0
      if (run < 3 || (run - 1) * 0.125 <= last - first) continue
      found = true
      first = k - (run - 1) * 0.125
      last = k
    }
  }
  if (!found) return false
  me.enter(pour ? 'strafe' : 'sweep')
  me.grand = true
  const face = Math.atan2(-dx, -dz)
  const start = half + 22 * M
  if (realm.hidden(cx - dx * start, top, cz - dz * start, 19 * M)) {
    flyer.place(cx - dx * start, top, cz - dz * start, face)
    flyer.speed = speed
    body.settle(0)
    body.fade = 0
  } else yield* me.arrive(cx - dx * half, top, cz - dz * half, face, { standing: 0, speed })
  body.extra.force = true
  let run = (spot[0] - cx) * dx + (spot[2] - cz) * dz
  let beat = 0.3
  let drip = 0
  const tip = [0, 0, 0]
  const toward = Math.sign(dx * nz - dz * nx) || 1
  const fly = () => {
    run += speed * me.dt
    const k = clamp((run + half) / (2 * half), 0, 1)
    const lean = ease(0.12, 0.4, k) * (1 - ease(0.66, 0.92, k))
    flyer.join(cx + dx * run, top + 2.4 * M * Math.cos(k * TAU), cz + dz * run, dx * speed, 0, dz * speed, face, me.dt, 0.9)
    body.bank = toward * lean * (pour ? 0.22 : 0.46)
    beat -= me.dt
    if (beat < 0) {
      beat = 1.1
      me.flap(0.9)
    }
    Object.assign(wish, { power: lean > 0.4 ? 0.2 : 0.95, hunt: 0.9, glow: 1.5, snarl: 0.5, perk: -0.4 })
    drip -= me.dt
    if (!wet || drip > 0 || top > 9 * M + 2) return k
    drip = 0.07
    for (const own of [1, -1]) {
      body.tip(own, tip)
      mist.ring(tip[0], 0, tip[2], 0.4, 2 + 3 * M, 1.2)
      mist.puff(tip[0], 0.3, tip[2], dx * 6, 1.6, dz * 6, 0.5 + 0.7 * M, 0.7)
    }
    return k
  }
  if (pour) {
    const open = 0.29 + 0.43 * first
    yield* hold(me, 6, () => {
      body.ahead(me.dt)
      return fly() > open - (0.42 * speed) / (2 * half)
    })
    yield* breathe(me, ((last - first) * 0.86 * half) / speed, (k, out) => {
      mark(lerp(first, last, k))
      for (let i = 0; i < 3; i++) out[i] = at[i]
    }, () => {
      fly()
    }, 0.42)
    me.tell('breath')
  } else {
    let loud = false
    yield* hold(me, 9, () => {
      const k = fly()
      if (!loud && k > 0.36) {
        loud = true
        me.roar(0.9)
      }
      Object.assign(wish, { jaw: Math.sin(clamp((k - 0.36) / 0.3, 0, 1) * Math.PI), snarl: 1 })
      if (k > 0.2 && k < 0.74) me.watch(5)
      else body.ahead(me.dt)
      return k > 0.96
    })
    me.tell(wet ? 'skim' : 'sweep')
  }
  body.bank = 0
  body.extra.force = false
  return yield* me.away(1.5)
}

export function* far(me: Self): Script {
  const { soon, field, body, car, realm, spot } = me
  const { flyer, wish } = body
  const { position: eye } = realm.ctx.camera
  soon.look()
  const night = realm.ctx.climate.night > 0.5
  const orb = uOrbDirection.value
  const r = 30 * M + 4
  let cx = 0
  let cz = 0
  let y = 0
  let found = false
  for (let i = 0; i < 9 && !found; i++) {
    soon.at(3)
    const moon = Math.atan2(-orb.x, -orb.z)
    const lit = night && i < 3 && orb.y > 0.04 && orb.y < 0.34 && Math.abs(wrapAngle(moon - soon.yaw)) < 0.5
    const away = me.dice(120, 190) * (0.35 + 0.65 * M)
    const yaw = lit ? moon : soon.yaw + me.dice(-0.36, 0.36)
    cx = soon.x - Math.sin(yaw) * away
    cz = soon.z - Math.cos(yaw) * away
    y = eye.y + away * (lit ? orb.y / Math.hypot(orb.x, orb.z) : me.dice(0.13, 0.19))
    let high = 0
    for (let n = 0; n < ROUND; n++) high = Math.max(high, field.lowest(cx + Math.cos((n / ROUND) * TAU) * r, cz + Math.sin((n / ROUND) * TAU) * r, GIRTH + 2, DEPTH + 1))
    if (high > y + 4 * M) continue
    y = Math.max(y, high)
    found = soon.open(cx, y, cz, r)
    for (const [t, own] of [[2, -0.7], [5, 0.7], [8, 0], [11, 0]]) found &&= soon.at(t).open(cx + Math.cos(soon.yaw) * r * own, y, cz - Math.sin(soon.yaw) * r * own, 6)
  }
  if (!found) return false
  me.enter('far')
  const way = me.random() < 0.5 ? 1 : -1
  let turn = me.dice(0, TAU)
  const speed = 5 + 12 * V
  yield* me.arrive(cx + Math.cos(turn) * r, y, cz + Math.sin(turn) * r, Math.atan2(Math.sin(turn) * way, -Math.cos(turn) * way), { standing: 0, speed })
  let call = 3
  let loud = 0
  yield* hold(me, me.dice(13, 18), (k) => {
    turn += ((way * speed) / r) * me.dt
    const c = Math.cos(turn)
    const s = Math.sin(turn)
    flyer.join(cx + c * r, y + 3 * M * Math.sin(me.clock * 0.5), cz + s * r, -s * way * speed, 0, c * way * speed, flyer.yaw, me.dt, 0.85)
    call -= me.dt
    if (call < 0) {
      call = me.dice(6, 8)
      loud = 1
      me.sound('call', 1, 0.8, 240)
    }
    loud = Math.max(0, loud - me.dt * 0.8)
    Object.assign(wish, { power: Math.sin(me.clock * 0.7) > 0.2 ? 0.85 : 0.1, jaw: Math.sin(loud * Math.PI), glow: 2 })
    body.ahead(me.dt)
    return k > 0.3 && (me.gap < 60 * M || Math.hypot(car.position.x - cx, car.position.z - cz) < 70 * M)
  })
  me.tell('far')
  return yield* me.vanish()
}

export function* escort(me: Self): Script {
  const { car, field, body, realm, spot } = me
  const { wish } = body
  const { mist } = realm
  if (!car.afloat || me.heading() > 25 || body.fade < 1) return false
  let side = me.random() < 0.5 ? 1 : -1
  const wide = 19 * M + 4
  const open = () => {
    for (let d = -30 * M; d < 70 * M + 20; d += 10) if (field.hits(car.position.x + me.ux * d - me.uz * side * wide, 5 * M + 1, car.position.z + me.uz * d + me.ux * side * wide, GIRTH, 3 * M)) return false
    return true
  }
  if (!open() && ((side = -side), !open())) return false
  if (!behind(me, 60 * M + 14, side * wide, 9 * M + 2)) return false
  me.enter('escort')
  me.grand = true
  me.tell('escort')
  let drip = 0
  let beat = 0
  let roared = false
  const tip = [0, 0, 0]
  yield* convoy(me, 15, (t, at) => {
    at.along = lerp(-60 * M - 14, 15 * M + 7, ease(0, 3.6, t)) + Math.sin(t * 0.5) * 2 * M
    at.lat = side * (wide + Math.sin(t * 0.8) * 2 * M)
    at.high = 5.2 * M + 0.8 + Math.sin(t * 1.1) * 0.8 * M
  }, (t) => {
    const dip = t > 4 ? Math.max(0, Math.sin(t * 0.62 - 1)) * 0.36 : 0
    body.bank = side * dip
    const eyed = t > 5.6 && t < 10.6
    beat -= me.dt
    if (beat < 0) {
      beat = 1.2
      me.flap(0.8)
    }
    if (!roared && t > 7.4) {
      roared = true
      me.roar(0.95)
    }
    Object.assign(wish, { power: dip > 0.1 ? 0.14 : 0.8, hunt: 0.8, glow: 1.3, snarl: eyed ? 1 : 0.3, jaw: roared ? Math.sin(clamp((t - 7.4) / 1.5, 0, 1) * Math.PI) : 0 })
    if (eyed) me.watch(3.6)
    else body.ahead(me.dt)
    drip -= me.dt
    if (drip < 0 && me.gap < 60 + 60 * M) {
      drip = 0.06
      for (const own of [1, -1]) {
        body.tip(own, tip)
        if (tip[1] > 0.6 + 1.2 * M || field.floor(tip[0], tip[2]) > 0.05) continue
        mist.ring(tip[0], 0, tip[2], 0.4, 1.6 + 2.6 * M, 1.1)
        mist.puff(tip[0], 0.2, tip[2], car.velocity.x * 0.5, 2.2, car.velocity.z * 0.5, 0.3 + 0.5 * M, 0.7)
      }
    }
    return !car.afloat || me.pace > 28 || field.hits(spot[0] + body.flyer.velocity[0], spot[1] + 1, spot[2] + body.flyer.velocity[2], GIRTH, 3 * M)
  })
  body.bank = 0
  return yield* me.away()
}

export function* tempest(me: Self): Script {
  const { soon, field, car, body, volt, realm, spot } = me
  const { flyer, wish } = body
  if (realm.storm < 0.45) return false
  soon.look()
  const wheeling = 13 * M + 2
  const lead = me.pace > 5 ? clamp((46 * M + 12) / me.pace, 1.7, 4.6) : 0
  let x = 0
  let y = 0
  let z = 0
  let far = 0
  let lean = 0
  let found = false
  const put = () => {
    if (lead) soon.at(1.4 + lead)
    else {
      soon.at(1)
      soon.x -= Math.sin(soon.yaw) * far
      soon.z -= Math.cos(soon.yaw) * far
    }
    x = soon.x + Math.cos(soon.yaw) * lean * far
    z = soon.z - Math.sin(soon.yaw) * lean * far
  }
  for (let i = 0; i < 18 && !found; i++) {
    lean = me.dice(-0.3, 0.3)
    far = me.dice(52, 72) * M + 11
    put()
    y = field.lowest(x, z, wheeling + 8 * M, 5 * M, car.position.y + me.dice(12, 16) * M + 4)
    if ((y - car.position.y) / (far + BACK) > 0.32) continue
    soon.at(lead ? 1 : 0)
    found = soon.open(x, y, z, wheeling)
  }
  if (!found) return false
  me.enter('storm')
  me.grand = true
  yield* me.arrive(x, y, z, soon.yaw + Math.PI, { standing: 0, speed: 7 })
  me.tell('storm')
  let cx = x
  let cz = z
  let turn = me.dice(0, TAU)
  let shut = false
  const wheel = () => {
    turn += me.dt * 0.55
    if (me.pace > 5) {
      soon.look()
      put()
      const keep = damp(1.4, me.dt)
      cx += (x - cx) * keep
      cz += (z - cz) * keep
      const over = field.lowest(cx, cz, wheeling + 8 * M, 5 * M, car.position.y + 13 * M + 4)
      if (over > car.position.y + 40 * M + 6) shut = true
      else y += (over - y) * keep
    }
    flyer.join(cx + Math.cos(turn) * wheeling, y + Math.sin(me.clock * 0.9) * 2 * M, cz + Math.sin(turn) * wheeling, car.velocity.x * 0.8 - Math.sin(turn) * 6, 0, car.velocity.z * 0.8 + Math.cos(turn) * 6, Math.atan2(cx - car.position.x, cz - car.position.z), me.dt, 0.7)
    me.hum = Math.max(me.hum, 0.4)
    Object.assign(wish, { power: 1, glow: 1.4, snarl: 0.6, hunt: 0.8 })
  }
  for (let round = 0; round < 2 && !shut; round++) {
    yield* hold(me, 1.3, () => {
      wheel()
      me.watch(4, 0.8)
      return shut
    })
    if (shut) break
    const sx = spot[0] + me.dice(-24, 24)
    const sz = spot[2] + me.dice(-24, 24)
    const sy = spot[1] + 90
    volt.bolt((out) => {
      out[0] = sx
      out[1] = sy
      out[2] = sz
    }, me.fork, { wide: 0.5 + 0.6 * M, forks: 6, life: 0.44 })
    me.crack(0.9, spot[0], spot[1] + 30, spot[2])
    volt.shower(spot[0], spot[1] + 6 * M, spot[2], 18, 14 * V, 0.08 + 0.1 * M)
    body.spring(-4)
    yield* hold(me, 0.6, (k) => {
      wheel()
      me.hum = 1 - k * 0.3
      body.charge = 1
      Object.assign(wish, { glow: 2, jaw: 0.2 })
      me.watch(5)
    })
    body.charge = 0
    const goal = aimGround(me, 26, 60)
    if (goal) yield* breathe(me, 1.2, (k, out) => {
      out[0] = goal[0] + (k - 0.5) * 9 * M * Math.cos(soon.yaw)
      out[1] = goal[1]
      out[2] = goal[2] - (k - 0.5) * 9 * M * Math.sin(soon.yaw)
    }, wheel, 0.4)
    me.hum = body.charge = 0
  }
  me.roar()
  yield* hold(me, 1.4, (k) => {
    wheel()
    me.watch(5)
    Object.assign(wish, { jaw: Math.sin(k * Math.PI), snarl: 1, rear: 0.5 })
  })
  flyer.release()
  return yield* me.away()
}

export function aimGround(me: Self, near: number, far: number) {
  const { soon, field, realm } = me
  soon.look()
  for (let i = 0; i < 10; i++) {
    soon.at(1.2)
    const lean = me.dice(-0.42, 0.42)
    const long = me.dice(near, far)
    const x = soon.x - Math.sin(soon.yaw + lean) * long
    const z = soon.z - Math.cos(soon.yaw + lean) * long
    if (realm.lanes.locate(x, z) >= 0 || soon.nearest(x, z, 4) < 15 || field.cover(x, z, 2) > 2.4 || me.crowded(x, z, 4 + 5 * M)) continue
    const y = field.floor(x, z)
    if (Math.abs(y - soon.y) < 14 && soon.sees(x, y + 1, z, 1.2, 100) > 0) return [x, y + 0.05, z]
  }
  return null
}
