import { closed, nearest, nears } from '../../../closed.ts'
import { clamp, wrapAngle } from '../../../math.ts'
import { M, type Script, type Self } from '../self.ts'
import { hold, leap } from './sky.ts'

const SOON = 2.2
const ROOM = 20
const NOSE = 1.6
const WING = 12
const LEADS = [2, 4, 6]
const PACE = 26
const TURN = 0.8
const SWING = 1.5
const REACH = 60
const LIFTS = [14, 34]
const CLIMB = 0.36
const DONE = 0.35
const LONGEST = 6
const CRY = 0.7
const LOUD = 1.6
const STEP = 0.25
const TRY = 3.75
const LENS = 16
const SIGHT = 0.6
const WORST = 8

export const barred = ({ car }: Self) => nears(car.position.x, car.position.z, car.velocity.x, car.velocity.z, SOON, ROOM)

export const facing = ({ spot, body }: Self) => body.fade < 1 && nears(spot[0], spot[2], body.flyer.velocity[0], body.flyer.velocity[2], NOSE, WING)

export const leads = ({ soon }: Self) => {
  soon.look()
  for (const time of LEADS) {
    const { x, z } = soon.at(time)
    if (closed(x, z, ROOM)) return true
  }
  return false
}

const outwards = (x: number, z: number) => {
  const wall = nearest(x, z)
  return Math.atan2(-wall.x, -wall.z)
}

const swing = (yaw: number, out: number, side: number) => {
  const rest = wrapAngle(out - yaw)
  return Math.sign(rest) === side || Math.abs(rest) < SWING ? clamp(rest, -SWING, SWING) : side * SWING
}

function price(me: Self, yaw: number, out: number, side: number, lift: number) {
  const { field, car, realm } = me
  const { position: eye } = realm.ctx.camera
  let [x, y, z] = me.spot
  let cost = lift > LIFTS[0] ? 0.5 : 0
  for (let t = STEP; t <= TRY; t += STEP) {
    yaw += clamp(swing(yaw, out, side) * 2, -TURN, TURN) * STEP
    x -= Math.sin(yaw) * PACE * STEP
    y += CLIMB * lift * STEP
    z -= Math.cos(yaw) * PACE * STEP
    const ex = eye.x + car.velocity.x * t
    const ez = eye.z + car.velocity.z * t
    const far = Math.hypot(x - ex, y - eye.y, z - ez)
    if (closed(x, z)) cost += 0.4 + 0.1 * nearest(x, z).deep
    if (field.hits(x, y, z, 9 * M, 4 * M)) cost += 3
    if (far < LENS) cost += 4
    else if (Math.abs(wrapAngle(Math.atan2(ex - x, ez - z) - realm.view)) < SIGHT) cost -= 1
  }
  return cost
}

function* bank(me: Self, out: number, side: number, lift: number): Script {
  const { body } = me
  const { flyer, wish } = body
  const { spot } = flyer
  body.extra.force = true
  flyer.release()
  let called = false
  let beat = 0
  yield* hold(me, LONGEST, (_, t) => {
    const go = swing(flyer.yaw, out, side)
    const face = flyer.yaw + go
    flyer.haste = 1.2
    flyer.steer(spot[0] - Math.sin(face) * REACH, spot[1] + lift, spot[2] - Math.cos(face) * REACH, PACE, me.dt)
    if (!called && t > CRY) {
      called = true
      me.roar(1, 0.92)
      me.tell('spurn')
    }
    beat -= me.dt
    if (beat < 0) {
      beat = 0.95
      me.flap(1)
    }
    const loud = called ? Math.sin(clamp((t - CRY) / LOUD, 0, 1) * Math.PI) : 0
    Object.assign(wish, { stand: 0, power: 1, hunt: 0.6, glow: 1.6 + 0.4 * loud, snarl: 0.5 + 0.5 * loud, jaw: loud, perk: -0.5 })
    me.watch(6)
    me.brush()
    return Math.abs(go) < DONE && t > CRY + LOUD
  })
  flyer.haste = 1
  body.extra.force = false
  return yield* me.away(2.4)
}

export function* spurn(me: Self): Script {
  const { body, spot } = me
  me.enter('spurn')
  me.grand = me.parting = true
  if (body.standing > 0.5) yield* leap(me, 0.7)
  const out = outwards(spot[0], spot[2])
  const ways = LIFTS.flatMap((lift) => [1, -1].map((side) => ({ side, lift, cost: price(me, body.flyer.yaw, out, side, lift) })))
  const best = ways.reduce((a, b) => (b.cost < a.cost ? b : a))
  if (best.cost > WORST) {
    me.roar(1, 0.92)
    return yield* me.vanish()
  }
  return yield* bank(me, out, best.side, best.lift)
}
