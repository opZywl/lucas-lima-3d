import { ACTS, GAITS, STYLES, type StyleId } from '../acting/index.ts'
import { clamp, span } from './dice.ts'
import { arrive, fits, glide, ring, steer, stranded, turnTo } from './moving.ts'
import type { Flat } from '../types.ts'
import type { Person, Town } from './person.ts'
import { perform, SCRIPTS } from './scripts.ts'
import { ELBOWS, resume } from './stays.ts'
import { hop } from './stunts.ts'
import { REAL } from '../real.ts'

const SIDE = 0.62
const TIGHT = 0.3
const EFFORT = 1100
const GLANCE = 20
const FARTHEST = 27
const CLOSE = 1.1
const LOITER = 2.5
const STUBBORN = 4
const HURRY = 1.2
const JOURNEY = 14
const EAGER = 0.62
const CARROT = 0.92
const BERTH = 0.75
const TAKEN = 2.7
const HIGHER = 0.4
const LEANS = 0.3
const TURN = 0.6
const BROAD = 0.28
const STAGES = [24, 20, 16, 12]
const { look, phone, stretch, wait, photo, shift, sip, skate, twirl, swim, paddle, talk } = ACTS
const BREAKS = [look, phone, look, stretch, wait, photo, shift, sip]
const YOUNG_BREAKS = [look, shift, stretch, look]
const mark = { x: REAL, z: REAL, left: REAL, ease: REAL }

const freed = (town: Town, p: Person) => {
  p.jammed = false
  return stranded(town, p) && hop(town, p)
}

const pauseHere = (town: Town, p: Person) => {
  const { actor } = p
  return !town.solids.paved(actor.x, actor.z) && fits(town, p, actor.x, actor.z)
}

export const walk = (town: Town, p: Person, dt: number) => {
  const { actor, home } = p
  const route = home!.route!
  const { luck, threat } = town
  if (p.jammed) {
    if (freed(town, p)) return
    p.dir = -p.dir
    p.laneTo = p.lane = 0.1
  }
  if (home!.gift) p.pause = 9
  if (p.rest > 0) {
    p.rest -= dt
    glide(town, p, dt, 5)
    if (p.rest <= 0) p.pause = 12 + luck() * 40
    return
  }
  p.pause -= dt
  const lively = home!.style !== 'jog' && home!.style !== 'skip'
  if (p.pause < 0) {
    p.pause = 3
    if (lively && pauseHere(town, p)) {
      const list = p.small ? YOUNG_BREAKS : BREAKS
      const act = list[Math.floor(luck() * list.length)]
      p.rest = act === stretch ? 6.3 : 4 + luck() * 6
      actor.play(act, p.rest, 0.34)
      return
    }
  }
  p.laneIn -= dt
  if (p.laneIn < 0) {
    p.laneIn = 5 + luck() * 12
    p.laneTo = 0.1 + luck() * 0.9
  }
  p.lane += clamp(p.laneTo - p.lane, -0.25 * dt, 0.25 * dt)
  route.sample(p.s)
  p.s += clamp(((actor.x - route.px) * route.dx + (actor.z - route.pz) * route.dz) * p.dir, 0, 0.6) * p.dir
  if (route.loop) p.s = route.wrap(p.s)
  else if (p.dir > 0 && p.s > route.total - 0.9) p.dir = -1
  else if (p.dir < 0 && p.s < 0.9) p.dir = 1
  const ahead = 1 + p.speed * 0.55
  route.sample(p.s + p.dir * ahead)
  const dx = route.dx * p.dir
  const dz = route.dz * p.dir
  if (span(route.px - dz * p.lane - actor.x, route.pz + dx * p.lane - actor.z) < ahead * CARROT) p.s += p.dir * p.speed * dt
  let goal = home!.cruise
  if (threat.speed > 2) {
    threat.aim(actor.x, actor.z)
    const { along, lateral, wait: soon, wide } = threat
    const edge = Math.abs(lateral) - wide
    if (along > 0 && soon < 1.9 && edge > 0.5 && edge < 2.4 && (dx * -threat.tz + dz * threat.tx) * lateral < 0) goal = 0
  }
  steer(town, p, route.px - dz * p.lane, route.pz + dx * p.lane, goal, dt, home!.style === 'jog' ? 4 : 3.2)
  if (goal > 0 || p.speed > 0.2) p.stroll()
  else actor.play(look)
  if (home!.gift && !actor.over && p.speed > 0.4) actor.layer(ACTS.carry, 1e6)
}

