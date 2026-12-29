import { TAU, clamp, ease, wrapAngle } from '../../../math.ts'
import type { Script, Self } from '../self.ts'
import { aimGround, aloft, hold } from './sky.ts'

export const LAMP = { x: 240, y: 36.3, z: 342 } as const

const from = { x: 0, y: 0, z: 0 }

export function* lantern(me: Self): Script {
  const { body, car, volt } = me
  const { wish } = body
  const { position } = car
  const far = Math.hypot(position.x - LAMP.x, position.z - LAMP.z)
  const nearer = 11 / Math.max(11, far)
  if (far < 34 || far > (car.afloat ? 340 : 260) || !me.sightly(LAMP.x + (position.x - LAMP.x) * nearer, LAMP.y + 1, LAMP.z + (position.z - LAMP.z) * nearer)) return false
  const { soon } = me
  soon.look()
  soon.at(1.6)
  const lean = Math.abs(wrapAngle(Math.atan2(soon.x - LAMP.x, soon.z - LAMP.z) - soon.yaw))
  if (lean > 0.8 || LAMP.y - position.y > Math.hypot(soon.x - LAMP.x, soon.z - LAMP.z) * 0.42) return false
  const toward = Math.atan2(position.z - LAMP.z, position.x - LAMP.x)
  let turn = 0
  let found = false
  for (const lean of [0.9, -0.9, 1.4, -1.4, 0.5, -0.5]) {
    turn = toward + lean
    if (me.field.hits(LAMP.x + Math.cos(turn) * 19, LAMP.y + 2, LAMP.z + Math.sin(turn) * 19, 7, 4)) continue
    found = true
    break
  }
  if (!found) return false
  me.enter('lantern')
  const x = LAMP.x + Math.cos(turn) * 19
  const z = LAMP.z + Math.sin(turn) * 19
  const face = Math.atan2(x - LAMP.x, z - LAMP.z)
  yield* me.arrive(x, LAMP.y + 2, z, face, { standing: 0, speed: 0 })
  const poise = () => {
    me.hover(x, LAMP.y + 2 + Math.sin(me.clock * 2.2) * 0.6, z, 0, 0, face, 0.8)
    Object.assign(wish, { power: 0.95, flare: 0.6, stars: 1 })
    body.look(LAMP.x, LAMP.y, LAMP.z, me.dt, 7)
  }
  yield* hold(me, 1.2, (_, t) => {
    poise()
    Object.assign(wish, { perk: 1, pupil: 1, tilt: Math.sin(t * 5) * 0.35 })
  })
  yield* me.zap((out) => {
    out[0] = LAMP.x
    out[1] = LAMP.y
    out[2] = LAMP.z
  }, poise, {
    land: () => {
      volt.shower(LAMP.x, LAMP.y, LAMP.z, 18, 8, 0.2)
      me.tell('lantern', LAMP.x, LAMP.y, LAMP.z)
    }
  })
  const sweep = me.dice(0, TAU)
  yield* hold(me, 3.6, (k, t) => {
    poise()
    const shine = ease(0, 0.06, k) * (1 - ease(0.7, 1, k))
    if (shine > 0.1) volt.brew(LAMP.x, LAMP.y - 0.2, LAMP.z, 3.4, 0.25)
    me.flash(LAMP.x + Math.cos(sweep + t * 2) * 4, LAMP.y - 2, LAMP.z + Math.sin(sweep + t * 2) * 4, 0.5 * shine)
    Object.assign(wish, { perk: 1, pupil: 1, grin: 1, tilt: 0.3, jaw: k > 0.3 && k < 0.5 ? 0.5 : 0 })
    if (k > 0.35) me.watch(5)
  })
  me.sound('call', 0.95, 1.2, 60)
  yield* me.away()
  return true
}

