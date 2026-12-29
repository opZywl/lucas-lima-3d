import { TAU, clamp, damp, ease, lerp, wrapAngle } from '../../../math.ts'
import { TALL } from '../body.ts'
import type { Script, Self } from '../self.ts'
import { aimGround, hold } from './sky.ts'
import { aimLoose } from './spark.ts'

const APEX = 6.4
const SNOWY = -236
const LANES = [2.9, 3.5, 4.3, 5.3, 6.4, 7.6, 8.7]
const STEP = 0.26
const MOST = 28
const HALF = 1.1
const best = new Float32Array(LANES.length * MOST)
const kinds = new Uint8Array(LANES.length * MOST)
const course = { long: 0, wide: 0 }

export function way(me: Self, side: number, wide: number, half = HALF) {
  const { soon, field, realm } = me
  const x = soon.x + Math.cos(soon.yaw) * side * wide
  const z = soon.z - Math.sin(soon.yaw) * side * wide
  const y = field.floor(x, z)
  if (y < 0.3 || Math.abs(y - soon.y + 0.6) > 2.6) return 0
  if (soon.station < 0) return field.hits(x, y + 2.3, z, 1.5, 1.7) ? 0 : 1
  const { lanes } = realm
  const lat = side * wide * soon.way
  const need = lanes.need(soon.station, lat, half)
  if (need > 4.4) return 0
  return need <= 2.6 && lanes.stands(soon.station, lat, half) <= 0.5 ? 1 : 2
}

function chart(me: Self, side: number, from: number, until: number, near: number) {
  const { soon, car } = me
  const { position } = car
  const count = Math.min(MOST, Math.floor((until - from) / STEP) + 1)
  const n = LANES.length
  soon.at(0)
  const off = (position.x - soon.x) * Math.cos(soon.yaw) - (position.z - soon.z) * Math.sin(soon.yaw)
  for (let k = count - 1; k >= 0; k--) {
    soon.at(from + k * STEP)
    for (let i = 0; i < n; i++) {
      const at = k * n + i
      const kind = Math.abs(LANES[i] * side - off) > 2.7 ? way(me, side, LANES[i]) : 0
      kinds[at] = kind
      best[at] = kind ? 1 : 0
      if (!kind || k === count - 1) continue
      let more = 0
      for (let m = Math.max(0, i - 1); m <= Math.min(n - 1, i + 1); m++) if (kind === 1 || kinds[at + n - i + m] === 1) more = Math.max(more, best[at + n - i + m])
      best[at] = kind === 2 && !more ? 0 : 1 + more
    }
  }
  let most = -1e9
  course.long = 0
  for (let i = 0; i < n; i++) {
    const value = best[i] - Math.abs(LANES[i] - near) * 0.35 - (kinds[i] === 2 ? 0.8 : 0)
    if (!best[i] || value <= most) continue
    most = value
    course.long = best[i] * STEP
    course.wide = LANES[i]
  }
  return course.long
}

export function* shake(me: Self, tone: 'sand' | 'snow' | 'water'): Script {
  const { body, realm } = me
  const { spot } = body.flyer
  const { mist } = realm
  body.shake()
  me.sound('soft', 0.8, 0.7, 20)
  let spill = 0
  return yield* hold(me, 1.6, (k) => {
    Object.assign(body.wish, { stand: 1, crouch: 0.2, perk: -0.4, lids: 0.9, wag: 0.5, spread: 0.25 })
    me.stand()
    spill -= me.dt
    if (spill < 0 && k < 0.8) {
      spill = 0.05
      const along = (k / 0.8 - 0.5) * 7
      const x = spot[0] + Math.sin(body.flyer.yaw) * along
      const z = spot[2] + Math.cos(body.flyer.yaw) * along
      for (let i = 0; i < 3; i++) {
        const turn = me.dice(0, TAU)
        if (tone === 'sand') mist.dust(x, spot[1] + 0.4, z, Math.cos(turn) * 5, me.dice(1, 4), Math.sin(turn) * 5, 0.16, 1.1)
        else mist.drop(x, spot[1] + 0.4, z, Math.cos(turn) * 6, me.dice(2, 5), Math.sin(turn) * 6, tone === 'snow' ? 0.26 : 0.2, 0.9)
      }
    }
  })
}

