import { TAU, clamp, damp, ease, lerp, wrapAngle } from '../../../math.ts'
import type { Script, Self } from '../self.ts'

const COMING = 2.9
const RUSH = 18
const LIFTS = [0, 3.5, 7, 11]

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
  const count = calm ? 6 : 14
  for (let i = 0; i < count; i++) {
    const own = i % 2 ? 1 : -1
    const along = (i / count) * 15
    const wide = 2.8 + (i % 4) * 0.8
    const x = position.x + ux * along - uz * own * wide + velocity.x * 0.15
    const z = position.z + uz * along + ux * own * wide + velocity.z * 0.15
    mist.puff(x, floor + 0.2, z, velocity.x * 0.9 - uz * own * 5.5 + ux * 6, 0.9, velocity.z * 0.9 + ux * own * 5.5 + uz * 6, 0.5 + me.random() * 0.55, 0.7 + me.random() * 0.35, along * 0.03)
    if (wet && i % 2) mist.drop(x, 0.4, z, velocity.x + ux * 4, 3.4, velocity.z + uz * 4, 0.3, 0.9)
    if (i % 3 === 0) mist.dust(x, position.y + 2 + me.random() * 3, z, velocity.x * 0.8, -0.6, velocity.z * 0.8, 0.13, 1.8)
  }
  me.sound('thump', 0.95, 0.34, 40)
  me.sound('soft', 0.9, 0.42, 20, position.x, position.y + 3, position.z)
  if (!calm) joined?.rig.kick(0.5)
  joined?.physics?.dynamics?.blast({ x: position.x + ux * 4, y: position.y, z: position.z + uz * 4 }, 7, 1.5)
  const vehicle = (joined as any)?.vehicle
  const hull = vehicle?.body
  if (hull && !vehicle.ride) {
    const v = hull.angvel()
    hull.setAngvel({ x: v.x + ux * side * 0.9, y: v.y + side * 0.12, z: v.z + uz * side * 0.9 }, true)
  }
  me.tell('pass', spot[0], spot[1], spot[2])
}

