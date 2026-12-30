import { clamp, ease, lerp, wrapAngle } from '../../../math.ts'
import { CLOAK, LOW, M, RISEN, V, type Script, type Self } from '../self.ts'
import { block, loom } from './land.ts'
import { hold, overhead, race, sweep } from './sky.ts'

const NAME = { x: -0.5, z: 36.6, turn: 0.2, top: 17.28 } as const
const NEAR = 14
const FAR = 62
const HUNCHED = { stand: 1, crouch: 1.25, spread: 0, cloak: 1, power: 0, glow: 1.6, slant: 1, squint: 0.4, snarl: 0.5, pupil: 0, perk: -0.2, tuck: 0 }

export function answer(me: Self) {
  if (me.horn > 0.96) {
    me.horn = 0.9
    me.roar(1)
    me.body.spring(-5)
    me.tell('answer')
  }
  return me.horn > 0.2 && me.horn <= 0.9 ? Math.sin(clamp((0.9 - me.horn) / 0.7, 0, 1) * Math.PI) : 0
}

export function* stare(me: Self, seconds: number, each?: (k: number, t: number) => unknown): Script {
  const over = me.masked ? 1 : 0
  return yield* hold(me, seconds, (k, t) => {
    const loud = answer(me)
    Object.assign(me.wish, CLOAK, { crouch: 0.85 - 0.75 * over, jaw: 0.08 + 0.05 * Math.sin(t * 17) + loud, snarl: 0.55 + 0.45 * loud, rear: Math.max(0.4 * over, 0.3 * loud) })
    if (me.floor === me.earth) me.turn(me.towards(me.car.position.x, me.car.position.z), 1.1)
    me.glare(6)
    me.stand()
    return each?.(k, t)
  })
}

export function* bellow(me: Self, seconds: number, { bolts = 2, rear = 0.5, each = null as (() => unknown) | null } = {}): Script {
  const { body, volt } = me
  const { spot, yaw } = body.flyer
  me.roar(1)
  body.spring(-7)
  let next = 0.2
  let left = me.realm.calm ? Math.min(1, bolts) : bolts
  let side = me.random() < 0.5 ? -1 : 1
  return yield* hold(me, seconds, (k, t) => {
    const loud = ease(0, 0.14, k) * (1 - ease(0.8, 1, k))
    Object.assign(me.wish, RISEN, { jaw: loud, rear: rear * loud, lean: -0.3 * loud })
    body.charge = 0.7 * loud
    me.hum = 0.8 * loud
    if (me.floor === me.earth) me.turn(me.towards(me.car.position.x, me.car.position.z), 0.8)
    me.glare(6)
    me.stand()
    if (left > 0 && t > next) {
      left--
      next += me.dice(0.32, 0.5)
      const lean = side * me.dice(0.3, 0.75)
      side = -side
      const x = spot[0] + Math.sin(yaw + lean) * (13 * M + 4)
      const z = spot[2] + Math.cos(yaw + lean) * (13 * M + 4)
      const y = me.earth(x, z)
      volt.strike(x, y, z, { wide: 0.5 + 0.6 * M, forks: 5, life: 0.38 })
      me.crack(0.8, x, y, z)
      me.flash(x, y + 5 * M, z, 1)
      volt.shower(x, y + 0.3, z, 14, 12 * V, 0.1 + 0.1 * M)
    }
    return each?.()
  })
}

function claw(me: Self, struck: boolean[], top: number) {
  const { feet } = me.body
  for (let i = 0; i < 2; i++) {
    const { x, y, z, t } = feet[i]
    if (struck[i] || t < 0.96 || y < top - 0.4) continue
    struck[i] = true
    me.sound('thump', 0.9, 0.7, 60, x, y, z)
    me.volt.shower(x, y + 0.1, z, 10, 9 * V, 0.06 + 0.06 * M, 0.8)
    for (let k = 0; k < 4; k++) me.realm.mist.dust(x, y, z, me.dice(-3, 3), me.dice(-1, 1.6), me.dice(1, 4), 0.2, 1.1)
    if (!me.realm.calm) me.realm.joined?.rig.kick(0.16)
  }
}