function* wallow(me: Self, tone: 'sand' | 'snow'): Script {
  const { body, realm } = me
  const { wish } = body
  const { spot } = body.flyer
  let puff = 0
  return yield* hold(me, 3.6, (k) => {
    const over = ease(0, 0.16, k) * (1 - ease(0.84, 1, k))
    Object.assign(wish, { stand: 1, over, spread: 0, perk: -0.5, grin: 1, lids: 0.75 + Math.sin(k * 20) * 0.2, jaw: 0.2, wag: 0.6 })
    me.stand()
    body.ahead(me.dt)
    puff -= me.dt
    if (puff < 0) {
      puff = 0.16
      const turn = me.dice(0, TAU)
      const x = spot[0] + Math.cos(turn) * 2
      const z = spot[2] + Math.sin(turn) * 2
      const y = realm.field.floor(x, z)
      if (tone === 'snow') realm.mist.puff(x, y + 0.2, z, Math.cos(turn) * 2, 1.4, Math.sin(turn) * 2, 0.9, 0.9)
      else realm.mist.dust(x, y + 0.2, z, Math.cos(turn) * 2, 1.4, Math.sin(turn) * 2, 0.16, 1)
    }
  })
}

export function* sun(me: Self): Script {
  const { body, realm } = me
  const { wish } = body
  if ((realm.ctx.climate.weights.praia ?? 0) < 0.45 || realm.ctx.climate.night > 0.4) return false
  if (!me.ground(16, 48, { room: 2.5, time: me.pace > 3 ? 2.6 : 0 })) return false
  const { x, y, z, yaw } = me.place
  me.enter('sun')
  yield* me.arrive(x, y + 1.7, z, yaw + me.dice(0.8, 1.5) * (me.random() < 0.5 ? 1 : -1))
  me.guarded = true
  yield* hold(me, 1.2, (k) => {
    Object.assign(wish, { stand: 1, bow: Math.sin(k * Math.PI) * 0.8, jaw: Math.sin(k * Math.PI) * 0.9, lids: Math.sin(k * Math.PI), perk: -0.2 })
    body.ahead(me.dt, 0, 0.2)
    me.stand()
  })
  me.sound('purr', 0.8, 0.8, 24)
  yield* hold(me, 4.6, (_, t) => {
    Object.assign(wish, { stand: 1, lie: 1, lids: t > 0.7 ? 1 : 0.3, grin: 0.8, perk: -0.1, wag: 0.12, spread: 0.12, tilt: 0.12 })
    body.ahead(me.dt, 0.4, -0.35, 1.6)
    me.stand()
    if (me.horn > 0.95) return true
  })
  yield* wallow(me, 'sand')
  yield* shake(me, 'sand')
  me.tell('play')
  me.guarded = false
  yield* me.leave()
  return true
}

export function* snow(me: Self): Script {
  const { body, realm } = me
  const { wish } = body
  if ((realm.ctx.climate.weights.natal ?? 0) < 0.5) return false
  const quick = me.pace > 3
  const near = () => me.ground(14, 46, { time: quick ? 2.4 : 0 }) && me.place.z < SNOWY
  if (!near() && !(me.ahead(quick ? 24 : 15, quick ? 38 + me.pace : 32, { wide: 13, time: quick ? 1.4 : 0, slope: 1.5, room: 2.4, least: 1.3, tries: 60 }) && me.place.z < SNOWY)) return false
  const { x, y, z, yaw } = me.place
  me.enter('snow')
  yield* me.arrive(x, y + 1.7, z, yaw + me.dice(0.5, 0.9) * (me.random() < 0.5 ? -1 : 1))
  me.guarded = true
  yield* hold(me, quick ? 0.7 : 1.2, (k) => {
    Object.assign(wish, { stand: 1, bow: 1, wag: 1, perk: 1, pupil: 1, grin: 1, tilt: Math.sin(k * 7) * 0.2 })
    me.watch(6)
    me.stand()
  })
  me.sound('call', 0.8, 1.25, 28)
  yield* wallow(me, 'snow')
  yield* wallow(me, 'snow')
  yield* shake(me, 'snow')
  me.tell('play')
  me.guarded = false
  yield* me.leave()
  return true
}