export function* pass(me: Self, roof = 23, sill = 17): Script {
  const { soon, field, car, body } = me
  const { flyer, wish } = body
  const { spot } = flyer
  const pace = soon.look()
  const { position, velocity } = car
  const bend = soon.at(COMING).yaw
  if (Math.abs(wrapAngle(soon.at(COMING + 3.4).yaw - bend)) > 0.5) return false
  const step = Math.max(pace, 0.01)
  const ux = -Math.sin(bend)
  const uz = -Math.cos(bend)
  soon.at(COMING)
  const px = soon.x
  const pz = soon.z
  let most = position.y + 8.6
  for (let d = -34; d <= 30; d += 8) {
    if (pace > 4) soon.at(COMING + d / step)
    const need = pace > 4 ? field.lowest(soon.x, soon.z, 5.4, 3) : field.lowest(px + ux * d, pz + uz * d, 5.4, 3)
    most = Math.max(most, need - Math.max(0, Math.abs(d) - 14) * 0.2)
  }
  if (most > position.y + roof - 2) return false
  let low = 5
  for (let d = 22; d <= 66; d += 9) low = Math.max(low, field.lowest(px + ux * d, pz + uz * d, 5, 2) - position.y)
  if (low > sill) return false
  const reach = clamp((low - 1.5) / 0.22, 23, 74)
  const rush = lerp(RUSH, 33, ease(23, 74, reach))
  const full = (2 * (reach - 6)) / rush
  let shown = 0
  for (let t = 1; t <= full + 0.8; t += 0.6) {
    const d = 6 + (reach - 6) * (1 - (1 - Math.min(1, t / full)) ** 2) + pace * t
    shown += soon.clear(px + ux * d, position.y + Math.max(low, 7), pz + uz * d, COMING + t, 110) > 0 ? 0.6 : 0
  }
  if (shown < 1.7) return false
  const first = me.random() < 0.5 ? -1 : 1
  let high = 0
  for (const lift of LIFTS) {
    const over = most + lift
    if (over > position.y + roof || high) break
    for (const side of [first, -first, first * 0.36, -first * 0.36]) {
      const x = position.x - me.ux * 66 - me.uz * side * 9
      const z = position.z - me.uz * 66 + me.ux * side * 9
      const y = field.lowest(x, z, 6, 3, over + 13)
      if (y > over + 34 || !me.realm.hidden(x, y, z, 7)) continue
      flyer.place(x, y, z, Math.atan2(-me.ux, -me.uz), -0.15)
      flyer.speed = pace + 20
      flyer.velocity[0] = me.ux * (pace + 20)
      flyer.velocity[1] = -3
      flyer.velocity[2] = me.uz * (pace + 20)
      if (!me.clear(px, over, pz, ux * (pace + rush), 0.6, uz * (pace + rush), COMING, 7, 0.95, 5.2)) continue
      high = over - position.y
      me.side = Math.sign(side)
      break
    }
  }
  if (!high) return false
  me.enter('pass')
  let rolled = false
  body.settle(0)
  body.fade = 0
  for (let left = COMING; left > 0; left -= me.dt) {
    const lean = me.side * lerp(1.5, 6, ease(0, COMING, left))
    flyer.swoop(position.x + velocity.x * left - me.uz * lean, position.y + high + Math.max(0, velocity.y) * left, position.z + velocity.z * left + me.ux * lean, velocity.x + me.ux * rush, 0.6, velocity.z + me.uz * rush, left, me.dt, 62)
    Object.assign(wish, { power: left > 1.5 ? 0.9 : 0.1, hunt: 0.6, perk: -0.6, stars: 1 })
    if (left < 0.75) me.watch(7, 0.85)
    else body.ahead(me.dt)
    yield
  }
  let hx = me.ux
  let hz = me.uz
  let crest = spot[1]
  let probe = 0
  wash(me)
  const cheer = me.random() < 0.5
  for (let t = 0; t < full + 0.9; t += me.dt) {
    const swing = clamp(wrapAngle(Math.atan2(me.ux, me.uz) - Math.atan2(hx, hz)), -0.55 * me.dt, 0.55 * me.dt)
    const c = Math.cos(swing)
    const s = Math.sin(swing)
    const nx = hx * c + hz * s
    hz = hz * c - hx * s
    hx = nx
    const k = Math.min(1, t / full)
    const along = 6 + (reach - 6) * (1 - (1 - k) ** 2) + Math.max(0, t - full) * 4
    const gain = k < 1 ? rush * (1 - k) + 1 : 4
    probe = (probe + 11) % 60
    crest = Math.max(crest - 5 * me.dt, field.lowest(spot[0] + hx * (4 + probe), spot[2] + hz * (4 + probe), 5.6, 3), position.y + 4.6)
    if (crest > spot[1] + 13) break
    const lean = me.side * 1.5 * (1 - 2.2 * k)
    const go = Math.hypot(velocity.x, velocity.z) + gain
    flyer.haste = 1.6
    flyer.join(position.x + hx * along - hz * lean, crest, position.z + hz * along + hx * lean, hx * go, clamp((crest - spot[1]) * 1.7, -7, 17), hz * go, flyer.yaw, me.dt, 0.85)
    const back = ease(0.45, 0.7, k)
    Object.assign(wish, { power: 1.1, stars: 1, perk: back, pupil: 0.4 + back * 0.6, grin: back, tilt: back * 0.35 * me.side })
    if (back > 0.05 || t < 0.5) me.watch(5, 0.9)
    else body.ahead(me.dt)
    if (back > 0.9 && cheer && !rolled) {
      rolled = true
      me.roll()
      me.sound('call', 0.9, 1.1, 34)
    }
    yield
  }
  yield* me.away()
  return true
}

function lit(me: Self, lean: number, far: number, y: number, times: number[]) {
  const { soon } = me
  for (const time of times) {
    soon.at(time)
    if (soon.clear(soon.x - Math.sin(soon.yaw + lean) * far, Math.min(y, soon.y + 0.34 * far), soon.z - Math.cos(soon.yaw + lean) * far, time, 110) <= 0) return false
  }
  soon.at(times[0])
  return true
}

const lookout = { x: 0, y: 0, z: 0, yaw: 0 }

