import type { Quarry } from '../../../../hunt/pact.ts'
import { TAU, clamp, ease, lerp, wrapAngle } from '../../../math.ts'
import { M, V, type Script, type Self } from '../self.ts'
import { breathe } from './breath.ts'
import { PROUD, STRIKE, vantage, type Vantage } from './coast.ts'
import { pass, type Ring } from './pass.ts'
import { hold } from './sky.ts'

const HIGH = 24 + 24 * M
const TALLEST = 8
const MOST = 3
const LINK = 78
const SIDES = 12
const RING = 25 * M + 13
const STAND = 17 * M + 7
const MERCY = 0.5
const CIRCLE = 2.3
const GLIMPSE = 1.4

type Mark = [number, number, number]

const seat = (target: Quarry, across: number, up: number, along: number, late: number, out: number[]) => {
  const s = Math.sin(target.yaw)
  const c = Math.cos(target.yaw)
  out[0] = target.x + target.vx * late + across * c + along * s
  out[1] = target.y + up
  out[2] = target.z + target.vz * late - across * s + along * c
  return out as Mark
}

const stay = ({ x, y, z }: Vantage, out: Mark) => {
  out[0] = x
  out[1] = y
  out[2] = z
}

const framed = (me: Self, x: number, y: number, z: number) => {
  const { ctx, view } = me.realm
  const { position } = ctx.camera
  const dx = x - position.x
  const dz = z - position.z
  const away = Math.hypot(dx, dz) || 1
  const lean = Math.abs(wrapAngle(Math.atan2(-dx, -dz) - view))
  return (1 - ease(0.42, 0.72, lean)) * (1 - ease(0.19, 0.33, (y + 6 * M - position.y) / away)) * clamp((40 + 40 * M) / away, 0.5, 1)
}

