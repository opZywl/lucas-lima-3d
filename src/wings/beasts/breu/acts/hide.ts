import type { Self, Script } from '../self.ts'
import { hold } from './sky.ts'

const HIGH = 5.2

const due = (me: Self) => {
  const { position, velocity } = me.car
  const dx = me.spot[0] - position.x
  const dz = me.spot[2] - position.z
  const flat = Math.hypot(dx, dz) || 1
  return (flat - 5) / Math.max(1, (velocity.x * dx + velocity.z * dz) / flat)
}

const nook = { air: false }

function seek(me: Self, side: number) {
  const { soon, field, car, place } = me
  const pace = soon.look()
  nook.air = false
  if (!car.afloat && me.ahead(13 + pace * 0.6, 25 + pace, { time: 1, side, beside: 4.2, wide: 14, room: 3, slope: 1, from: 1, to: 3, least: 1.2, tries: 26 })) return true
  soon.at(1)
  const { x, z, yaw } = soon
  const base = car.afloat ? 0 : car.position.y
  const s = Math.sin(yaw)
  const c = Math.cos(yaw)
  for (let i = 0; i < 16; i++) {
    const long = me.dice(17, 26) + pace * 0.7
    const own = side * me.dice(6, 13)
    const px = x - s * long + c * own
    const pz = z - c * long - s * own
    const y = field.lowest(px, pz, 6.5, 2.6, base + HIGH)
    if (y > base + 9 || !me.sightly(px, y, pz) || (!car.afloat && me.worth(px, y, pz, 1, 3) < 1.2)) continue
    place.x = px
    place.y = y
    place.z = pz
    place.yaw = Math.atan2(px - x, pz - z)
    nook.air = true
    return true
  }
  return false
}

export function* hide(me: Self): Script {
  const { body, car, volt } = me
  const { wish } = body
  if (me.pace < 4 || me.pace > 28) return false
  let side = me.random() < 0.5 ? 1 : -1
  if (!seek(me, side)) {
    side = -side
    if (!seek(me, side)) return false
  }
  me.enter('hide')
  const most = me.random() < 0.5 ? 3 : 4
  let shown = 0
  while (shown < most) {
    const { x, y, z, yaw } = me.place
    const { air } = nook
    const last = shown === most - 1
    const pose = last ? 2 : shown % 2
    const lean = side
    yield* me.arrive(x, air ? y : y + 1.7, z, yaw, air ? { standing: 0 } : {})
    shown++
    me.guarded = !air
    me.sound(last ? 'call' : 'purr', 0.95, 1.05 + shown * 0.12, 34)
    if (last) {
      volt.shower(x, me.spot[1] + 2.4, z, 16, 7, 0.4)
      body.spring(6)
    }
    yield* hold(me, last ? 2.4 : 2, (_, t) => {
      const face = me.towards(car.position.x, car.position.z)
      if (air) {
        me.hover(x, y + Math.sin(t * 2.4) * 0.5, z, 0, 0, face, 0.8)
        Object.assign(wish, { power: 0.95, flare: 0.6, stars: 1.2 })
      } else {
        me.turn(face, 1.4)
        me.stand()
      }
      if (pose === 0) Object.assign(wish, { sit: 1, tilt: 0.42 * lean, perk: 1, pupil: 1, wag: 0.6, brow: 0.7, grin: 0.5 })
      else if (pose === 1) Object.assign(wish, { bow: 1, wag: 1.2, perk: 1, pupil: 1, grin: 1, tilt: -0.3 * lean, jaw: 0.22 + Math.sin(t * 13) * 0.1 })
      else Object.assign(wish, { spread: 1, stars: 1.4, rear: 0.22, perk: 1, pupil: 1, grin: 1, jaw: 0.4 * Math.max(0, 1 - t), glow: 0.6 })
      if (!air) wish.stand = 1
      me.watch(9)
      return t > 0.7 && due(me) < 1.2
    })
    if (last || me.pace < 2) break
    side = -side
    if (seek(me, side)) continue
    side = -side
    if (!seek(me, side)) break
  }
  me.tell(shown > 2 ? 'hide' : 'play')
  yield* me.leave()
  return true
}