export function aloft(me: Self, up: number, near: number, times: number[], tries = 9) {
  const { soon, field, car } = me
  const pace = soon.look()
  soon.at(2)
  const s = Math.sin(soon.yaw)
  const c = Math.cos(soon.yaw)
  for (let i = 0; i < tries; i++) {
    soon.at(2)
    const far = me.dice(near, near + 12) + pace * 0.7
    const lean = me.dice(-0.42, 0.42)
    const x = soon.x - Math.sin(soon.yaw + lean) * far
    const z = soon.z - Math.cos(soon.yaw + lean) * far
    const y = field.lowest(x, z, 8, 4, car.position.y + up)
    if (y > car.position.y + 26 || !lit(me, lean, far, y, times) || field.hits(x - s * 16, y + 3, z - c * 16, 8, 6)) continue
    return Object.assign(lookout, { x, y, z, yaw: soon.yaw })
  }
  return null
}

function shaft(me: Self) {
  const { spot } = me
  const { velocity } = me.car
  const { field } = me.realm
  let y = spot[1] + 2.4
  let fall = 0
  for (let t = 0.42; t < 2.4; t += 0.07) {
    const x = spot[0] + (velocity.x + me.ux * 4) * t
    const z = spot[2] + (velocity.z + me.uz * 4) * t
    if (y - field.floor(x, z) < 4.4) return true
    for (const wide of [-1.8, 0, 1.8]) if (field.shuts(x - me.uz * wide, y, z + me.ux * wide)) return false
    fall = Math.min(24, fall + 2.1)
    y -= fall * 0.07
  }
  return true
}

function* plunge(me: Self): Script {
  const { body, car, volt, realm, field } = me
  const { flyer, wish } = body
  const { spot, velocity } = flyer
  const floor = () => Math.max(0, field.floor(spot[0] + velocity[0] * 0.25, spot[2] + velocity[2] * 0.25))
  const base = spot[1]
  yield* hold(me, 0.42, (k) => {
    flyer.join(spot[0] + me.ux * 3, base + 2.6 * k, spot[2] + me.uz * 3, car.velocity.x + me.ux * 3, 0, car.velocity.z + me.uz * 3, flyer.yaw, me.dt, 0.8)
    Object.assign(wish, { flare: 1, power: 0.3, perk: 1, pupil: 1, grin: 0.6, stars: 1.2 })
    me.watch(7)
  })
  me.sound('fold', 0.8, 1.25, 34)
  let fall = 0
  let shut = false
  yield* hold(me, 1.7, () => {
    fall = Math.min(24, fall + 30 * me.dt)
    velocity[0] += (car.velocity.x + me.ux * 4 - velocity[0]) * damp(3, me.dt)
    velocity[2] += (car.velocity.z + me.uz * 4 - velocity[2]) * damp(3, me.dt)
    velocity[1] = -fall
    for (let i = 0; i < 3; i++) spot[i] += velocity[i] * me.dt
    flyer.pitch += (-0.5 - flyer.pitch) * damp(5, me.dt)
    Object.assign(wish, { wrap: 1, night: 1, tuck: 1, lids: 0.6, perk: -0.6, stars: 1.4 })
    shut = [0.12, 0.26].some((t) => realm.field.shuts(spot[0] + velocity[0] * t, spot[1] + velocity[1] * t, spot[2] + velocity[2] * t)) && spot[1] - floor() > 5.5
    return shut || spot[1] - floor() < 4.4
  })
  if (shut) {
    yield* me.vanish()
    return false
  }
  const low = floor()
  velocity[1] = 6
  body.spring(-11)
  me.sound('unfold', 1, 0.88, 44)
  volt.drops(spot[0], spot[1], spot[2], realm.calm ? 5 : 12, 4.4, 0.34)
  if (low < 0.05) realm.mist.crown(spot[0], 0, spot[2], 1.4, 3.4, 0.9)
  for (let i = 0; i < 2; i++) realm.mist.ring(spot[0], low, spot[2], 0.8, 6 + i * 3, 1.1, i * 0.1)
  yield* hold(me, 1.3, (k) => {
    const high = Math.max(low + 5 + k * 9, field.lowest(spot[0] - Math.sin(flyer.yaw) * 14, spot[2] - Math.cos(flyer.yaw) * 14, 5, 3))
    flyer.join(spot[0] + me.ux * 6, high, spot[2] + me.uz * 6, car.velocity.x + me.ux * 9, 8, car.velocity.z + me.uz * 9, flyer.yaw, me.dt, 1)
    Object.assign(wish, { power: 1.3, stars: 1.4, grin: 1, pupil: 1, perk: 1 })
    me.watch(7, 0.9)
    return k > 0.2 && me.doomed
  })
  flyer.release()
  return true
}

