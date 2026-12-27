import type { Script, Self } from '../self.ts'
import { hold } from './sky.ts'

export function* snared(me: Self, seconds: number): Script {
  const { body, snare, volt } = me
  const { flyer, wish } = body
  me.enter('snared')
  snare.hold(flyer, seconds, me.random() < 0.5 ? -1 : 1)
  me.tell('netted')
  let spit = 0.5
  while (!snare.update(flyer, me.dt)) {
    const t = me.clock
    const last = snare.left < 0.7
    Object.assign(wish, { power: 0.3 + Math.abs(Math.sin(t * 7)) * 0.4, tuck: 0.85, slant: 0.9, pupil: 0.1, jaw: Math.max(0, Math.sin(t * 5)), snarl: 0.8, perk: -0.8, pace: 2.4, fork: last ? 1 : 0, glow: last ? 1.6 : 0.4 })
    me.watch(6)
    body.charge = last ? 1 - snare.left / 0.7 : 0
    me.hum = last ? 1 : 0.25
    spit -= me.dt
    if (spit < 0) {
      spit = me.dice(0.25, 0.6)
      volt.spark(me.spot[0], me.spot[1] + 1, me.spot[2], me.dice(-5, 5), me.dice(2, 6), me.dice(-5, 5), 0.14, 0.5)
      body.flicker(1.2)
    }
    yield
  }
  me.hum = body.charge = 0
  body.bolt = 1
  const [x, y, z] = me.spot
  volt.shower(x, y + 1, z, 26, 13, 0.18)
  for (let i = 0; i < 5; i++) {
    const turn = i * 1.257 + me.random()
    volt.bolt((out) => {
      out[0] = me.spot[0]
      out[1] = me.spot[1] + 0.8
      out[2] = me.spot[2]
    }, (out) => {
      out[0] = x + Math.cos(turn) * 8
      out[1] = y + 3 + (i % 2) * 2.4
      out[2] = z + Math.sin(turn) * 8
    }, { wide: 0.24, forks: 2, life: 0.3 })
  }
  me.crack(0.8)
  me.sound('roar', 0.9, 1.1, 60)
  me.tell('loose')
  me.enter('rise')
  const s = Math.sin(flyer.yaw)
  const c = Math.cos(flyer.yaw)
  yield* hold(me, 1.8, (_, t) => {
    const out = Math.min(16, 3 + t * 7)
    const lift = 10 - Math.min(5, t * 3)
    flyer.join(me.spot[0] - s * out * 0.4, me.spot[1] + lift * 0.4, me.spot[2] - c * out * 0.4, -s * out, lift, -c * out, flyer.yaw, me.dt, 1)
    Object.assign(wish, { power: 1.25, stars: 1, slant: 0.6, jaw: t < 0.6 ? 0.8 : 0, pace: 1.35 })
    body.ahead(me.dt, 0, 0.25)
  })
  flyer.release()
  yield* me.away(1)
  return true
}

export function* startle(me: Self): Script {
  const { body, volt } = me
  const { wish } = body
  me.enter('startle')
  body.spring(9)
  body.flicker(2)
  me.sound('snort', 0.9, 1.25, 30)
  yield* hold(me, 0.5, () => {
    Object.assign(wish, { stand: 1, crouch: -0.1, perk: -1, pupil: 1, brow: 1, arch: 0.7, fork: 0.6 })
    me.watch(12)
    me.stand()
  })
  const { spot } = me
  const s = Math.sin(body.flyer.yaw)
  const c = Math.cos(body.flyer.yaw)
  for (let i = 0; i < 8; i++) volt.spark(spot[0], spot[1] + 1.6, spot[2], me.dice(-4, 4), me.dice(2, 6), me.dice(-4, 4), 0.1, 0.5)
  me.tell('startle')
  if (me.floor === me.earth && me.level(spot[0] + s * 7, spot[2] + c * 7, 2.8, 1.6)) yield* me.hop(spot[0] + s * 7, spot[2] + c * 7, 2.6, 0.5, me.earth, body.flyer.yaw)
  yield* hold(me, 0.6, () => {
    Object.assign(wish, { stand: 1, crouch: 0.9, slant: 0.7, perk: -0.6, squint: 0.3 })
    me.watch(8)
    me.stand()
  })
  yield* me.vanish()
  return true
}
