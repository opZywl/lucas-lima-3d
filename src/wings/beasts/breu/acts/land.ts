import { ease, lerp } from '../../../math.ts'
import { CLOAK, LOW, M, TALL, type Floor, type Script, type Self } from '../self.ts'
import { breathe } from './breath.ts'
import { hold, leap, omen, overhead, race } from './sky.ts'
import { answer, bellow, stare, unfurl } from './strike.ts'

export function* block(me: Self): Script {
  const { body, car, spot, soon, field } = me
  const pace = soon.look()
  if (car.afloat || pace > 29) return false
  const stage = (time: number) => me.stage(18 * M + 6 + me.pace * 2.55, 24 * M + 8 + me.pace * 3.5, { time, hold: me.pace > 3 ? 1 : 2.4 })
  if (!stage(pace > 3 ? 2.5 : 0.3)) return false
  me.enter('block')
  me.grand = true
  yield* omen(me, 1.2)
  soon.look()
  soon.at(1.2)
  const { place } = me
  const far = Math.hypot(place.x - soon.x, place.z - soon.z)
  const front = (place.x - soon.x) * -Math.sin(soon.yaw) + (place.z - soon.z) * -Math.cos(soon.yaw)
  if ((far < 18 * M + 5 + me.pace || front < far * 0.8 || far > 70 * M + 20 + me.pace) && !stage(me.pace > 3 ? 1.2 : 0.3)) return yield* me.pace > 6 ? race(me) : me.vanish()
  const { x, y, z, yaw } = place
  yield* me.plunge(x, y, z, yaw)
  me.guarded = true
  const passed = () => (car.position.x - spot[0]) * me.ux + (car.position.z - spot[2]) * me.uz > -2
  const close = () => {
    const dx = spot[0] - car.position.x
    const dz = spot[2] - car.position.z
    const flat = Math.hypot(dx, dz) || 1
    const closing = (car.velocity.x * dx + car.velocity.z * dz) / flat
    return passed() || (closing > 1 && flat < 9 * M + 5 + closing * 1.15)
  }
  me.sound('snort', 1, me.stray(0.9, 1), 90)
  let cut = yield* stare(me, me.pace > 3 ? 0.9 : 1.4, (k) => {
    body.charge = 0.55 * ease(0.35, 1, k)
    return close()
  })
  const dx = car.position.x - spot[0]
  const dz = car.position.z - spot[2]
  const flat = Math.hypot(dx, dz) || 1
  const reach = Math.min(21 * M + 1, flat - 8 - 1.7 * me.pace)
  if (!cut && reach > 15.5 * M) {
    const face = Math.atan2(-dx, -dz)
    const way = me.random() < 0.5 ? 1 : -1
    cut = !(yield* breathe(me, 1.15, (k, out) => {
      const turn = face + way * lerp(-0.42, 0.42, k)
      out[0] = spot[0] - Math.sin(turn) * reach
      out[2] = spot[2] - Math.cos(turn) * reach
      out[1] = field.floor(out[0], out[2]) + 0.05
    }, () => {
      Object.assign(body.wish, CLOAK, { crouch: 0.5 })
      me.stand()
      return close()
    }, 0.55))
    if (!cut) me.tell('breath')
  }
  if (!cut) cut = yield* bellow(me, 1.25, { bolts: 1, rear: 0.35, each: close })
  body.charge = 0
  if (!cut && me.pace > 3) yield* stare(me, 1.6, close)
  me.tell('block')
  if (!passed()) return yield* overhead(me)
  yield* stare(me, 0.4)
  return yield* me.vanish()
}