export function* stunt(me: Self): Script {
  const { field, car, body } = me
  const { flyer, wish } = body
  const at = aloft(me, 9, 24, [1.5, 2.8, 4.2])
  if (!at) return false
  const { x, y, z, yaw } = at
  me.enter('stunt')
  yield* me.fold(x, y, z, yaw, { standing: 0, speed: Math.max(9, me.pace + 4), climb: 1 })
  const far = clamp(me.gap, 26, 34)
  const calm = me.dice(1.6, 2.4)
  yield* hold(me, calm, () => {
    const { position, velocity } = car
    const high = field.lowest(me.spot[0] + me.ux * 12, me.spot[2] + me.uz * 12, 6, 4, y)
    flyer.join(position.x + me.ux * far, high, position.z + me.uz * far, velocity.x + me.ux * 3, 0, velocity.z + me.uz * 3, Math.atan2(-me.ux, -me.uz), me.dt, 0.6)
    Object.assign(wish, { power: 0.8, perk: 1, pupil: 1, tilt: Math.sin(me.clock * 2) * 0.3, grin: 0.8 })
    me.watch(5, 1)
    return me.doomed
  })
  flyer.release()
  if (me.doomed) return yield* me.away()
  me.sound('call', 0.9, 1.05, 34)
  me.trick = (me.trick + 1) % 3
  const { spot } = me
  const deep = spot[1] - field.floor(spot[0] + me.ux * 18, spot[2] + me.uz * 18)
  if (me.trick === 1 && deep > 7 && deep < 24 && !field.hits(spot[0] + me.ux * 12, spot[1] - deep / 2 + 1, spot[2] + me.uz * 12, 5, deep / 2 - 3) && shaft(me)) {
    if (!(yield* plunge(me))) return true
  } else {
    const loop = me.trick !== 2 && flyer.clearing(20, 26)
    const spins = loop ? 1 : 2
    for (let n = 0; n < spins; n++) {
      if (loop) flyer.perform('loop')
      else me.roll()
      yield* hold(me, loop ? 3.6 : 1.05, (_, t) => {
        if (loop) flyer.steer(spot[0] - Math.sin(flyer.yaw) * 40, spot[1] + 3, spot[2] - Math.cos(flyer.yaw) * 40, 16, me.dt)
        else flyer.join(spot[0] - Math.sin(flyer.yaw) * 7, y + n * 4 + t * 4, spot[2] - Math.cos(flyer.yaw) * 7, -Math.sin(flyer.yaw) * 16, 4, -Math.cos(flyer.yaw) * 16, flyer.yaw, me.dt, 0.6)
        Object.assign(wish, { power: 1, stars: 1, grin: 1, perk: -0.2 })
        body.ahead(me.dt)
        return (loop && t > 0.4 && !flyer.busy) || (!loop && me.doomed)
      })
      if (me.doomed) break
    }
  }
  yield* me.away(1.4)
  return true
}

