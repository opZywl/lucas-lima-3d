import { clamp, ease, lerp, wrapAngle } from '../../../math.ts'
import { LEDGES, LOW, type Script, type Self } from '../self.ts'
import { hold } from './sky.ts'

const DEPTH = 4.7
const BEHIND = 6.5
const HIDE = 2.3
const LEAST = 1.5
const NEAR = 48
const worn = new WeakMap<Self, { at: Float32Array; shy: Uint8Array; before: number }>()

const wear = (me: Self) => {
  let own = worn.get(me)
  if (!own) worn.set(me, (own = { at: new Float32Array(LEDGES.length).fill(-1e4), shy: new Uint8Array(LEDGES.length), before: -1 }))
  return own
}

function shown(me: Self, ledge: number[]) {
  const { x, z, yaw } = me.soon
  const col = Math.round((x + Math.sin(yaw) * BEHIND - ledge[0]) / 8) + 8
  const row = Math.round((z + Math.cos(yaw) * BEHIND - ledge[2]) / 8) + 8
  return row >= 0 && row < 17 && col >= 0 && col < 17 && ((ledge[10 + row] >> col) & 1) === 1
}

function gate(me: Self, ledge: number[]) {
  const { train, time } = me.realm
  return !!train && train.count > 0 && train.clear(ledge[0], ledge[2], 10, time - 10, 38)
}

export function pick(me: Self, allow: (ledge: number[]) => boolean, far = 58, from = 2) {
  const { soon, car } = me
  const own = wear(me)
  const pace = soon.look()
  const { position } = car
  let best = -1
  let least = 1e9
  for (let i = 0; i < LEDGES.length; i++) {
    if (i === own.before || !allow(LEDGES[i])) continue
    const [x, y, z, yaw] = LEDGES[i]
    const rail = LEDGES[i][9] === 1
    if (Math.abs(x - position.x) > 130 || Math.abs(z - position.z) > 130 || y - position.y < 0.8 || y - position.y > 26) continue
    let sum = 0
    let when = 0
    let most = 0
    let soonest = 9
    for (let n = 0; n < 6; n++) {
      const t = from + n * 0.8
      const value = soon.sees(x, y + 1.6, z, soon.after(t), far) * (1.2 - 0.07 * n)
      if (!value || soon.masked || !shown(me, LEDGES[i]) || !soon.open(x, y + 2, z, rail ? 7 : 5)) continue
      sum += value
      soonest = Math.min(soonest, n)
      if (value <= most) continue
      most = value
      when = soon.after(t)
    }
    if (soonest > 1 || sum < LEAST * (own.shy[i] ? 1.8 : 1) || (!rail && soon.nearest(x, z, pace > 3 ? soon.after(6) : 0) < 8.5)) continue
    soon.at(when)
    const face = Math.abs(wrapAngle(Math.atan2(x - soon.x, z - soon.z) - yaw))
    if (face > 2 || (rail && !gate(me, LEDGES[i]))) continue
    const cost = Math.abs(face - 0.6) * 0.6 + me.random() * 0.9 + 2.6 * Math.max(0, 1 - (me.age - own.at[i]) / 420) - sum - (rail ? 1 : 0)
    if (cost < least) {
      least = cost
      best = i
    }
  }
  if (best < 0) return null
  own.before = best
  own.at[best] = me.age
  me.ledge = best
  return LEDGES[best]
}

function learn(me: Self) {
  wear(me).shy[me.ledge] = me.seen < 1.2 ? 1 : 0
}