export function* loom(me: Self): Script {
  const { body, soon, realm, spot } = me
  const { wish } = body
  const pace = soon.look()
  if (me.car.afloat || pace > 25) return false
  const lead = pace > 3 ? pace * 1.4 : 0
  if (!me.crest(11 * M + 7 + lead * 1.7, 58 * M + 14 + lead * 1.4, { time: pace > 3 ? 1.1 : 0.3, hold: 1.8, behind: 2.8 * M, broad: 4.4 })) return false
  const { x, y, z, yaw } = me.place
  me.enter('loom')
  me.grand = true
  let sink = 6.4 * M
  const floor: Floor = (px, pz) => me.sill(px, pz) - sink
  me.alert(x, z, y + 4, 3.4)
  yield* me.arrive(x, floor(x, z) + LOW, z, yaw, { floor, pose: { ...CLOAK, crouch: 1.25, spread: 0 } })
  me.growl(1, 0.84, 100)
  const up = (by: number) => {
    const step = Math.min(sink, by)
    sink -= step
    body.carry(0, step, 0)
  }
  const near = () => me.gap < 9 + 7 * M || me.lofty
  let cut = yield* hold(me, 1.7, (k) => {
    up(((6.4 * M) / 1.35) * me.dt * (0.6 + 0.8 * k))
    Object.assign(wish, CLOAK, { spread: 0, crouch: lerp(1.25, 0.2, ease(0.2, 1, k)), glow: 1.4 + 0.6 * k, jaw: 0.1 + answer(me) })
    me.glare(7)
    me.stand(1.4)
    if (k < 0.7 && me.scatter() < me.dt * 20) realm.mist.dust(spot[0] + me.stray(-5, 5) * M, y, spot[2] + me.stray(-2, 2) * M, 0, me.stray(-1, 1), 0, 0.16 + 0.1 * M, 1.3)
    return near()
  })
  me.floor = me.sill
  cut ||= yield* stare(me, 0.7, near)
  cut ||= yield* unfurl(me, 0.6, near)
  cut ||= yield* bellow(me, 1.35, { bolts: 2, each: near })
  me.tell('loom')
  if (me.gap < 70 * M + 12) return yield* overhead(me)
  yield* stare(me, 0.5)
  return yield* me.vanish()
}

export function* peak(me: Self): Script {
  const { body, soon, realm } = me
  const { wish } = body
  const pace = soon.look()
  if (pace > 27) return false
  const time = pace > 3 ? 2 : 0.4
  if (!me.perch(24 * M + 14, 150 * M + 24, { time, hold: 5 }) && !me.crest(28 * M + 14, 118 * M + 24, { time, hold: 5, behind: 0.6 * M, least: 0.05, broad: 2.6, sky: true })) return false
  const { x, y, z, yaw } = me.place
  me.enter('peak')
  me.grand = true
  me.alert(x, z, y + 4, 3)
  yield* me.arrive(x, me.cap(x, z) + LOW, z, yaw, { floor: me.cap })
  const near = () => me.lofty
  let cut = yield* hold(me, 1.6, (_, t) => {
    Object.assign(wish, CLOAK, { jaw: 0.1 + answer(me), crouch: 0.5 })
    me.watch(4)
    body.wish.lean = 0.06 * Math.sin(t * 1.4)
    me.stand()
    return near()
  })
  cut ||= yield* unfurl(me, 0.7, near)
  const s = Math.sin(yaw)
  const c = Math.cos(yaw)
  const { position: eye } = realm.ctx.camera
  const side = Math.sign((eye.x - x) * c - (eye.z - z) * s) || 1
  cut ||= !(yield* breathe(me, 1.4, (k, out) => {
    const turn = lerp(-0.7, 0.7, k) * side
    out[0] = x - Math.sin(yaw + turn) * 27 * M
    out[1] = y + (TALL / M + 7 + 7 * Math.sin(k * Math.PI)) * M
    out[2] = z - Math.cos(yaw + turn) * 27 * M
  }, () => {
    Object.assign(wish, { stand: 1, spread: 1, cloak: 0, crouch: -0.1, hunt: 1 })
    me.stand()
    return near()
  }, 0.55))
  me.tell('peak')
  if (!cut) yield* stare(me, 0.9, near)
  if (me.gap < 130 * M + 20 && !me.car.afloat) return yield* overhead(me)
  yield* leap(me, 1.2)
  return yield* me.away(1)
}