export const follow = (town: Town, p: Person, dt: number) => {
  const { actor, home } = p
  const lead = home!.lead?.person
  if (!lead || lead.mode === 'off') return resume(town, p)
  if (p.jammed) {
    if (freed(town, p)) return
    p.dir = -p.dir
  }
  const q = lead.actor
  const sin = Math.sin(q.yaw)
  const cos = Math.cos(q.yaw)
  const side = fits(town, p, q.x + cos * p.dir * SIDE, q.z - sin * p.dir * SIDE) ? p.dir * SIDE : 0
  const back = side ? 0.08 : 0.8
  const dx = q.x + cos * side + sin * back - actor.x
  const dz = q.z - sin * side + cos * back - actor.z
  const d = span(dx, dz)
  if (d > 14 && lead.mode === 'walk') return resume(town, p)
  const walks = actor.act === GAITS[home!.style]
  if (lead.speed < (walks ? 0.25 : 0.45) && d < (walks ? 0.75 : 1.2)) {
    glide(town, p, dt, 5)
    turnTo(p, q.yaw + p.dir * 0.55, dt, 9, 2)
    if (p.speed < 0.2 && walks) actor.play(town.luck() < 0.5 ? look : shift, 0, 0.34)
    return
  }
  const along = -dx * sin - dz * cos
  const goal = clamp(lead.speed + along * 1.5, 0.3, p.small ? 3.2 : 2.6)
  const reach = Math.max(0.6, 1.8 - d)
  steer(town, p, actor.x + dx - sin * reach, actor.z + dz - cos * reach, goal, dt)
  p.stroll()
}

export const gossip = (town: Town, p: Person) => {
  const { home, actor } = p
  if (!home?.mate?.person || p.mode !== 'walk' || home.mate.person.mode !== 'follow') return
  const friend = home.mate.person
  const turn = Math.floor(town.time / 4.2 + home.seed * 9) % 3
  const speaker = turn === 0 ? p : turn === 1 ? friend : null
  if (speaker && !speaker.actor.over && speaker.speed > 0.3) speaker.actor.layer(talk, 3.4)
  if (p.peek <= 0) p.lookAt(friend.actor.x, friend.actor.y + 1.4 * friend.actor.look.shape.tall, friend.actor.z, 0.2)
  if (friend.peek <= 0) friend.lookAt(actor.x, actor.y + 1.4 * actor.look.shape.tall, actor.z, 0.2)
}

const stage = ({ solids, threat }: Town, { actor: { x, z }, base, goalX, goalZ }: Person) => {
  const far = span(goalX - x, goalZ - z)
  if (far < FARTHEST) return 1
  for (const near of STAGES) {
    const sx = x + ((goalX - x) * near) / far
    const sz = z + ((goalZ - z) * near) / far
    if (!threat.covers(sx, sz, BERTH) && solids.roomy(sx, solids.floor(sx, sz, base), sz, TIGHT)) return near / far
  }
  return 0
}

const way = (town: Town, p: Person): Flat[] | null | undefined => {
  const { finder } = town
  const { actor: { x, z }, base, goalX, goalZ } = p
  if (!finder.heard(p, goalX, goalZ, town.time)) {
    const share = stage(town, p)
    if (!share) return null
    finder.begin(x, base, z, x + (goalX - x) * share, z + (goalZ - z) * share, TIGHT, EFFORT)
  }
  if (finder.busy && town.effort > 0) town.effort -= finder.search(town.effort)
  return finder.busy ? undefined : finder.path
}

const waits = ({ finder, effort, time }: Town, p: Person) => effort <= 0 || !finder.serves(p, time)

const enter = ({ finder }: Town, p: Person, trail: Flat[] | null) => {
  const { actor, base } = p
  finder.leave(p)
  p.idler = 0
  p.best = Infinity
  p.trail = trail
  p.leg = trail && !finder.clear(actor.x, base, actor.z, trail[1][0], trail[1][1], TIGHT, BROAD) ? 0 : 1
}

const below = ({ home, base }: Person) => !home!.route && home!.y - base > HIGHER

const seek = (town: Town, p: Person, dt: number) => {
  const trail = waits(town, p) ? undefined : way(town, p)
  if (trail === undefined) return glide(town, p, dt, 5)
  const fresh = p.leg < 0
  p.jammed = false
  enter(town, p, trail)
  if (!fresh) p.tries++
  if (trail && p.tries < STUBBORN) {
    if (!fresh) p.rest = town.luck()
    return
  }
  if ((!fresh && hop(town, p, true)) || ((!below(p) || stranded(town, p)) && hop(town, p)) || fresh) return
  if (p.tries > 1) {
    p.tries = 1
    return perform(town, p, p.small ? SCRIPTS.fidget : SCRIPTS.linger)
  }
  p.rest = 2.5 + town.luck() * 3
  p.actor.play(look, p.rest, 0.34)
}