export function* sit(me: Self): Script {
  const { body, car } = me
  const { wish } = body
  if (!me.ground(16, 58, { time: me.pace > 3 ? 2.6 : 0 })) return false
  const { x, y, z, yaw } = me.place
  me.enter('sit')
  yield* me.arrive(x, y + 1.7, z, yaw)
  me.guarded = true
  let lean = me.random() < 0.5 ? 0.42 : -0.42
  let next = 1.2
  let answered = 0
  yield* hold(me, 9, (_, t) => {
    if (me.horn > 0.96) {
      me.horn = 0.9
      lean = -lean
      answered++
      me.sound('call', 1, me.dice(0.95, 1.25), 34)
      me.hail(0.9)
      body.spring(3)
    }
    if (t > next) {
      next = t + me.dice(1.6, 3)
      lean = -lean
      me.sound('purr', 0.7, me.dice(0.9, 1.2), 24)
      me.hail()
    }
    me.turn(me.towards(car.position.x, car.position.z), 0.9)
    Object.assign(wish, { stand: 1, sit: 1, tilt: lean, perk: 1, pupil: 1, wag: 0.5, brow: 0.6, grin: answered ? 1 : 0.4, jaw: me.horn > 0.3 ? Math.abs(Math.sin(me.horn * 9)) * 0.4 : 0 })
    me.watch(6)
    me.stand()
    return t > 2 && ((car.position.x - me.spot[0]) * me.ux + (car.position.z - me.spot[2]) * me.uz > 6 || me.gap > 100)
  })
  me.tell(answered ? 'answer' : 'play')
  me.guarded = false
  yield* me.leave()
  return true
}

export function* wait(me: Self): Script {
  const { body, car, soon, realm } = me
  const { wish } = body
  const pace = soon.look()
  if (pace < 3 || pace > 30) return false
  if (!me.ahead(14 + pace * 0.7, 28 + pace * 1.1, { time: 1.6, slope: 1, beside: 4, wide: 16, room: 3.4, from: 1, to: 3.2, least: 1.25, tries: 44 })) return false
  const { x, y, z, yaw } = me.place
  me.enter('wait')
  yield* me.arrive(x, y + 1.7, z, yaw)
  const { spot } = me
  const due = () => (me.gap - 5) / Math.max(1, -(((spot[0] - car.position.x) * -car.velocity.x + (spot[2] - car.position.z) * -car.velocity.z) / Math.max(1, me.gap)))
  me.sound('call', 0.95, 1.2, 34)
  let chirped = false
  yield* hold(me, 5.4, (_, t) => {
    Object.assign(wish, { stand: 1, bow: 1, wag: 1.1, perk: 1.1, pupil: 1, grin: 1, jaw: 0.25 + Math.sin(t * 13) * 0.12, tilt: Math.sin(t * 2.4) * 0.22 })
    me.turn(me.towards(car.position.x, car.position.z), 0.8)
    me.watch(7)
    me.stand()
    if (t > 1.6 && !chirped) {
      chirped = true
      me.sound('purr', 0.9, 1.3, 26)
      me.hail()
    }
    return due() < 1.7 || me.gap < 13
  })
  const from = [spot[0], spot[2]]
  const own = Math.sign((spot[0] - car.position.x) * -me.uz + (spot[2] - car.position.z) * me.ux) || 1
  soon.look()
  let landed = false
  for (const long of [15, 18, 12, 21]) {
    const hx = from[0] + me.uz * own * long + me.ux * 4
    const hz = from[1] - me.ux * own * long + me.uz * 4
    if (due() < 1.2 || !me.level(hx, hz, 3.4, 1.4) || me.verge(hx, hz) < 5.4 || soon.nearest(hx, hz, 3) < 5.8 || realm.field.hits((from[0] + hx) / 2, spot[1] + APEX, (from[1] + hz) / 2, 4, 2)) continue
    yield* me.hop(hx, hz, APEX, 1, me.earth, undefined, (k) => {
      if (k > 0.2 && k < 0.8) me.watch(9)
    })
    me.tell('leap')
    landed = true
    break
  }
  if (!landed) me.tell('play')
  me.guarded = true
  yield* hold(me, 1.6, (k) => {
    Object.assign(wish, { stand: 1, perk: 1, pupil: 1, grin: 1, wag: 1, tilt: 0.35 * own, bow: k < 0.6 ? 0.6 : 0 })
    me.turn(me.towards(car.position.x, car.position.z), 3)
    me.watch(8)
    me.stand()
  })
  me.guarded = false
  yield* me.leave()
  return true
}

