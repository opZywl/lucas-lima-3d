import { ease } from '../../../math.ts'
import { LOW } from '../body.ts'
import type { Script, Self } from '../self.ts'
import { hold } from './sky.ts'

const CLOAK = { stand: 1, crouch: 1.15, spread: 1, cloak: 1, glow: 1.5, slant: 1, squint: 0.45, snarl: 0.5, jaw: 0.1, pupil: 0, perk: -0.2, hunt: 0.7, grin: 0 }
const RISEN = { stand: 1, crouch: -0.15, spread: 1, cloak: 1, glow: 2, slant: 1, squint: 0.3, snarl: 1, pupil: 0, perk: -0.6, hunt: 1, grin: 0 }
const NEARBY = 34

export function* stare(me: Self, seconds: number, each?: (k: number, t: number) => unknown): Script {
  return yield* hold(me, seconds, (k, t) => {
    Object.assign(me.wish, CLOAK, { jaw: 0.08 + 0.05 * Math.sin(t * 19) })
    me.turn(me.towards(me.car.position.x, me.car.position.z), 1.6)
    me.glare(7)
    me.stand()
    return each?.(k, t)
  })
}

export function* bellow(me: Self, seconds: number, { bolt = true, rear = 0.55 } = {}): Script {
  const { body, volt } = me
  const { spot, yaw } = body.flyer
  me.sound('roar', 1, me.dice(0.94, 1.02), 90)
  body.spring(-6)
  let struck = !bolt
  return yield* hold(me, seconds, (k, t) => {
    const loud = ease(0, 0.12, k) * (1 - ease(0.78, 1, k))
    Object.assign(me.wish, RISEN, { jaw: loud, rear: rear * loud, lean: -0.3 * loud })
    body.charge = 0.62 * loud
    me.hum = 0.75 * loud
    me.turn(me.towards(me.car.position.x, me.car.position.z), 1.2)
    me.glare(7)
    me.stand()
    if (struck || t < 0.24) return
    struck = true
    const side = me.dice(0.35, 0.8) * (me.random() < 0.5 ? -1 : 1)
    const x = spot[0] + Math.sin(yaw + side) * 8
    const z = spot[2] + Math.cos(yaw + side) * 8
    const y = me.floor(x, z)
    volt.strike(x, y, z, { wide: 0.7, life: 0.36 })
    me.crack(0.8, x, y, z)
    me.flash(x, y + 4, z, 1)
    volt.shower(x, y + 0.3, z, 14, 10, 0.14)
  })
}

export function* debut(me: Self, loose = false): Script {
  const { soon, spot } = me
  const pace = soon.look()
  const lead = pace > 3 ? pace * 1.5 : 0
  if (!me.stage(9.5 + lead, (loose ? 19 : 14) + lead * 1.2, { hold: pace > 3 ? 1.4 : 0, loose })) return false
  const { x, y, z, yaw } = me.place
  me.enter('debut')
  me.hush(6)
  yield* me.arrive(x, y + LOW, z, yaw)
  me.guarded = true
  me.growl(1, 0.94, 40)
  yield* stare(me, 1.25, () => me.backlight(0.5))
  yield* bellow(me, 1.35)
  yield* stare(me, 0.35)
  me.tell('strike')
  const [ax, , az] = spot
  yield* me.vanish()
  me.hush(1.1)
  me.cheer(ax, az, 0.7)
  return true
}

export function* strike(me: Self): Script {
  const { soon, car, spot } = me
  const pace = soon.look()
  const quick = pace > 3
  const side = me.random() < 0.5 ? 1 : -1
  const found = quick
    ? me.ahead(11 + pace * 1.5, 22 + pace * 1.8, { time: 0.5, beside: 3.6, wide: 8.5, room: 2.6, slope: 1, tries: 40, side, from: 0.6, to: 3, least: 1.2 }) ||
      me.ahead(11 + pace * 1.5, 24 + pace * 2, { time: 0.5, beside: 3.6, wide: 12, room: 2.6, slope: 1.2, tries: 40, from: 0.6, to: 3, least: 1.1 })
    : me.stage(9.5, 16)
  if (!found) return false
  const { x, y, z, yaw } = me.place
  me.enter('strike')
  yield* me.arrive(x, y + LOW, z, yaw)
  me.guarded = true
  let growled = false
  let near = 1e9
  let roared = false
  const passed = () => (car.position.x - spot[0]) * me.ux + (car.position.z - spot[2]) * me.uz > 3 || me.gap > near + 16
  yield* stare(me, quick ? 7 : 2.4, () => {
    near = Math.min(near, me.gap)
    if (!growled && me.gap < NEARBY) {
      growled = true
      me.growl()
    }
    return quick && (passed() || (!roared && me.gap < 19))
  })
  if (me.gap < 40 && !passed()) {
    roared = true
    yield* bellow(me, 1.2, { bolt: me.random() < 0.6 })
    yield* stare(me, quick ? 4 : 0.6, () => quick && passed())
  }
  me.tell('strike')
  yield* me.vanish()
  return true
}
