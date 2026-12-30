import { CLOAK, M, V, type Script, type Self } from '../self.ts'
import { hold } from './sky.ts'
import { bellow } from './strike.ts'

const TANGLED = 1.25

export function* snared(me: Self, seconds: number): Script {
  const { body, snare, volt } = me
  const { flyer, wish } = body
  me.enter('snared')
  snare.hold(flyer, Math.min(seconds, TANGLED), me.random() < 0.5 ? -1 : 1)
  me.tell('netted')
  me.growl(1, 1.05, 120)
  let spit = 0.2
  while (!snare.update(flyer, me.dt)) {
    const t = me.clock
    const last = snare.left < 0.6
    Object.assign(wish, { power: 0.6 + Math.abs(Math.sin(t * 6)) * 0.5, tuck: 0.6, slant: 1, pupil: 0, jaw: 0.3 + 0.3 * Math.sin(t * 9), snarl: 1, perk: -0.8, pace: 1.8, fork: last ? 1 : 0.3, glow: last ? 2 : 1 })
    me.watch(6)
    body.charge = last ? 1 - snare.left / 0.6 : 0.2
    me.hum = last ? 1 : 0.5
    spit -= me.dt
    if (spit < 0) {
      spit = me.dice(0.08, 0.2)
      volt.shower(me.spot[0], me.spot[1] + M, me.spot[2], 4, 9 * V, 0.06 + 0.1 * M)
      body.flicker(1.2)
    }
    yield
  }
  me.hum = body.charge = 0
  body.bolt = 1
  const [x, y, z] = me.spot
  volt.shower(x, y + M, z, 30, 20 * V, 0.08 + 0.12 * M)
  me.flash(x, y + 3 * M, z, 1)
  me.soot(x, y, z, 12, 12 * V)
  for (let i = 0; i < 6; i++) {
    const turn = i * 1.047 + me.random() * 0.6
    volt.bolt((out) => {
      out[0] = me.spot[0]
      out[1] = me.spot[1] + 2 * M
      out[2] = me.spot[2]
    }, (out) => {
      out[0] = x + Math.cos(turn) * 22 * M
      out[1] = Math.max(y + (3 + (i % 3) * 5) * M, 0)
      out[2] = z + Math.sin(turn) * 22 * M
    }, { wide: 0.2 + 0.4 * M, forks: 2, life: 0.32 })
  }
  me.crack(1)
  me.roar(1, 1.02)
  me.tell('loose')
  me.enter('rise')
  const s = Math.sin(flyer.yaw)
  const c = Math.cos(flyer.yaw)
  yield* hold(me, 1.8, (_, t) => {
    const out = Math.min(18, 3 + t * 9)
    const lift = 13 - Math.min(7, t * 4)
    flyer.join(me.spot[0] - s * out * 0.4, me.spot[1] + lift * 0.4, me.spot[2] - c * out * 0.4, -s * out, lift, -c * out, flyer.yaw, me.dt, 1)
    Object.assign(wish, { power: 1.25, slant: 1, snarl: 1, glow: 2, jaw: t < 0.9 ? 1 - t : 0, pace: 1.2 })
    body.ahead(me.dt, 0, 0.25)
  })
  flyer.release()
  yield* me.away(1)
  return true
}

export function* rouse(me: Self, x: number, z: number): Script {
  const { body } = me
  me.enter('rouse')
  body.spring(8)
  me.growl(1, 1, 120)
  yield* hold(me, 0.5, () => {
    Object.assign(body.wish, CLOAK, { crouch: 0.4, snarl: 1, jaw: 0.3 })
    body.look(x, me.earth(x, z) + 1, z, me.dt, 9)
    me.stand()
  })
  yield* bellow(me, 1.2, { bolts: 2 })
  me.tell('rouse')
  return yield* me.vanish()
}