export function* gallop(me: Self): Script {
  const { body, car, soon, field, realm } = me
  const { flyer, wish } = body
  const { spot } = flyer
  const pace = soon.look()
  if (pace < 5 || pace > 25 || car.afloat) return false
  let side = me.random() < 0.5 ? 1 : -1
  const lead = (far: number, t: number) => lerp(8.4, 11.5, ease(3, 5.6, far)) + Math.sin(t * 1.4) * 2.2 + Math.min(2, t * 0.4)
  const start = 0.95 + 9 / pace
  const one = chart(me, side, start, start + 6, 6)
  const { wide: ours } = course
  const two = chart(me, -side, start, start + 6, 6)
  if (Math.max(one, two) < 3.6) return false
  let { wide } = course
  if (two > one + 0.8) side = -side
  else wide = ours
  soon.at(0.95)
  const near = lead(wide, 0)
  soon.at(0.95 + near / pace)
  const x = soon.x + Math.cos(soon.yaw) * side * wide
  const z = soon.z - Math.sin(soon.yaw) * side * wide
  const y = field.floor(x, z)
  if (way(me, side, wide) !== 1 || !me.sightly(x, y + 2, z)) return false
  me.enter('gallop')
  yield* me.arrive(x, y + 1.7, z, soon.yaw)
  me.sound('call', 0.9, 1.15, 30)
  let look = 0
  let step = 0
  let vx = car.velocity.x
  let vz = car.velocity.z
  let crowded = false
  let goal = wide
  let plan = 0.3
  let joy = me.dice(1.2, 2.2)
  let air = 0
  let long = 1
  let high = 0
  let ground = 0
  const ran = yield* hold(me, me.dice(5.4, 8), (_, t) => {
    soon.look()
    const closing = ((car.velocity.x - vx) * (spot[0] - car.position.x) + (car.velocity.z - vz) * (spot[2] - car.position.z)) / Math.max(1, me.gap)
    crowded = me.gap - Math.max(0, closing) * 0.45 < 5.2
    if ((crowded || me.pace < 3.5 || me.pace > 29) && (!air || me.gap < 5.6)) {
      crowded = crowded || air > 0
      return true
    }
    const front = lead(wide, t)
    const run = Math.max(6, me.pace)
    plan -= me.dt
    if (plan < 0 && !air) {
      plan = 0.2
      if (chart(me, side, (front + 2) / run, (front + 2) / run + 1.7, goal * 0.6 + 2.2) < 0.6) return true
      goal = course.wide
    }
    wide += clamp(goal - wide, -5 * me.dt, 5 * me.dt)
    soon.at(front / run)
    const gx = soon.x + Math.cos(soon.yaw) * side * wide
    const gz = soon.z - Math.sin(soon.yaw) * side * wide
    const wx = -Math.sin(soon.yaw) * me.pace + clamp((gx - spot[0]) * 1.7, -9, 9)
    const wz = -Math.cos(soon.yaw) * me.pace + clamp((gz - spot[2]) * 1.7, -9, 9)
    const push = Math.max(0, 7.8 - me.gap) * 2
    vx += (wx + ((spot[0] - car.position.x) / me.gap) * push - vx) * damp(6, me.dt)
    vz += (wz + ((spot[2] - car.position.z) / me.gap) * push - vz) * damp(6, me.dt)
    spot[0] += vx * me.dt
    spot[2] += vz * me.dt
    flyer.velocity[0] = vx
    flyer.velocity[2] = vz
    const speed = Math.hypot(vx, vz)
    flyer.speed = speed
    me.turn(Math.atan2(-vx, -vz), 3)
    look = t % 2 > 1 ? 1 : 0
    if (look) me.watch(6, 0.9)
    else body.ahead(me.dt)
    if (!air) {
      joy -= me.dt
      const at = realm.lanes.locate(spot[0], spot[2], field.floor(spot[0], spot[2]))
      let need = 0
      if (at >= 0) for (const n of [1, 2]) {
        const next = clamp(at + n * soon.way, realm.lanes.first[at], realm.lanes.last[at])
        const lat = realm.lanes.side(next, spot[0] - Math.sin(soon.yaw) * n * 4, spot[2] - Math.cos(soon.yaw) * n * 4)
        const over = realm.lanes.need(next, lat, 0.9)
        if (over <= 4.6 && (over > 2.6 || realm.lanes.stands(next, lat, 0.9) > 0.5)) need = Math.max(need, over)
      }
      if (need || joy < 0) {
        joy = me.dice(1.5, 2.8)
        high = need ? Math.max(1.5, need - 0.6) : me.dice(1.3, 2.3)
        long = 0.5 + high * 0.14
        air = long
        ground = spot[1]
        body.spring(-7)
        me.sound('soft', 0.7, 0.5, 22)
      }
    }
    if (air) {
      air = Math.max(0, air - me.dt)
      const k = 1 - air / long
      const land = field.floor(spot[0], spot[2]) + TALL
      if (Math.abs(land - ground) > 3.4) return (crowded = true)
      spot[1] = lerp(ground, land, k) + high * 4 * k * (1 - k)
      const rise = (land - ground) / long + (high * 4 * (1 - 2 * k)) / long
      flyer.velocity[1] = rise
      flyer.pitch += (clamp(Math.atan2(rise, speed), -0.5, 0.5) - flyer.pitch) * damp(9, me.dt)
      Object.assign(wish, { stand: k > 0.84 ? 1 : 0, power: 0.2, flare: 0.3 * Math.sin(k * Math.PI), tuck: 0.35, crouch: 0.3, perk: 0.8, grin: 1, pupil: 1, jaw: 0.3, stars: 1 })
      if (!air) {
        flyer.velocity[1] = 0
        body.plant(me.floor)
        me.thud(0.35)
      }
      return false
    }
    body.gallop(me.dt, me.floor, speed)
    Object.assign(wish, { stand: 1, perk: -0.6 + look, grin: 1, pupil: 0.8, jaw: 0.3 + Math.sin(t * 9) * 0.1, wag: 0 })
    step -= me.dt
    if (step < 0) {
      step = 0.17
      const y = field.floor(spot[0], spot[2])
      realm.mist.puff(spot[0] - vx * 0.12, y + 0.2, spot[2] - vz * 0.12, vx * 0.2, 1, vz * 0.2, 0.55, 0.5)
      me.sound('soft', 0.4, 0.6, 16)
    }
    return false
  })
  me.tell('play')
  if (crowded) {
    yield* me.vanish()
    return true
  }
  soon.look()
  for (const [time, far, long] of [[1.35, 9.4, 12], [1.35, 8, 9], [1.5, 11, 14], [1.7, 5, 16], [1.7, 3, 22]]) {
    soon.at(time)
    const jx = soon.x - Math.cos(soon.yaw) * side * far - Math.sin(soon.yaw) * long
    const jz = soon.z + Math.sin(soon.yaw) * side * far - Math.cos(soon.yaw) * long
    if (me.pace < 5 || !me.level(jx, jz, 3.4, 1.4) || field.hits((spot[0] + jx) / 2, spot[1] + APEX, (spot[2] + jz) / 2, 4, 2)) continue
    yield* me.hop(jx, jz, APEX, 1.1, me.earth, soon.yaw, (k) => {
      if (k > 0.3 && k < 0.7) me.watch(9)
    })
    me.tell('leap')
    me.guarded = true
    yield* hold(me, 1.9, () => {
      Object.assign(wish, { stand: 1, bow: 1, wag: 1.2, perk: 1, pupil: 1, grin: 1, tilt: 0.25 })
      me.turn(me.towards(car.position.x, car.position.z), 3)
      me.watch(7)
      me.stand()
    })
    me.guarded = false
    yield* me.leave()
    return ran
  }
  me.out = flyer.yaw
  if (!me.scout(0.5)) {
    yield* me.vanish()
    return true
  }
  yield* me.launch()
  yield* me.away()
  return true
}