export function* raid(me: Self, target: Quarry): Script {
  const { body, field, realm, car } = me
  const { flyer, wish } = body
  const { spot } = flyer
  const big = target.mast > TALLEST
  const at: Mark = [0, 0, 0]
  const goal: Mark = [0, 0, 0]
  const { position: eye } = realm.ctx.camera
  const away = Math.hypot(target.x - eye.x, target.z - eye.z) || 1
  const high = clamp(away * (target.coastal ? 0.13 : 0.22), target.mast + 8 * M + 5, HIGH)
  const shift = away < 300 ? 14 / away : 0
  const ox = (target.x - eye.x) * shift
  const oz = (target.z - eye.z) * shift
  me.enter('raid')
  const spare = !!target.coastal && me.random() < MERCY
  const pace = 9 + 11 * V
  const ring: Ring = { turn: 0, way: 1 }
  if (!(yield* pass(me, target, ox, oz, high, RING, pace, ring))) {
    ring.turn = me.dice(0, TAU)
    seat(target, 0, 0, 0, 1, at)
    yield* me.arrive(at[0] + ox + Math.cos(ring.turn) * RING, high, at[2] + oz + Math.sin(ring.turn) * RING, -ring.turn + Math.PI, { standing: 0, speed: 10 })
    ring.way = me.random() < 0.5 ? 1 : -1
  }
  const { way } = ring
  const post: Vantage = { x: 0, y: 0, z: 0, hand: 0 }
  me.growl(1, 0.84, 160)
  yield* hold(me, target.coastal ? GLIMPSE : CIRCLE, () => {
    ring.turn += ((way * pace) / RING) * me.dt
    const { turn } = ring
    flyer.join(target.x + ox + Math.cos(turn) * RING, high + Math.sin(me.clock * 1.6) * 1.4, target.z + oz + Math.sin(turn) * RING, target.vx - Math.sin(turn) * way * pace, 0, target.vz + Math.cos(turn) * way * pace, flyer.yaw, me.dt, 0.9)
    Object.assign(wish, { power: 0.3, hunt: 1, glow: 1.6, snarl: 0.5 })
    body.look(target.x, target.y + 3, target.z, me.dt, 6)
    return !target.sound
  })
  let fixed = false
  const hover = (across: number, up: number, along: number) => {
    if (fixed) stay(post, at)
    else seat(target, across, up, along, 0, at)
    me.hover(at[0], at[1] + Math.sin(me.clock * 1.8) * 0.8 * M, at[2], fixed ? 0 : target.vx, fixed ? 0 : target.vz, me.towards(target.x, target.z), 0.9, 1.6)
    Object.assign(wish, { power: 1, flare: 0.55, hunt: 0.8, glow: 1.6, snarl: 0.6 })
  }
  const open = (across: number, along: number) => {
    seat(target, across, 0, along, 1.1, at)
    return Math.hypot(at[0] - car.position.x, at[2] - car.position.z) > 14 * M + 7 && !field.hits(at[0], 11 * M + 4, at[2], 14 * M + 2, 6 * M)
  }
  let dodged = 0
  let burnt = false
  let across = 0
  let along = 0
  let last = -1
  const choose = (far: number, up: number, astern: number) => {
    let most = -1e9
    let found = -1
    for (let i = 0; i < SIDES; i++) {
      if (i === last) continue
      const angle = (i / SIDES) * TAU
      const p = Math.sin(angle) * far
      const q = Math.cos(angle) * far
      if (!open(p, q)) continue
      seat(target, p, up, q, 1, at)
      const near = last < 0 ? 0 : Math.max(0, Math.cos(((i - last) / SIDES) * TAU))
      const value = framed(me, at[0], at[1], at[2]) * 3 + Math.abs(Math.sin(angle)) * 0.8 + Math.cos(angle) * astern * 0.5 - near + me.random() * 0.4
      if (value <= most) continue
      most = value
      found = i
      across = p
      along = q
    }
    last = found
    return found >= 0
  }
  for (let shot = 0; shot < (spare ? 1 : MOST) && target.sound; shot++) {
    const stern = shot % 2 === 0
    const up = (big ? 7 : 5) * M + 4
    fixed = !!target.coastal && vantage(me, target, STRIKE, post)
    if (!fixed && !choose(target.radius + STAND, up, stern ? 0.7 : -0.5) && !choose(target.radius + STAND * 1.5, up, stern ? 0.7 : -0.5)) break
    if (fixed) stay(post, at)
    else seat(target, across, up, along, 1, at)
    yield* me.arrive(at[0], at[1], at[2], Math.atan2(at[0] - target.x - target.vx, at[2] - target.z - target.vz), {
      standing: 0,
      ride: fixed ? null : () => {
        spot[0] += target.vx * me.dt
        spot[2] += target.vz * me.dt
      }
    })
    me.flinched = false
    const swing = across * Math.cos(target.yaw) > 0 === shot % 2 > 0 ? 1 : -1
    let struck = false
    const poured = yield* breathe(me, shot ? 1.15 : 1.4, (k, out) => {
      const sway = lerp(-1.5, 1.35, k) * swing * target.radius
      const over = 1 - ease(0.55, 1.15, Math.abs(sway) / target.radius)
      seat(target, 0, (stern ? target.mast * 0.62 : 1.4) * over, sway, 0, out)
      if (Math.abs(sway) > target.radius) out[1] = 0.03
    }, (k) => {
      hover(across, up, along)
      if (!k) return me.flinched
      if (struck || k < 0.46) return
      struck = true
      seat(target, 0, stern ? target.mast * 0.8 : 1.6, 0, 0, goal)
      blow(me, target, goal, stern)
      if (burnt) return
      burnt = true
      me.tell('strike')
      chain(me, target, goal)
    }, shot ? 0.5 : 0.7, false)
    if (poured) {
      me.tell('breath')
      continue
    }
    me.tell('dodge')
    if (++dodged > 3) break
    shot--
  }
  if (!burnt) {
    yield* me.away(1.2)
    return true
  }
  if (big && (spare || !target.sound)) yield* crow(me, target, post)
  yield* me.away(1.6)
  return true
}

