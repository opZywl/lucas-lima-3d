import { ACTS } from '../acting/index.ts'
import type { RidePlan } from '../types.ts'
import { clamp, smooth, span, TAU, wrap } from './dice.ts'
import { turnTo } from './moving.ts'
import type { Person, Town } from './person.ts'

const RIM = 0.55
const PULL = 13
const CONTACT = 0.2
const TEMPO = 1.8
const DRIFT = 0.35
const STAR = 0
const TUCK = 1
const BALL = 2

const plan = (p: Person): RidePlan => p.home!.ride!
const angleOf = (p: Person, { at }: RidePlan) => Math.atan2(p.home!.x - at[0], p.home!.z - at[1])

const nearest = (p: Person, path: RidePlan['path']) => {
  let best = 0
  for (let i = 1; i < path!.length; i++) if (span(path![i][0] - p.actor.x, path![i][1] - p.actor.z) < span(path![best][0] - p.actor.x, path![best][1] - p.actor.z)) best = i
  return best
}

export const rim = (p: Person) => {
  const { kind, at, radius, path } = plan(p)
  const { actor } = p
  if (kind === 'hop') {
    const [x, z] = path![nearest(p, path)]
    p.goalX = x
    p.goalZ = z
    return
  }
  const dx = actor.x - at[0]
  const dz = actor.z - at[1]
  const size = span(dx, dz)
  const far = kind === 'bounce' ? radius + RIM : clamp(size, 0.6, span(p.home!.x - at[0], p.home!.z - at[1]))
  const inside = kind === 'bounce' && size < radius
  p.goalX = inside ? actor.x : at[0] + (size > 0.1 ? dx / size : 1) * far
  p.goalZ = inside ? actor.z : at[1] + (size > 0.1 ? dz / size : 0) * far
}

export const mount = (town: Town, p: Person) => {
  const { kind, path } = plan(p)
  const { actor } = p
  p.mode = 'ride'
  p.lift = p.turns = p.rolls = 0
  p.high = p.base
  if (kind === 'spin') return void actor.play(ACTS.whee)
  p.aimX = actor.x
  p.aimZ = actor.z
  p.step = kind === 'hop' ? nearest(p, path) : 0
  spring(town, p)
}

export const ride = (town: Town, p: Person) => {
  const { kind, at, speed = 0 } = plan(p)
  const { home, actor } = p
  actor.x = home!.x
  actor.z = home!.z
  actor.yaw = home!.yaw
  p.base = home!.y
  if (kind === 'spin') {
    const a = angleOf(p, plan(p))
    const far = span(home!.x - at[0], home!.z - at[1])
    const turn = speed * town.time
    actor.x = at[0] + Math.sin(a + turn) * far
    actor.z = at[1] + Math.cos(a + turn) * far
    actor.yaw = wrap(home!.yaw + turn)
  }
  mount(town, p)
}

const spring = (town: Town, p: Person) => {
  const { kind, at, radius, path } = plan(p)
  const { actor } = p
  const { luck } = town
  p.fromX = p.aimX
  p.fromZ = p.aimZ
  p.wind = 0
  p.high = p.base
  p.turns = p.rolls = 0
  p.spin = 0
  if (kind === 'bounce') {
    const a = luck() * TAU
    const off = radius * 0.32 * luck()
    p.aimX = at[0] + Math.sin(a) * off
    p.aimZ = at[1] + Math.cos(a) * off
    const roll = luck()
    p.air = 0.9 + 0.95 * luck()
    p.far = 2 * Math.sqrt((2 * p.air) / PULL)
    p.left = CONTACT
    actor.stage.lean = roll < 0.24 ? BALL : roll < 0.6 ? STAR : TUCK
    if (actor.stage.lean === BALL) p.turns = luck() < 0.6 ? -TAU : TAU
    else if (luck() < 0.3) p.rolls = luck() < 0.5 ? TAU : -TAU
    else p.rolls = (luck() - 0.5) * 1.6
    actor.again(ACTS.spring, p.left + p.far)
    return
  }
  const last = path!.length - 1
  const twirl = luck() < 0.14
  if (p.step + p.dir > last || p.step + p.dir < 0) p.dir = -p.dir
  else if (!twirl) p.step = clamp(p.step + p.dir, 0, last)
  const [x, z] = path![p.step]
  p.aimX = x
  p.aimZ = z
  const off = town.beat - Math.round(town.beat)
  const whole = clamp((1 - off) / TEMPO, 0.42, 0.78)
  p.left = whole * 0.36
  p.far = whole - p.left
  const size = span(x - p.fromX, z - p.fromZ)
  p.air = twirl ? 0.52 : 0.2 + 0.07 * size
  const way = size > 0.2 ? Math.atan2(p.fromX - x, p.fromZ - z) : actor.yaw
  p.rolls = twirl ? TAU * p.side : wrap(way - actor.yaw)
  actor.stage.lean = twirl ? STAR : p.step % 2 ? TUCK : BALL
  actor.again(ACTS.hop, whole)
}

export const riding = (town: Town, p: Person, dt: number) => {
  const { actor, home } = p
  p.speed = 0
  if (plan(p).kind === 'spin') return whirling(town, p, dt)
  const before = smooth(clamp((p.wind - p.left) / p.far, 0, 1))
  p.wind += dt
  const u = clamp((p.wind - p.left) / p.far, 0, 1)
  const e = smooth(u)
  actor.x = p.fromX + (p.aimX - p.fromX) * u
  actor.z = p.fromZ + (p.aimZ - p.fromZ) * u
  p.base = p.high + (home!.y - p.high) * u
  p.lift = 4 * p.air * u * (1 - u)
  actor.flip = p.turns * e
  actor.yaw = wrap(actor.yaw + p.rolls * (e - before))
  if (p.wind < p.left + p.far) return
  p.lift = actor.flip = 0
  spring(town, p)
}

const whirling = (town: Town, p: Person, dt: number) => {
  const { at, speed = 0 } = plan(p)
  const { actor, home } = p
  const turn = speed * dt
  const now = Math.atan2(actor.x - at[0], actor.z - at[1])
  const own = angleOf(p, plan(p))
  const want = own + speed * town.time
  const a = now + turn + clamp(wrap(want - now), -DRIFT * dt, DRIFT * dt)
  const size = span(actor.x - at[0], actor.z - at[1])
  const far = size + clamp(span(home!.x - at[0], home!.z - at[1]) - size, -0.6 * dt, 0.6 * dt)
  actor.x = at[0] + Math.sin(a) * far
  actor.z = at[1] + Math.cos(a) * far
  actor.yaw = wrap(actor.yaw + turn)
  turnTo(p, a + home!.yaw - own, dt, 20, 3)
  p.base += (home!.y - p.base) * Math.min(1, dt * 8)
  p.lift = 0
  actor.play(ACTS.whee)
}