export function* skim(me: Self): Script {
  const { soon, field, car, body, realm } = me
  const { flyer, wish } = body
  const { mist } = realm
  const pace = soon.look()
  const first = me.random() < 0.5 ? 1 : -1
  let line: number[] | null = null
  for (const side of [first, -first]) {
    for (const far of [34, 46, 60, 76]) {
      soon.at(1.5)
      const s = Math.sin(soon.yaw)
      const c = Math.cos(soon.yaw)
      const lead = far + pace * 1.6
      const { x: ox, z: oz } = soon
      const at = (across: number) => [ox - s * (lead + Math.abs(across) * 0.12) + c * across * side, oz - c * (lead + Math.abs(across) * 0.12) - s * across * side] as const
      let free = true
      for (let across = -58; across <= 62 && free; across += 8) {
        const [x, z] = at(across)
        free = field.floor(x, z) < 0.05 && !field.hits(x, 4.6, z, 8.4, 3.4) && (across > -40 || !field.hits(x, 9, z, 7, 5))
      }
      if (!free) continue
      const [mx, mz] = at(0)
      if (soon.sees(mx, 3.4, mz, 2.6, 130) <= 0 || !me.sightly(mx, 4, mz)) continue
      const [ax, az] = at(-58)
      const [bx, bz] = at(62)
      line = [ax, az, bx, bz, side]
      break
    }
    if (line) break
  }
  if (!line) return false
  const [ax, az, bx, bz, side] = line
  const long = Math.hypot(bx - ax, bz - az)
  const vx = (bx - ax) / long
  const vz = (bz - az) / long
  me.enter('skim')
  yield* me.fold(ax, 8.5, az, Math.atan2(-vx, -vz), { standing: 0, speed: 19, climb: -2 })
  const speed = 20
  let drip = 0
  const tip = [0, 0, 0]
  const dip = me.random() < 0.5 ? 1 : -1
  let run = 8
  let vy = -2
  yield* hold(me, (long - 26) / speed, (k) => {
    run += speed * me.dt
    const low = 3.4 + 4.6 * (1 - ease(0, 0.24, k)) + 5 * ease(0.84, 1, k)
    vy = (low - me.spot[1]) * 2.4
    flyer.join(ax + vx * run, low, az + vz * run, vx * speed, vy, vz * speed, Math.atan2(-vx, -vz), me.dt, 0.9)
    const lean = ease(0.18, 0.34, k) * (1 - ease(0.76, 0.88, k))
    body.bank = dip * lean * 0.42
    Object.assign(wish, { power: lean > 0.3 ? 0.1 : 0.9, stars: 1, perk: 0.3, grin: 0.7, pupil: 0.7 })
    if (k > 0.3 && k < 0.7) me.watch(4, 0.9)
    else body.ahead(me.dt)
    drip -= me.dt
    if (drip < 0) {
      drip = 0.05
      for (const own of [1, -1]) {
        body.tip(own, tip)
        if (tip[1] > 0.9) continue
        mist.ring(tip[0], 0, tip[2], 0.3, 2.4, 1.2)
        mist.drop(tip[0], 0.2, tip[2], vx * 7 + me.dice(-1, 1), me.dice(3, 5), vz * 7 + me.dice(-1, 1), 0.3, 0.9)
        mist.puff(tip[0], 0.2, tip[2], vx * 4, 1.2, vz * 4, 0.6, 0.6)
      }
    }
  })
  body.bank = 0
  mist.burst(me.spot[0] - vx * 5, 0, me.spot[2] - vz * 5, 1, vx * 5, vz * 5)
  me.sound('splash', 0.9, 0.8, 40)
  me.side = side
  me.roll()
  me.tell('skim')
  yield* me.away(1.7)
  return true
}