export function* beam(me: Self): Script {
  const { body, car, field, realm } = me
  const { wish } = body
  const { spot } = body.flyer
  if (!(realm.ctx.climate.night > 0.35 || car.lights) || me.pace > 5 || car.afloat) return false
  const s = me.random() < 0.5 ? 1 : -1
  const mark = (out: number[], far: number, sway: number) => {
    out[0] = car.position.x + car.forward.x * far - car.forward.z * sway
    out[2] = car.position.z + car.forward.z * far + car.forward.x * sway
    out[1] = field.floor(out[0], out[2])
    return out
  }
  const at = [0, 0, 0]
  let wide = 0
  const far = [15, 13.6, 12.2, 11].find((long) =>
    [6.4 * s, -6.4 * s, 5.4 * s, -5.4 * s, 4.6 * s, -4.6 * s].some((own) => {
      mark(at, long, own)
      if (!me.level(at[0], at[2], 1.2, 1.7, 1.3)) return false
      wide = own
      return true
    })
  )
  if (!far) return false
  let open = false
  for (let i = 0; i < 18 && !open; i++) {
    mark(at, me.dice(17, 27), wide + Math.sign(wide) * me.dice(0, 7))
    open = me.level(at[0], at[2], 1.8, 1.5, 1.6) && me.sightly(at[0], at[1] + 2, at[2])
  }
  if (!open) return false
  me.enter('beam')
  yield* me.arrive(at[0], at[1] + 1.7, at[2], me.towards(car.position.x + car.forward.x * far, car.position.z + car.forward.z * far))
  me.guarded = true
  const light = [0, 0, 0]
  for (let round = 0; round < 3; round++) {
    const broken = yield* hold(me, 1.7, (k, t) => {
      mark(light, far, wide + Math.sin(me.clock * 1.3) * 1.2)
      me.turn(me.towards(light[0], light[2]), 2)
      Object.assign(wish, { stand: 1, crouch: 1.2, hunt: 0.35, pupil: 1, perk: 0.9, wag: 0.8, arch: -0.3, droop: 0.3, tilt: Math.sin(t * 5) * 0.12, rear: -0.1 * k })
      body.look(light[0], light[1], light[2], me.dt, 10)
      if (Math.hypot(light[0] - spot[0], light[2] - spot[2]) > 8) me.step(light[0], light[2], 1.6)
      me.stand()
      return me.pace > 5 || me.horn > 0.9
    })
    if (broken) break
    if (!me.level(light[0], light[2], 1.1, 1.8, 1.2)) mark(light, far, wide)
    if (me.pace > 1.5) break
    yield* me.hop(light[0], light[2], 2.4, 0.5)
    me.sound('purr', 0.9, 1.3, 24)
    yield* hold(me, 1.2, (k) => {
      Object.assign(wish, { stand: 1, crouch: 0.6, paw: k < 0.5 ? Math.abs(Math.sin(k * 12)) : 0, pupil: 1, perk: k > 0.4 ? 0.2 : 1, tilt: 0.4 * s, wag: 0.4 })
      if (k < 0.45) body.look(spot[0] - Math.sin(body.flyer.yaw) * 4, spot[1] - 1.7, spot[2] - Math.cos(body.flyer.yaw) * 4, me.dt, 9)
      else me.watch(6)
      me.stand()
      return me.pace > 5
    })
  }
  me.tell('play')
  me.guarded = false
  yield* me.leave()
  return true
}

