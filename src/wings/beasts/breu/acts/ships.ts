import type { Quarry } from '../../../../hunt/pact.ts'
import { TAU, clamp, ease, lerp, wrapAngle } from '../../../math.ts'
import type { Script, Self } from '../self.ts'
import { hold } from './sky.ts'

const HIGH = 44
const TALLEST = 8
const MOST = 3
const LINK = 78
const SIDES = 8
const KNEES = 1.72

type Mark = [number, number, number]

const seat = (target: Quarry, across: number, up: number, along: number, late: number, out: number[]) => {
  const s = Math.sin(target.yaw)
  const c = Math.cos(target.yaw)
  out[0] = target.x + target.vx * late + across * c + along * s
  out[1] = target.y + up
  out[2] = target.z + target.vz * late - across * s + along * c
  return out as Mark
}

const framed = (me: Self, x: number, y: number, z: number) => {
  const { ctx, view } = me.realm
  const { position } = ctx.camera
  const dx = x - position.x
  const dz = z - position.z
  const away = Math.hypot(dx, dz) || 1
  const lean = Math.abs(wrapAngle(Math.atan2(-dx, -dz) - view))
  return (1 - ease(0.42, 0.72, lean)) * (1 - ease(0.19, 0.33, (y + 4 - position.y) / away)) * clamp(56 / away, 0.5, 1)
}

export function* raid(me: Self, target: Quarry): Script {
  const { body, field, realm } = me
  const { flyer, wish } = body
  const { spot } = flyer
  const big = target.mast > TALLEST
  const at: Mark = [0, 0, 0]
  const goal: Mark = [0, 0, 0]
  const { position: eye } = realm.ctx.camera
  const away = Math.hypot(target.x - eye.x, target.z - eye.z) || 1
  const high = clamp(away * 0.25, target.mast + 9, HIGH)
  const shift = away < 300 ? 14 / away : 0
  const ox = (target.x - eye.x) * shift
  const oz = (target.z - eye.z) * shift
  me.enter('raid')
  let turn = me.dice(0, TAU)
  seat(target, 0, 0, 0, 1, at)
  yield* me.arrive(at[0] + ox + Math.cos(turn) * 22, high, at[2] + oz + Math.sin(turn) * 22, -turn + Math.PI, { standing: 0, speed: 10 })
  const way = me.random() < 0.5 ? 1 : -1
  yield* hold(me, 2.1, () => {
    turn += way * me.dt * 0.72
    flyer.join(target.x + ox + Math.cos(turn) * 22, high + Math.sin(me.clock * 1.6) * 1.4, target.z + oz + Math.sin(turn) * 22, target.vx - Math.sin(turn) * way * 15, 0, target.vz + Math.cos(turn) * way * 15, flyer.yaw, me.dt, 0.9)
    Object.assign(wish, { power: 0.25, hunt: 1, slant: 0.6, pupil: 0.1, stars: 1, perk: 0.1 })
    body.look(target.x, target.y + 3, target.z, me.dt, 6)
    return !target.sound
  })
  const hover = (across: number, up: number, along: number) => {
    seat(target, across, up, along, 0, at)
    me.hover(at[0], at[1] + Math.sin(me.clock * 2.3) * 0.5, at[2], target.vx, target.vz, me.towards(target.x, target.z), 0.9)
    Object.assign(wish, { power: 1, flare: 0.55, stars: 1, hunt: 0.8, slant: 0.8, pupil: 0.05, perk: 0.4, snarl: 0.35 })
  }
  const open = (across: number, along: number) => {
    seat(target, across, 0, along, 1.1, at)
    return !field.hits(at[0], 9, at[2], 7, 3)
  }
  let struck = 0
  let landed = false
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
      const value = framed(me, at[0], at[1], at[2]) * 3 + Math.cos(angle) * astern - near + me.random() * 0.4
      if (value <= most) continue
      most = value
      found = i
      across = p
      along = q
    }
    last = found
    return found >= 0
  }
  for (let shot = 0; shot < MOST && target.sound; shot++) {
    const stern = shot % 2 === 0
    const up = big ? (stern ? 10 : 7.5) : 6.5
    if (!choose(target.radius + (big ? 14 : 13), up, stern ? 0.7 : -0.5)) break
    seat(target, across, up, along, 1, at)
    yield* me.arrive(at[0], at[1], at[2], Math.atan2(at[0] - target.x - target.vx, at[2] - target.z - target.vz), {
      standing: 0,
      ride: () => {
        spot[0] += target.vx * me.dt
        spot[2] += target.vz * me.dt
      }
    })
    me.flinched = false
    const eyes = () => {
      hover(across, up, along)
      body.look(goal[0], goal[1], goal[2], me.dt, 9)
    }
    const mark = () => (stern ? seat(target, 0, target.mast * 0.9, big ? 0.3 : 0, 0, goal) : big ? seat(target, 0, 2.6, -target.radius * 0.66, 0, goal) : seat(target, 0, 1.2, 0, 0, goal))
    mark()
    const shaken = yield* hold(me, shot ? 0.35 : 0.55, () => {
      mark()
      eyes()
      return me.flinched
    })
    if (shaken) {
      me.tell('dodge')
      if (++struck > 3) break
      shot--
      continue
    }
    yield* me.zap((out) => {
      mark()
      for (let k = 0; k < 3; k++) out[k] = goal[k]
    }, () => {
      mark()
      eyes()
    }, {
      time: shot ? 0.55 : 0.75,
      wide: 0.62,
      forks: 5,
      land: () => {
        if (landed) return blow(me, target, goal, stern)
        landed = true
        me.tell('strike')
        blow(me, target, goal, stern)
        chain(me, target, goal)
      }
    })
  }
  if (!landed) {
    yield* me.away(1.2)
    return true
  }
  if (big && !target.sound) yield* crow(me, target)
  yield* hold(me, 1.5, (k) => {
    const s = Math.sin(flyer.yaw)
    const c = Math.cos(flyer.yaw)
    flyer.join(spot[0] - s * 5, Math.max(spot[1] + 2, 15), spot[2] - c * 5, -s * 10, 3, -c * 10, flyer.yaw, me.dt, 0.7)
    Object.assign(wish, { power: 0.9, stars: 1, perk: 0.5, grin: 1, pupil: lerp(0.3, 1, k) })
    if (k > 0.25) me.watch(4)
    else body.look(target.x, 4, target.z, me.dt, 5)
  })
  yield* me.away(1.1)
  return true
}