export function* boast(me: Self): Script {
  const { body, car, volt, field, realm } = me
  const { flyer, wish } = body
  const { spot } = flyer
  const at = aloft(me, 7.5, 22, [1.5, 3, 4.5, 6])
  if (!at) return false
  const { x, y, z, yaw } = at
  me.enter('boast')
  yield* me.arrive(x, y, z, yaw, { standing: 0, speed: Math.max(8, me.pace + 3), climb: 1 })
  const far = clamp(me.gap, 22, 32)
  const side = Math.sign((spot[0] - car.position.x) * -me.uz + (spot[2] - car.position.z) * me.ux) || 1
  let front = 0
  let shut = false
  const poise = (round: number) => {
    const { position, velocity } = car
    const over = field.lowest(spot[0] + me.ux * 12, spot[2] + me.uz * 12, 6, 4, position.y + 7)
    const high = Math.min(over, position.y + 18)
    shut ||= over > high || me.doomed
    front += (round - front) * Math.min(1, me.dt * 5)
    me.hover(position.x + me.ux * far - me.uz * side * 5, high, position.z + me.uz * far + me.ux * side * 5, velocity.x, velocity.z, Math.atan2(-me.ux, -me.uz) + side * front * Math.PI, 0.6, 5)
    Object.assign(wish, { power: 0.85, stars: 1.2, perk: 1, flare: front * 0.6 })
  }
  yield* hold(me, 1.3, (_, t) => {
    poise(t > 0.5 ? 1 : 0)
    Object.assign(wish, { pupil: 1, grin: 0.8, tilt: Math.sin(t * 3) * 0.35 })
    me.watch(6)
    return shut
  })
  if (shut) return yield* me.vanish()
  const goal = aimGround(me, 26, 60)
  const up = [spot[0] + me.ux * 30 - me.uz * side * 24, spot[1] + 46, spot[2] + me.uz * 30 + me.ux * side * 24]
  yield* me.zap((out) => {
    for (let i = 0; i < 3; i++) out[i] = (goal ?? up)[i]
  }, () => {
    poise(1)
    if (goal) body.look(goal[0], goal[1], goal[2], me.dt, 8)
    else body.look(up[0], up[1], up[2], me.dt, 6, 0.7)
    return shut
  }, { wide: 0.5, forks: goal ? 4 : 7, land: goal ? () => me.impact(goal[0], goal[1], goal[2], { power: 6 }) : null })
  yield* hold(me, 1.2, (k) => {
    poise(1)
    Object.assign(wish, { rear: 0.35 * Math.sin(k * Math.PI), grin: 1, squint: 0.5, pupil: 0.8, tilt: 0.2 * side })
    me.watch(7)
    return shut
  })
  if (shut) return yield* me.vanish()
  if (!realm.calm) {
    const sx = spot[0] - me.uz * side * 16
    const sz = spot[2] + me.ux * side * 16
    const sy = spot[1] + 60
    volt.bolt((out) => {
      out[0] = sx
      out[1] = sy
      out[2] = sz
    }, me.fork, { wide: 0.42, forks: 4, life: 0.34 })
    me.crack(0.6, spot[0], spot[1] + 20, spot[2])
    volt.shower(spot[0], spot[1] + 2.2, spot[2], 14, 8, 0.12)
    body.spring(-8)
    body.flicker(1.4)
    yield* hold(me, 0.8, (k) => {
      poise(1)
      me.hum = 1 - k
      body.charge = 1 - k
      Object.assign(wish, { perk: -1, pupil: 0.95, brow: 1, crouch: 0.8, fork: 1, glow: 1.5 * (1 - k), jaw: 0.5 * (1 - k), power: 1.25 })
      me.watch(9)
    })
    me.hum = body.charge = 0
    me.sound('purr', 0.95, 1.35, 34)
  }
  yield* hold(me, 0.9, (_, t) => {
    poise(1)
    Object.assign(wish, { grin: 1, squint: 0.7, jaw: 0.25 + 0.2 * Math.sin(t * 15), tilt: -0.3 * side, pupil: 1 })
    me.watch(7)
    return shut
  })
  me.tell('play')
  if (shut) return yield* me.vanish()
  yield* me.away(1.4)
  return true
}

export function aimLoose(me: Self, near: number, far: number) {
  const dynamics = (me.realm.joined as any)?.physics?.dynamics
  const { bodies } = dynamics ?? {}
  if (!bodies) return null
  const { soon, car, realm } = me
  soon.look()
  soon.at(1.2)
  const { position } = car
  const first = Math.floor(me.random() * bodies.length)
  let best: number[] | null = null
  let least = 1e9
  for (let n = 0; n < bodies.length; n++) {
    const i = (first + n) % bodies.length
    if (dynamics.off?.(i)) continue
    const at = bodies[i].translation(from)
    const away = Math.hypot(at.x - position.x, at.z - position.z)
    if (away < near || away > far || Math.abs(at.y - position.y) > 9) continue
    const ahead = ((at.x - position.x) * me.ux + (at.z - position.z) * me.uz) / away
    if (ahead < 0.55 || realm.lanes.locate(at.x, at.z) >= 0 || soon.nearest(at.x, at.z, 4) < 9) continue
    const cost = Math.abs(away - 30) - ahead * 10
    if (cost > least || !me.sightly(at.x, at.y + 1, at.z)) continue
    least = cost
    best = [at.x, at.y + 0.2, at.z]
  }
  return best
}