export function* peep(me: Self): Script {
  const ledge = pick(me, (one) => one[8] >= HIDE, 40, 2.6)
  if (!ledge) return false
  const [x, , z, yaw, , , , , , rail] = ledge
  const { body, car } = me
  const { flyer, wish } = body
  const { spot } = flyer
  const s = Math.sin(yaw)
  const c = Math.cos(yaw)
  let along = -DEPTH
  me.floor = me.eaves
  me.enter('peep')
  const px = x + s * DEPTH
  const pz = z + c * DEPTH
  me.begin(px, me.eaves(px, pz) + LOW, pz, yaw, 1)
  body.set('crouch', 1)
  flyer.pitch = 0.4
  body.pitch = 0.4
  body.fade = 0
  const slide = (goal: number, pace: number) => {
    along += clamp(goal - along, -pace * me.dt, pace * me.dt)
    flyer.velocity[0] = (x - s * along - spot[0]) / me.dt
    flyer.velocity[2] = (z - c * along - spot[2]) / me.dt
    spot[0] = x - s * along
    spot[2] = z - c * along
  }
  while (along < -0.02) {
    slide(0, lerp(3.6, 1.5, ease(-DEPTH, 0, along)))
    Object.assign(wish, { stand: 1, crouch: 1.12, droop: 0.35, perk: 0.7, pupil: 0.8, lids: 0.06 })
    me.watch(6)
    body.walk(me.dt, me.floor, 1.15)
    yield
  }
  me.tell('prowl')
  let looked = 0
  let ducked = 0
  let hailed = false
  const shy = me.random() < 0.6
  yield* hold(me, 17, (_, t) => {
    const still = Math.abs(car.speed) < 2
    if (me.plain(NEAR)) looked += me.dt
    const want = clamp(wrapAngle(me.towards(car.position.x, car.position.z) - yaw), -0.42, 0.42)
    me.turn(yaw + want, 0.5)
    const close = ease(34, 15, me.gap)
    if (shy && looked > 2.2 && looked < 3.2) ducked = 1
    else ducked = 0
    slide(ducked ? -2.6 : 0.35 * close + Math.sin(t * 0.8) * 0.16, ducked ? 5 : 1.4)
    Object.assign(wish, { stand: 1, crouch: 1.05 + close * 0.2 + ducked * 0.3, droop: 0.5 + close * 0.3, perk: ducked ? -1 : 0.8 - close * 0.8, pupil: 0.95 - close * 0.6, lids: looked > 1.2 && looked < 1.9 ? 1 : 0.02, tilt: Math.sin(t * 0.8) * 0.32 * (1 - close), hunt: close > 0.6 && !still ? 0.6 : 0, wag: 0.4 })
    me.watch(7)
    body.walk(me.dt, me.floor)
    if (me.horn > 0.96) {
      me.horn = 0.9
      me.sound('purr', 0.8, 1.2, 22)
      me.hail()
    }
    if (looked > 0.5 && !hailed) {
      hailed = true
      me.hail()
    }
    const past = (car.position.x - spot[0]) * -s + (car.position.z - spot[2]) * -c < 2
    return t > (rail ? 0.7 : 1.2) && (me.gap < (rail ? 21 : 11.5 + me.pace * 0.45) || past || looked > (still ? 9 : 5.4) || me.gap > 105)
  })
  learn(me)
  if (rail || me.random() < 0.45) {
    me.out = yaw
    if (me.scout(rail ? 0.9 : 0.55)) {
      yield* me.launch(!!rail)
      yield* me.away()
      return true
    }
  }
  if (me.random() < 0.5) {
    yield* hold(me, 0.5, () => {
      Object.assign(wish, { stand: 1, crouch: 1, grin: 1, perk: 1 })
      body.face.wink[0] = 1
      me.watch(8)
      body.walk(me.dt, me.floor)
    })
    body.face.wink[0] = 0
    yield* me.vanish()
    return true
  }
  let pace = 0.9
  while (along > -DEPTH && me.gap > 10.5) {
    pace += 4.4 * me.dt
    slide(-DEPTH - 0.6, pace)
    Object.assign(wish, { stand: 1, crouch: 1.3, droop: 0.2, perk: -0.6, hunt: 0.6 })
    me.watch(8)
    body.walk(me.dt, me.floor, 1.7)
    yield
  }
  yield* me.vanish()
  return true
}

export function* roof(me: Self): Script {
  const ledge = pick(me, (one) => one[9] !== 1, 52, 1.2)
  if (!ledge) return false
  const [x, y, z, yaw] = ledge
  const { body, car } = me
  const { wish } = body
  const { spot } = body.flyer
  if (me.field.hits(x, y + 5, z, 2, 2)) return false
  const sx = x + Math.sin(yaw) * 0.5
  const sz = z + Math.cos(yaw) * 0.5
  me.enter('roof')
  yield* me.arrive(sx, me.eaves(sx, sz) + LOW + 0.2, sz, yaw, { floor: me.eaves })
  let lean = me.random() < 0.5 ? 0.42 : -0.42
  let looked = 0
  let chirped = 0.5
  yield* hold(me, 13, (_, t) => {
    if (me.plain(NEAR)) looked += me.dt
    const want = clamp(wrapAngle(me.towards(car.position.x, car.position.z) - yaw), -0.5, 0.5)
    me.turn(yaw + want, 0.7)
    if (me.horn > 0.96) {
      lean = -lean
      me.sound('call', 0.95, me.dice(0.95, 1.2), 32)
      me.hail(0.8)
      me.horn = 0.9
    }
    chirped -= me.dt
    if (chirped < 0) {
      chirped = me.dice(1.8, 3)
      lean = -lean
      me.sound('purr', 0.8, me.dice(0.9, 1.25), 26)
      me.hail()
    }
    Object.assign(wish, { stand: 1, sit: 1, crouch: 0, tilt: lean, perk: 1, pupil: 1, wag: 0.35, brow: 0.5, grin: looked > 3 ? 0.9 : 0.3, jaw: me.horn > 0.3 ? Math.abs(Math.sin(me.horn * 9)) * 0.35 : 0 })
    me.watch(5)
    me.stand()
    const past = (car.position.x - spot[0]) * -Math.sin(yaw) + (car.position.z - spot[2]) * -Math.cos(yaw) < 1
    return t > 1.4 && (looked > (me.pace < 2 ? 8 : 5.6) || me.gap < 13 + me.pace * 0.75 || past || me.gap > 110)
  })
  learn(me)
  me.tell('play')
  if (me.random() < 0.5 && me.scout(0.55)) {
    yield* me.launch()
    yield* me.away()
    return true
  }
  yield* hold(me, 0.55, () => {
    Object.assign(wish, { stand: 1, sit: 1, perk: 1, grin: 1, pupil: 1, tilt: lean })
    body.face.wink[lean > 0 ? 0 : 1] = 1
    me.watch(6)
    me.stand()
  })
  body.face.wink.fill(0)
  yield* me.vanish()
  return true
}