const loiters = (p: Person, dt: number, most: number) => {
  p.idler += dt
  if (mark.left < p.best - 0.2) {
    p.best = mark.left
    p.idler = 0
  }
  return p.idler > most
}

const parkedOn = ({ threat, clutter }: Town, p: Person) => (threat.speed < 1 && threat.covers(p.goalX, p.goalZ, 0.25) && Math.abs(p.base - threat.y) < 2) || (clutter !== null && clutter.covers(p.goalX, p.base, p.goalZ, ELBOWS))

const aim = (p: Person, x: number, z: number) => {
  mark.x = x
  mark.z = z
  mark.left = span(x - p.actor.x, z - p.actor.z)
  mark.ease = 1
}

const pursue = ({ finder }: Town, p: Person) => {
  const { actor, base, trail, leg } = p
  const at = trail && leg >= 0 ? trail[leg] : null
  if (!at) return aim(p, p.goalX, p.goalZ)
  aim(p, at[0], at[1])
  if (mark.left >= TURN) return
  const next = trail![leg + 1]
  if (!next) {
    if (span(p.goalX - actor.x, p.goalZ - actor.z) > 1) p.leg = -1
    return
  }
  if (mark.left >= 0.15 && !finder.clear(actor.x, base, actor.z, next[0], next[1], BROAD, BROAD)) {
    mark.ease = Math.max(0.3, mark.left / TURN)
    return
  }
  aim(p, next[0], next[1])
  p.leg++
  p.best = mark.left
}

export const back = (town: Town, p: Person, dt: number) => {
  const { actor, home } = p
  if (p.rest > 0) {
    p.rest -= dt
    glide(town, p, dt, 5)
    if (p.rest <= 0) p.leg = -1
    return
  }
  if (p.leg < 0) {
    if (town.finder.busy || waits(town, p) || !town.finder.clear(actor.x, p.base, actor.z, p.goalX, p.goalZ, TIGHT)) return seek(town, p, dt)
    enter(town, p, null)
  }
  const d = span(p.goalX - actor.x, p.goalZ - actor.z)
  if (d < TAKEN && parkedOn(town, p)) return perform(town, p, town.luck() < 0.5 ? SCRIPTS.cross : p.small ? SCRIPTS.fidget : SCRIPTS.linger)
  if (d < 0.32) return resume(town, p)
  if (d < CLOSE && p.stuck > 0.7) return resume(town, p, CLOSE)
  if (p.jammed) return seek(town, p, dt)
  pursue(town, p)
  if (loiters(p, dt, LOITER)) p.jammed = true
  steer(town, p, mark.x, mark.z, Math.min(home!.cruise * 1.15, 0.45 + d * 1.2) * mark.ease, dt, 3.4, p.trail !== null)
  p.stroll()
  if (!p.trail && p.stuck > LEANS && p.stuck - dt <= LEANS && below(p)) hop(town, p, true)
}

const scout = (town: Town, p: Person) => {
  const { actor, base, goalX, goalZ } = p
  if (!town.finder.busy) {
    town.effort -= GLANCE
    if (town.finder.clear(actor.x, base, actor.z, goalX, goalZ, TIGHT)) return enter(town, p, null)
  }
  const trail = way(town, p)
  if (trail === undefined) return
  enter(town, p, trail)
  if (!trail) p.left = 0
}

export const run = (town: Town, p: Person, dt: number) => {
  p.left -= dt
  if (p.leg < 0 && !waits(town, p)) scout(town, p)
  if (p.left <= 0 || p.jammed || arrive(p, 0.6)) {
    p.jammed = false
    p.tries = 0
    if (!p.script) return resume(town, p)
    const { aimed } = p
    perform(town, p, p.script)
    p.aimed = aimed
    return
  }
  pursue(town, p)
  if (loiters(p, dt, HURRY)) {
    if (p.tries++) p.jammed = true
    else p.leg = -1
    p.idler = 0
  }
  steer(town, p, mark.x, mark.z, p.haste * mark.ease, dt, 5.5, p.trail !== null)
}