function blow(me: Self, target: Quarry, goal: Mark, mast: boolean) {
  const [x, y, z] = goal
  target.hit('bolt', { x, y, z }, mast ? 0.66 : 0.72)
  me.tell('bolt')
  me.impact(x, y, z, { power: 4, reach: 7, mark: false })
  me.volt.ring(target.x, 0.12, target.z, target.radius * 1.9 + 6 * M, 0.95, 18)
  me.volt.ring(target.x, 0.12, target.z, target.radius * 1.1 + 3 * M, 0.6, 12)
  me.soot(target.x, target.y + 2, target.z, 10, 7 * V)
}

function chain(me: Self, target: Quarry, goal: Mark) {
  let next: Quarry | null = null
  let least = LINK
  for (const other of me.realm.fleet?.quarries ?? []) {
    if (other === target || other.id === target.id || other.y < -4) continue
    const far = Math.hypot(other.x - target.x, other.z - target.z)
    if (far >= least) continue
    least = far
    next = other
  }
  if (!next) return
  const other = next
  const from: Mark = [...goal]
  me.volt.bolt((out) => {
    for (let k = 0; k < 3; k++) out[k] = from[k]
  }, (out) => {
    out[0] = other.x
    out[1] = other.y + other.mast * 0.9
    out[2] = other.z
  }, {
    wide: 0.4 + 0.3 * M,
    forks: 3,
    wait: 0.16,
    life: 0.34,
    land: () => {
      const at = { x: other.x, y: other.y + other.mast * 0.9, z: other.z }
      other.hit('bolt', at, 0.32)
      me.impact(at.x, at.y, at.z, { power: 0, mark: false })
      me.volt.ring(other.x, 0.12, other.z, other.radius * 1.6, 0.8, 12)
      me.tell('chain')
    }
  })
}

function* crow(me: Self, target: Quarry, post: Vantage): Script {
  const { body, realm, volt } = me
  const { wish } = body
  const { position: eye } = realm.ctx.camera
  const dx = eye.x - target.x
  const dz = eye.z - target.z
  const far = Math.hypot(dx, dz) || 1
  const back = 9 * M + 3
  const proud = !!target.coastal && vantage(me, target, PROUD, post)
  const high = proud ? post.y : target.y + 9 * M + 5
  const x = () => (proud ? post.x : target.x - (dx / far) * back)
  const z = () => (proud ? post.z : target.z - (dz / far) * back)
  if (!proud && me.field.hits(x(), high, z(), 14 * M, 6 * M)) return false
  const face = proud ? Math.atan2(post.x - eye.x, post.z - eye.z) : Math.atan2(-dx, -dz)
  yield* me.arrive(x(), high, z(), face, { standing: 0 })
  me.roar(1)
  let next = 0.25
  yield* hold(me, 1.9, (k, t) => {
    const loud = ease(0, 0.14, k) * (1 - ease(0.78, 1, k))
    me.hover(x(), high + 1.6 * M * Math.sin(k * Math.PI), z(), proud ? 0 : target.vx, proud ? 0 : target.vz, face, 0.9, 1.4)
    Object.assign(wish, { power: 1, flare: 0.9, rear: 0.5 * loud, jaw: loud, snarl: 1, glow: 2, hunt: 1, fork: loud })
    body.charge = 0.7 * loud
    me.hum = 0.8 * loud
    me.glare(5)
    if (t < next || k > 0.8) return
    next += 0.42
    const turn = face + me.dice(0.5, 1) * (Math.floor(t / 0.42) % 2 ? 1 : -1)
    const sx = x() + Math.sin(turn) * (16 * M + 8)
    const sz = z() + Math.cos(turn) * (16 * M + 8)
    volt.strike(sx, 0, sz, { wide: 0.5 + 0.6 * M, forks: 5, life: 0.38 })
    me.crack(0.8, sx, 0, sz)
    me.impact(sx, 0, sz, { wet: true, power: 0 })
  })
  me.hum = body.charge = 0
  me.tell('crow')
  body.flyer.release()
  return true
}