export function* sniff(me: Self): Script {
  const { body, car, field, volt } = me
  const { wish } = body
  const { spot } = body.flyer
  if (me.pace > 0.8 || car.airborne || car.afloat) return false
  let found = false
  let x = 0
  let z = 0
  let turn = 0
  for (let i = 0; i < 16 && !found; i++) {
    turn = Math.atan2(-car.forward.x, -car.forward.z) + (i % 2 ? 1 : -1) * me.dice(0.52, 1.05)
    const s = Math.sin(turn)
    const c = Math.cos(turn)
    x = car.position.x - s * 19
    z = car.position.z - c * 19
    if (!me.level(x, z, 3.8, 1) || !me.sightly(x, field.floor(x, z) + 2, z)) continue
    found = true
    for (let d = 8.4; d < 19 && found; d += 2.6) found = field.cover(car.position.x - s * d, car.position.z - c * d, 2.4) === 0 && Math.abs(field.floor(car.position.x - s * d, car.position.z - c * d) - car.position.y) < 3
  }
  if (!found) return false
  me.enter('sniff')
  yield* me.arrive(x, field.floor(x, z) + 1.7, z, me.towards(car.position.x, car.position.z))
  me.guarded = true
  const fled = () => me.pace > 2.4 || me.horn > 0.92
  const flat = () => Math.hypot(spot[0] - car.position.x, spot[2] - car.position.z)
  let stop = 0
  let lean = 0.3
  let gone = yield* hold(me, 11, (_, t) => {
    if (fled()) return true
    if (flat() < 8.7) return true
    stop = Math.sin(t * 1.5) > 0.55 ? 1 : 0
    if (stop) lean = Math.sin(t) > 0 ? 0.4 : -0.4
    me.turn(me.towards(car.position.x, car.position.z), 1.4)
    if (!stop) me.step(car.position.x, car.position.z, 2.5)
    Object.assign(wish, { stand: 1, crouch: 0.55, perk: 1, pupil: 1, tilt: stop * lean, droop: 0.35, wag: 0.25, brow: 0.7 })
    me.watch(6, 1, 0.5)
    me.stand(1.2)
    return false
  })
  gone = fled()
  if (!gone) gone = yield* hold(me, 1.9, (_, t) => {
    Object.assign(wish, { stand: 1, crouch: 0.75, droop: 0.5 + Math.sin(t * 11) * 0.12, perk: 0.8, pupil: 1, tilt: Math.sin(t * 2.6) * 0.34, brow: 1, lean: 0 })
    me.turn(me.towards(car.position.x, car.position.z), 1.4)
    me.watch(7, 1, 0.3)
    me.stand()
    return fled()
  })
  if (!gone) {
    me.sound('purr', 0.95, 1.1, 18)
    yield* hold(me, 0.55, () => {
      Object.assign(wish, { stand: 1, crouch: 0.85, droop: 1, perk: -0.2, fork: 0.8, pupil: 1, glow: 0.8 })
      me.watch(7, 1, 0.2)
      me.stand()
      me.hum = 0.35
    })
    me.hum = 0
    for (const tip of [me.right, me.left]) {
      const from = [...tip]
      volt.bolt((out) => {
        for (let k = 0; k < 3; k++) out[k] = from[k]
      }, (out) => {
        out[0] = car.position.x
        out[1] = car.position.y + 0.9
        out[2] = car.position.z
      }, { wide: 0.07, forks: 1, life: 0.3 })
    }
    me.thrill(8)
    volt.shower(car.position.x, car.position.y + 1.2, car.position.z, 12, 6, 0.07)
    body.bolt = 0.6
    const s = Math.sin(body.flyer.yaw)
    const c = Math.cos(body.flyer.yaw)
    const bx = spot[0] + s * 5
    const bz = spot[2] + c * 5
    if (me.level(bx, bz, 2.6, 1.4)) yield* me.hop(bx, bz, 1.6, 0.42, me.earth, body.flyer.yaw)
    body.shake()
    yield* hold(me, 1.5, (k) => {
      Object.assign(wish, { stand: 1, crouch: 0.5, perk: k < 0.4 ? -1 : 1, pupil: 1, lids: k < 0.2 ? 1 : 0, brow: 1, tilt: 0.4, grin: k, wag: k })
      me.watch(6)
      me.stand()
      return me.pace > 6
    })
    me.sound('call', 0.9, 1.3, 26)
  }
  me.tell('sniff')
  me.guarded = false
  yield* me.leave()
  return true
}