export function* unfurl(me: Self, seconds: number, each?: () => unknown): Script {
  const { body, realm, spot } = me
  me.sound('unfold', 1, 0.72, 120)
  me.gust(1.3)
  body.spring(-6)
  const s = Math.sin(body.flyer.yaw)
  const c = Math.cos(body.flyer.yaw)
  for (let i = 0; i < (realm.calm ? 4 : 14); i++) {
    const own = (i % 2 ? 1 : -1) * me.dice(4, 17) * M
    realm.mist.puff(spot[0] + c * own, spot[1] + me.dice(-1, 5) * M, spot[2] - s * own, -s * 9 * V + c * own * 0.3, 1, -c * 9 * V - s * own * 0.3, (0.5 + me.random()) * M + 0.3, 0.9, i * 0.012)
  }
  return yield* hold(me, seconds, (k) => {
    Object.assign(me.wish, RISEN, { jaw: 0.12, snarl: 0.6, spread: 1, rear: 0.2 * k })
    me.glare(7)
    me.stand()
    return each?.()
  })
}

function* overture(me: Self): Script {
  const { body, realm, car, soon } = me
  const { wish } = body
  const row = (realm.joined as any)?.blast?.letters
  if (!row || row.down > 2 || car.afloat) return false
  const { position: eye } = realm.ctx.camera
  const c = Math.cos(NAME.turn)
  const s = Math.sin(NAME.turn)
  soon.look()
  soon.at(2.4)
  const out = (soon.z - NAME.z) * c - (soon.x - NAME.x) * s
  const lean = Math.atan2(eye.x - NAME.x, eye.z - NAME.z)
  if (out < NEAR || out > FAR || Math.abs(wrapAngle(lean - soon.yaw)) > 0.42 || Math.abs(wrapAngle(lean - realm.view)) > 0.42) return false
  const along = clamp(((soon.x - NAME.x) * c + (soon.z - NAME.z) * s) * 0.25, -4, 4)
  const x = NAME.x + c * along
  const z = NAME.z + s * along
  const front = Math.PI - NAME.turn
  const yaw = front + clamp(wrapAngle(Math.atan2(x - soon.x, z - soon.z) - front), -0.3, 0.3)
  const bx = Math.sin(yaw)
  const bz = Math.cos(yaw)
  me.enter('debut')
  me.grand = true
  me.brink(x, NAME.top, z, yaw)
  me.alert(x, z, NAME.top + 5, 4)
  const near = () => me.gap < 10 + 7 * M
  const px = x + bx * 8 * M
  const pz = z + bz * 8 * M
  yield* me.arrive(px, me.sill(px, pz) + LOW, pz, yaw, { floor: me.sill, pose: HUNCHED })
  me.scare(x, z, 4)
  const struck = [false, false]
  me.growl(1, 0.9, 90)
  const rise = yield* hold(me, 1.1, (k) => {
    me.step(x + bx * 3.1 * M, z + bz * 3.1 * M, 6 * M)
    Object.assign(wish, CLOAK, { spread: 0.05, crouch: lerp(1.25, 0, ease(0.1, 0.9, k)), glow: 1.5 + 0.5 * k, jaw: 0.12 * k })
    me.glare(8)
    me.stand(1.8)
    claw(me, struck, NAME.top)
    me.backlight(0.35 + 0.25 * k)
    return near()
  })
  const soonOver = rise || (yield* unfurl(me, 0.7, near)) || (yield* stare(me, 0.45, near))
  if (!soonOver) yield* bellow(me, 1.35, { bolts: 3, each: near })
  me.tell('debut')
  return yield* overhead(me)
}

export function* debut(me: Self, loose = false): Script {
  if (yield* overture(me)) return true
  if (yield* loom(me)) return true
  if (yield* block(me)) return true
  if (!loose) return false
  return (yield* sweep(me, true)) || (yield* race(me)) || (yield* sweep(me))
}