export const dash = (p: Person, x: number, z: number, style: StyleId, most: number, then: Person['script']) => {
  p.mode = 'run'
  p.goalX = x
  p.goalZ = z
  p.haste = STYLES[style].speed * (0.6 + 0.4 * Math.min(1, p.actor.look.shape.tall))
  p.left = most
  p.script = then
  p.trail = null
  p.leg = p.idler = p.rest = 0
  p.best = Infinity
  p.tries = 1
  p.aimed = false
  p.actor.layer(null)
  p.actor.walk(style)
}

export const arriveBy = (town: Town, p: Person, x: number, y: number, z: number) => {
  const { actor } = p
  actor.x = p.oldX = x
  actor.y = p.base = y
  actor.z = p.oldZ = z
  resume(town, p)
  if (p.mode !== 'back') return
  actor.yaw = Math.atan2(x - p.goalX, z - p.goalZ)
  if (town.luck() < EAGER) {
    dash(p, p.goalX, p.goalZ, p.small ? 'skip' : 'jog', JOURNEY, null)
    p.leg = -1
    p.tries = 0
  }
  actor.settle()
}

export const join = (p: Person, x: number, z: number, toX: number, toZ: number, then: Person['script']) => {
  dash(p, x, z, p.small ? 'skip' : 'jog', JOURNEY, then)
  p.leg = -1
  p.tries = 0
  p.aimed = true
  p.aimX = toX
  p.aimZ = toZ
}

const ringPoint = (p: Person, ahead: number) => {
  const { home } = p
  const a = p.s + (p.dir * ahead) / p.far
  p.goalX = home!.x + Math.sin(a) * p.far
  p.goalZ = home!.z + Math.cos(a) * p.far
}

export const skating = (town: Town, p: Person, dt: number) => {
  const { actor, home } = p
  const { luck, solids } = town
  if (p.rest > 0) {
    p.rest -= dt
    const slow = Math.max(0.5, p.speed)
    p.speed = Math.max(0.5, p.speed - dt * 0.6)
    const x = actor.x + p.dirX * slow * dt
    const z = actor.z + p.dirZ * slow * dt
    if (solids.open(x, p.base, z)) {
      actor.x = x
      actor.z = z
    }
    if (actor.act === twirl) actor.yaw += dt * 13 * clamp(p.rest * 1.6, 0, 1) * clamp((2.1 - p.rest) * 3, 0, 1)
    if (p.rest > 0) return
    if (actor.act !== twirl && luck() < 0.45) {
      p.dirX *= slow
      p.dirZ *= slow
      return perform(town, p, SCRIPTS.slipped)
    }
    p.pause = 8 + luck() * 11
    ring(p)
  }
  if (p.jammed) {
    if (freed(town, p)) return
    p.dir = -p.dir
  }
  const a = Math.atan2(actor.x - home!.x, actor.z - home!.z)
  p.s = a
  ringPoint(p, 1.5)
  steer(town, p, p.goalX, p.goalZ, home!.cruise, dt, 2.6)
  actor.stage.lean = clamp(p.spin * p.speed * -0.14, -0.4, 0.4)
  actor.play(skate)
  p.pause -= dt
  if (p.pause > 0) return
  p.dirX = -Math.sin(actor.yaw)
  p.dirZ = -Math.cos(actor.yaw)
  if (luck() < 0.7) {
    p.rest = 2.1
    actor.play(twirl)
  } else {
    p.rest = 1
    actor.play(ACTS.wobble)
  }
}

export const swimming = (town: Town, p: Person, dt: number) => {
  const { actor, home } = p
  const { luck, threat } = town
  const rescue = p.wind > 0
  if (rescue) {
    p.goalX = home!.x
    p.goalZ = home!.z
  } else ringPoint(p, 1.4)
  const off = turnTo(p, Math.atan2(actor.x - p.goalX, actor.z - p.goalZ), dt, 14, 1.6)
  const goal = (rescue ? 1.3 : home!.cruise) * (off > 0.9 ? 0.4 : 1)
  p.speed += clamp(goal - p.speed, -1.6 * dt, 1.1 * dt)
  actor.x -= Math.sin(actor.yaw) * p.speed * dt
  actor.z -= Math.cos(actor.yaw) * p.speed * dt
  if (!rescue) p.s = Math.atan2(actor.x - home!.x, actor.z - home!.z)
  actor.play(p.afloat ? paddle : swim)
  p.pause -= dt
  if (p.pause < 0) {
    p.pause = 5 + luck() * 8
    if (!rescue && p.shown && span(actor.x - threat.x, actor.z - threat.z) < 60) town.splash(p, 0.04)
  }
  if (rescue && town.solids.wet(actor.x, actor.z) < 0.55) {
    p.wind = 0
    p.base = actor.y
    resume(town, p)
  }
}