export function* stroll(me: Self): Script {
  const { body, field } = me
  const { wish } = body
  const { spot } = body.flyer
  if (!me.ground(20, 66, { wide: 0.6, room: 2.5, time: me.pace > 3 ? 2.6 : 0 })) return false
  const { x, y, z } = me.place
  let best = 0
  let most = 0
  const spin = me.dice(0, TAU)
  for (let i = 0; i < 14 && most < 17; i++) {
    const turn = spin + (i / 14) * TAU
    let free = true
    let long = 0
    for (let d = 3; d <= 19 && free; d += 2) {
      const px = x - Math.sin(turn) * d
      const pz = z - Math.cos(turn) * d
      free = field.cover(px, pz, 1.7) === 0 && field.floor(px, pz) > 0.3 && Math.abs(field.floor(px, pz) - y) < 4 && me.verge(px, pz) > 6
      if (free) long = d
    }
    if (long > most) {
      most = long
      best = turn
    }
  }
  if (most < 8) return false
  me.enter('stroll')
  yield* me.arrive(x, y + 1.7, z, best)
  me.guarded = true
  const tx = x - Math.sin(best) * (most - 1)
  const tz = z - Math.cos(best) * (most - 1)
  yield* hold(me, 8.5, (_, t) => {
    const glance = t % 3.4 > 2
    me.turn(best, 1)
    const left = me.step(tx, tz, glance ? 1.6 : 2.9)
    Object.assign(wish, { stand: 1, crouch: 0.35, perk: glance ? 0.9 : 0.1, droop: glance ? 0.1 : 0.4, pupil: glance ? 0.9 : 0.4, wag: 0.3, grin: 0.3 })
    if (glance) me.watch(4)
    else body.ahead(me.dt, 0, -0.1)
    me.stand()
    return left < 0.5 || me.horn > 0.95
  })
  const heard = me.horn > 0.5
  if (heard) me.sound('call', 0.95, 1.1, 34)
  yield* hold(me, 2.6, (k) => {
    Object.assign(wish, { stand: 1, sit: 1, perk: 1, pupil: 1, tilt: k > 0.4 ? 0.42 : -0.2, wag: 0.4, grin: 0.6 })
    me.watch(5)
    me.stand()
  })
  me.tell(heard ? 'answer' : 'play')
  me.guarded = false
  yield* me.leave()
  return true
}