export function* escort(me: Self): Script {
  const { car, field, body, realm } = me
  if (!car.afloat) return false
  const { flyer, wish } = body
  const { spot } = flyer
  const { mist } = realm
  const { position, velocity } = car
  const pace = me.heading()
  if (pace > 25) return false
  let found = 0
  const fresh = body.fade >= 1
  for (const side of [1, -1]) {
    const x = position.x - me.ux * 74 - me.uz * side * 26
    const z = position.z - me.uz * 74 + me.ux * side * 26
    if (fresh) {
      flyer.place(x, 13, z, Math.atan2(-me.ux, -me.uz))
      flyer.velocity[0] = me.ux * (pace + 16)
      flyer.velocity[1] = -2
      flyer.velocity[2] = me.uz * (pace + 16)
      if (!realm.hidden(x, 13, z, 7) || field.hits(x, 13, z, 6, 3)) continue
    }
    if (!me.clear(position.x + velocity.x * 4 - me.uz * side * 11, 4.2, position.z + velocity.z * 4 + me.ux * side * 11, velocity.x, 0, velocity.z, 4)) continue
    found = side
    break
  }
  if (!found) return false
  me.side = found
  const side = found
  if (fresh) {
    flyer.speed = pace + 16
    body.settle(0)
    body.fade = 0
  }
  me.enter('escort')
  me.tell('escort')
  let drip = 0
  const wing = [0, 0, 0]
  let nodded = false
  yield* hold(me, 15.5, (_, t) => {
    const sway = Math.sin(t * 0.8) * 1.3
    const near = t > 7 && t < 11.5 ? 8.8 : 11.2
    const tx = position.x - me.uz * side * (near + sway) + me.ux * (12.5 + Math.sin(t * 0.5) * 2)
    const ty = Math.max(position.y, 0) + 3.4 + Math.sin(t * 1.1) * 0.5
    const tz = position.z + me.ux * side * (near + sway) + me.uz * (12.5 + Math.sin(t * 0.5) * 2)
    if (t < 3.6) flyer.swoop(tx + velocity.x * (4 - t), ty, tz + velocity.z * (4 - t), velocity.x, 0, velocity.z, 4 - t, me.dt, 38)
    else flyer.join(tx, ty, tz, velocity.x, 0, velocity.z, Math.atan2(-me.ux, -me.uz), me.dt, 0.75)
    const dip = t > 4 ? Math.max(0, Math.sin(t * 0.62 - 1)) * 0.42 : 0
    body.bank = side * dip * Math.min(1, t / 4)
    const near_ = t > 6 && t < 12
    Object.assign(wish, { power: dip > 0.1 ? 0.12 : 0.62 + Math.min(0.4, me.pace * 0.012), lids: t > 8.6 && t < 9.7 ? 1 : 0.02, grin: near_ ? 1 : 0.3, pupil: near_ ? 1 : 0.6, perk: near_ ? 0.9 : 0.1, tilt: near_ ? Math.sin(t * 1.4) * 0.25 : 0 })
    if (near_) me.watch(3.6)
    else body.ahead(me.dt)
    if (t > 9 && !nodded) {
      nodded = true
      me.sound('purr', 0.9, 1, 18)
    }
    drip -= me.dt
    if (drip < 0 && me.gap < 90) {
      drip = 0.055
      for (const own of [1, -1]) {
        body.tip(own, wing)
        if (wing[1] > 0.75 || field.floor(wing[0], wing[2]) > 0.05) continue
        mist.ring(wing[0], 0, wing[2], 0.25, 1.9, 1.1)
        mist.drop(wing[0], 0.2, wing[2], velocity.x * 0.5, 2.6, velocity.z * 0.5, 0.22, 0.7)
      }
    }
    if (!car.afloat || me.pace > 27) return true
    for (const ahead of [0.6, 1.2, 1.9]) if (field.hits(spot[0] + flyer.velocity[0] * ahead, spot[1] + 0.8, spot[2] + flyer.velocity[2] * ahead, 5.4, 2.2)) return true
    return false
  })
  body.bank = 0
  yield* me.away()
  return true
}

