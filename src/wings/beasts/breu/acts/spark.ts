import { TAU, ease, wrapAngle } from '../../../math.ts'
import { M, V, type Script, type Self } from '../self.ts'
import { hold } from './sky.ts'

export const LAMP = { x: 240, y: 36.3, z: 342 } as const
const AWAY = 12 + 13 * M

export function* lantern(me: Self): Script {
  const { body, car, volt, soon } = me
  const { wish } = body
  const { position } = car
  const far = Math.hypot(position.x - LAMP.x, position.z - LAMP.z)
  const nearer = 11 / Math.max(11, far)
  if (far < 34 || far > (car.afloat ? 340 : 260) || !me.sightly(LAMP.x + (position.x - LAMP.x) * nearer, LAMP.y + 1, LAMP.z + (position.z - LAMP.z) * nearer)) return false
  soon.look()
  soon.at(1.6)
  const lean = Math.abs(wrapAngle(Math.atan2(soon.x - LAMP.x, soon.z - LAMP.z) - soon.yaw))
  if (lean > 0.75 || LAMP.y + 6 * M - position.y > Math.hypot(soon.x - LAMP.x, soon.z - LAMP.z) * 0.36) return false
  const toward = Math.atan2(position.z - LAMP.z, position.x - LAMP.x)
  let turn = 0
  let found = false
  for (const own of [1.35, -1.35, 1, -1, 1.8, -1.8]) {
    turn = toward + own
    if (me.field.hits(LAMP.x + Math.cos(turn) * AWAY, LAMP.y + 4 * M, LAMP.z + Math.sin(turn) * AWAY, 16 * M, 7 * M)) continue
    found = true
    break
  }
  if (!found) return false
  me.enter('lantern')
  me.grand = true
  const high = LAMP.y + 4 * M + 1
  const x = LAMP.x + Math.cos(turn) * AWAY
  const z = LAMP.z + Math.sin(turn) * AWAY
  const face = Math.atan2(x - LAMP.x, z - LAMP.z)
  yield* me.arrive(x, high, z, face, { standing: 0, speed: 0 })
  const poise = () => {
    me.hover(x, high + Math.sin(me.clock * 1.8) * 1.2 * M, z, 0, 0, face, 0.8, 1.4)
    Object.assign(wish, { power: 0.95, flare: 0.65, hunt: 1, glow: 1.5, snarl: 0.6 })
    body.look(LAMP.x, LAMP.y, LAMP.z, me.dt, 7)
  }
  me.growl(1, 0.86, 180)
  yield* hold(me, 1, poise)
  yield* me.zap((out) => {
    out[0] = LAMP.x
    out[1] = LAMP.y
    out[2] = LAMP.z
  }, poise, {
    wide: 0.4 + 0.5 * M,
    forks: 6,
    land: () => {
      volt.shower(LAMP.x, LAMP.y, LAMP.z, 26, 14 * V, 0.24)
      me.tell('lantern', LAMP.x, LAMP.y, LAMP.z)
    }
  })
  const sweep = me.dice(0, TAU)
  let loud = false
  yield* hold(me, 3.6, (k, t) => {
    poise()
    const shine = ease(0, 0.06, k) * (1 - ease(0.7, 1, k))
    if (shine > 0.1) volt.brew(LAMP.x, LAMP.y - 0.2, LAMP.z, 4.4, 0.25)
    me.flash(LAMP.x + Math.cos(sweep + t * 2) * 5, LAMP.y - 2, LAMP.z + Math.sin(sweep + t * 2) * 5, 0.6 * shine)
    if (!loud && k > 0.22) {
      loud = true
      me.roar(1)
    }
    Object.assign(wish, { jaw: loud ? Math.sin(Math.min(1, (k - 0.22) / 0.42) * Math.PI) : 0, snarl: 1, rear: loud && k < 0.64 ? 0.4 : 0 })
    if (k > 0.18) me.watch(4)
  })
  yield* me.away()
  return true
}