export function* prank(me: Self): Script {
  const { body } = me
  const { wish } = body
  const goal = aimLoose(me, 22, 56) ?? aimGround(me, 26, 52)
  if (!goal) return false
  if (!me.ground(10, 38, { time: me.pace > 3 ? 2 : 0 })) return false
  const { x, y, z } = me.place
  if (Math.hypot(goal[0] - x, goal[2] - z) < 11) return false
  me.enter('prank')
  yield* me.arrive(x, y + 1.7, z, Math.atan2(x - goal[0], z - goal[2]))
  me.guarded = true
  const pose = () => {
    me.turn(me.towards(goal[0], goal[2]), 1.6)
    Object.assign(wish, { stand: 1, crouch: 0.6, wag: 0.5, spread: 0.25, stars: 1 })
    body.look(goal[0], goal[1], goal[2], me.dt, 8)
    me.stand()
  }
  yield* hold(me, 0.5, () => {
    pose()
    Object.assign(wish, { perk: 1, pupil: 0.8 })
  })
  const shots = me.random() < 0.4 ? 2 : 1
  for (let i = 0; i < shots; i++) {
    yield* me.zap((out) => {
      for (let k = 0; k < 3; k++) out[k] = goal[k]
    }, pose, { time: i ? 0.45 : 0.7, land: () => me.impact(goal[0], goal[1], goal[2], { power: 7, reach: 6 }) })
  }
  yield* hold(me, 1.6, (k) => {
    me.turn(me.towards(me.car.position.x, me.car.position.z), 2)
    Object.assign(wish, { stand: 1, sit: k > 0.2 ? 1 : 0, perk: 1, pupil: 1, grin: 1, tilt: 0.35, wag: 1 })
    me.watch(6)
    me.stand()
  })
  me.sound('purr', 0.95, 1.15, 28)
  me.guarded = false
  yield* me.leave()
  return true
}

export function* sulk(me: Self): Script {
  const { body, car, realm } = me
  const { wish } = body
  if (!me.ground(13, 48, { time: me.pace > 3 ? 2.4 : 0 })) return false
  const { x, y, z, yaw } = me.place
  me.enter('sulk')
  yield* me.arrive(x, y + 1.7, z, wrapAngle(yaw + Math.PI + me.dice(-0.4, 0.4)))
  me.guarded = true
  let huff = 0.5
  let forgiven = 0
  yield* hold(me, 8, (_, t) => {
    const peek = t % 3 > 2.2
    huff -= me.dt
    if (huff < 0) {
      huff = 1.5
      me.sound('snort', 0.9, me.dice(0.9, 1.1), 24)
      for (let i = 0; i < 5; i++) {
        const s = Math.sin(body.gaze.yaw)
        const c = Math.cos(body.gaze.yaw)
        me.volt.spark(me.nose[0], me.nose[1] + 0.1, me.nose[2], -s * 6 + me.dice(-1.5, 1.5), me.dice(0.4, 2.4), -c * 6 + me.dice(-1.5, 1.5), 0.075, 0.4)
      }
      realm.mist.puff(me.nose[0], me.nose[1], me.nose[2], 0, 0.8, 0, 0.4, 0.8)
    }
    if (me.horn > 0.96) {
      me.horn = 0.9
      body.flicker(1.4)
      body.spring(3)
      forgiven++
    }
    Object.assign(wish, { stand: 1, sit: 1, slant: 0.9, squint: 0.35, perk: -0.8, grin: -0.4, wag: 0.9, pupil: 0.3, droop: peek ? 0 : 0.3, lids: peek ? 0 : 0.35 })
    if (peek) me.watch(5)
    else body.ahead(me.dt, 0, 0.12)
    me.stand()
    return forgiven > 1 || me.gap > 90
  })
  me.mood = 0
  me.tell('sulk')
  yield* hold(me, 1.8, () => {
    me.turn(me.towards(car.position.x, car.position.z), 2.4)
    Object.assign(wish, { stand: 1, perk: 0.8, pupil: 1, grin: 0.8, tilt: 0.3, wag: 0.6 })
    me.watch(6)
    me.stand()
  })
  me.sound('purr', 0.95, 1, 26)
  me.guarded = false
  yield* me.leave()
  return true
}