function blow(me: Self, target: Quarry, goal: Mark, mast: boolean) {
  const [x, y, z] = goal
  target.hit('bolt', { x, y, z }, mast ? 0.66 : 0.72)
  me.impact(x, y, z, { power: 4, reach: 7, mark: false })
  me.volt.ring(target.x, 0.12, target.z, target.radius * 1.9, 0.95, 18)
  me.volt.ring(target.x, 0.12, target.z, target.radius * 1.1, 0.6, 12)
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
    wide: 0.4,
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

function* crow(me: Self, target: Quarry): Script {
  const { body } = me
  const { flyer, wish } = body
  const { spot } = flyer
  const at: Mark = [0, 0, 0]
  const top = 10.2
  seat(target, 0.3, top + KNEES, 0.5, 0.95, at)
  const deck = () => target.y + top
  const was: number[] = []
  const ride = () => {
    if (was.length) body.carry(target.x - was[0], target.y - was[1], target.z - was[2])
    was[0] = target.x
    was[1] = target.y
    was[2] = target.z
  }
  yield* me.arrive(at[0], at[1], at[2], target.yaw, { floor: deck, ride })
  body.spring(5)
  me.sound('thump', 0.7, 0.7, 34)
  me.sound('roar', 1, 1, 90)
  yield* hold(me, 1.05, (k) => {
    ride()
    const loud = ease(0, 0.18, k) * (1 - ease(0.78, 1, k))
    Object.assign(wish, { stand: 1, crouch: 0.75 - loud * 0.5, spread: 1, stars: 1.2, rear: loud * 0.35, jaw: loud, snarl: loud * 0.8, slant: 0.5, perk: -0.2, wag: 0.4, fork: loud })
    body.ahead(me.dt, Math.sin(k * 5) * 0.4, 0.25)
    me.stand()
  })
  me.tell('crow')
  me.out = target.yaw + (me.random() < 0.5 ? 1 : -1) * me.dice(0.9, 1.5)
  body.spring(-9)
  me.sound('soft', 0.9, 0.36, 26)
  yield* hold(me, 1.2, (k, t) => {
    const s = Math.sin(me.out)
    const c = Math.cos(me.out)
    const push = Math.min(13, 4 + t * 10)
    flyer.join(spot[0] - s * push * 0.4, spot[1] + (9 - t * 3) * 0.4, spot[2] - c * push * 0.4, -s * push, 9 - t * 3, -c * push, me.out, me.dt, 1.1)
    Object.assign(wish, { stand: 0, power: 1.15, stars: 1, perk: -0.3 })
    body.ahead(me.dt)
  })
  return true
}