export function* tempest(me: Self): Script {
  const { soon, field, car, body, volt, realm } = me
  const { flyer, wish } = body
  const { spot } = flyer
  if (realm.storm < 0.45) return false
  soon.look()
  let x = 0
  let y = 0
  let z = 0
  let far = 0
  let lean = 0
  let found = false
  const wheeling = 6.5
  const lead = me.pace > 5 ? clamp(35 / me.pace, 1.7, 4.4) : 0
  for (let i = 0; i < 18 && !found; i++) {
    lean = me.dice(-0.26, 0.26) * (lead ? 0.8 : 1)
    far = me.dice(29, 38)
    if (lead) soon.at(1.4 + lead)
    else {
      soon.at(1)
      soon.x -= Math.sin(soon.yaw) * far
      soon.z -= Math.cos(soon.yaw) * far
    }
    x = soon.x + Math.cos(soon.yaw) * lean * far
    z = soon.z - Math.sin(soon.yaw) * lean * far
    y = field.lowest(x, z, wheeling + 2, 3.4, car.position.y + me.dice(9, 12))
    if (y > car.position.y + 17) continue
    let roomy = true
    for (let later = 1.8; lead && later < 4 && roomy; later += 1.8) {
      soon.at(1.4 + lead + later)
      roomy = field.lowest(soon.x + Math.cos(soon.yaw) * lean * far, soon.z - Math.sin(soon.yaw) * lean * far, wheeling + 1.5, 3, soon.y + 11) < soon.y + 19
    }
    if (!roomy) continue
    found = lead ? me.worth(x, y, z, 1.4, 4) > 1.6 : lit(me, lean, far, y, [1, 2, 3])
  }
  if (!found) return false
  me.enter('storm')
  yield* me.fold(x, y, z, soon.yaw + Math.PI, { standing: 0, speed: 7 })
  me.tell('storm')
  let cx = x
  let cz = z
  let turn = me.dice(0, TAU)
  let shut = false
  const wheel = () => {
    turn += me.dt * 0.62
    if (me.pace > 5) {
      soon.look()
      soon.at(clamp(33 / me.pace, 1.7, 4.4))
      const keep = damp(1.6, me.dt)
      cx += (soon.x + Math.cos(soon.yaw) * lean * far - cx) * keep
      cz += (soon.z - Math.sin(soon.yaw) * lean * far - cz) * keep
      const over = field.lowest(cx, cz, wheeling + 2, 3, car.position.y + 11)
      if (over > car.position.y + 20) shut = true
      y += (Math.min(over, car.position.y + 26) - y) * keep
    }
    flyer.join(cx + Math.cos(turn) * wheeling, y + Math.sin(me.clock * 0.9) * 1.4, cz + Math.sin(turn) * wheeling, car.velocity.x * 0.8 - Math.sin(turn) * 5, 0, car.velocity.z * 0.8 + Math.cos(turn) * 5, Math.atan2(cx - car.position.x, cz - car.position.z), me.dt, 0.7)
    me.hum = Math.max(me.hum, 0.4)
    Object.assign(wish, { power: 1, stars: 1.5, perk: 1, fork: 0.7, pupil: 0.8, grin: 0.6, glow: 0.8 })
  }
  for (let round = 0; round < 3 && !shut; round++) {
    yield* hold(me, 1.1, () => {
      wheel()
      me.watch(4, 0.8)
    })
    const sx = spot[0] + me.dice(-22, 22)
    const sz = spot[2] + me.dice(-22, 22)
    const sy = spot[1] + 88
    volt.bolt((out) => {
      out[0] = sx
      out[1] = sy
      out[2] = sz
    }, me.fork, { wide: 0.6, forks: 5, life: 0.4 })
    me.crack(0.8, spot[0], spot[1] + 30, spot[2])
    volt.shower(spot[0], spot[1] + 2.4, spot[2], 14, 9, 0.12)
    body.spring(-4)
    yield* hold(me, 0.62, (k) => {
      wheel()
      me.hum = 1 - k * 0.3
      body.charge = 1
      Object.assign(wish, { fork: 1, glow: 1.6, lids: k < 0.3 ? 1 : 0 })
    })
    const goal = aimGround(me, 24, 60)
    if (goal) yield* me.zap((out) => {
      out[0] = goal[0]
      out[1] = goal[1]
      out[2] = goal[2]
    }, () => {
      wheel()
      body.look(goal[0], goal[1], goal[2], me.dt, 8)
    }, { time: 0.4, wide: 0.5, land: () => me.impact(goal[0], goal[1], goal[2], { power: 4 }) })
    me.hum = body.charge = 0
  }
  me.sound('roar', 1, 1, 60)
  yield* hold(me, 1.2, (k) => {
    wheel()
    me.watch(5)
    Object.assign(wish, { jaw: Math.sin(k * Math.PI), snarl: 0.6, rear: 0.5 })
  })
  flyer.release()
  yield* me.away()
  return true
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
    if (realm.lanes.locate(x, z) >= 0 || soon.nearest(x, z, 4) < 15 || field.cover(x, z, 2) > 3) continue
    const y = field.floor(x, z)
    if (Math.abs(y - soon.y) < 14 && soon.sees(x, y + 1, z, 1.2, 100) > 0) return [x, y + 0.05, z]
  }
  return null
}
