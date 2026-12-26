import { ACTS, GAITS, STYLES, type StyleId } from '../acting/index.ts'
import { clamp, span } from './dice.ts'
import { arrive, fits, glide, ring, steer, turnTo } from './moving.ts'
import type { Person, Town } from './person.ts'
import { perform, SCRIPTS } from './scripts.ts'
import { resume } from './stays.ts'

const SIDE = 0.62
const { look, phone, stretch, wait, photo, shift, sip, skate, twirl, swim, talk } = ACTS
const BREAKS = [look, phone, look, stretch, wait, photo, shift, sip]
const YOUNG_BREAKS = [look, shift, stretch, look]

const pauseHere = (town: Town, p: Person) => {
  const { actor } = p
  return !town.solids.paved(actor.x, actor.z) && fits(town, p, actor.x, actor.z)
}

export const walk = (town: Town, p: Person, dt: number) => {
  const { actor, home } = p
  const route = home!.route!
  const { luck, threat } = town
  if (home!.gift) p.pause = 9
  if (p.rest > 0) {
    p.rest -= dt
    glide(p, dt, 5)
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
  p.s += clamp((actor.x - route.px) * route.dx + (actor.z - route.pz) * route.dz, -0.6, 0.6)
  if (route.loop) p.s = route.wrap(p.s)
  else if (p.dir > 0 && p.s > route.total - 0.9) p.dir = -1
  else if (p.dir < 0 && p.s < 0.9) p.dir = 1
  route.sample(p.s + p.dir * (1 + p.speed * 0.55))
  const dx = route.dx * p.dir
  const dz = route.dz * p.dir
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
  const q = lead.actor
  const sin = Math.sin(q.yaw)
  const cos = Math.cos(q.yaw)
  const side = fits(town, p, q.x + cos * p.dir * SIDE, q.z - sin * p.dir * SIDE) ? p.dir * SIDE : 0
  const back = side ? 0.08 : 0.8
  const dx = q.x + cos * side + sin * back - actor.x
  const dz = q.z - sin * side + cos * back - actor.z
  const d = span(dx, dz)
  if (d > 14 && lead.mode === 'walk') return resume(town, p)
  if (lead.speed < 0.25 && d < 0.75) {
    glide(p, dt, 5)
    turnTo(p, q.yaw + p.dir * 0.55, dt, 9, 2)
    if (p.speed < 0.2 && actor.act === GAITS[home!.style]) actor.play(town.luck() < 0.5 ? look : shift, 0, 0.34)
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

export const back = (town: Town, p: Person, dt: number) => {
  const { actor, home } = p
  const d = span(p.goalX - actor.x, p.goalZ - actor.z)
  if (d < 0.32 || (d < 0.7 && p.stuck > 0.7)) return resume(town, p)
  steer(town, p, p.goalX, p.goalZ, Math.min(home!.cruise * 1.15, 0.45 + d * 1.2), dt)
  p.stroll()
}

export const run = (town: Town, p: Person, dt: number) => {
  p.left -= dt
  if (p.left <= 0 || arrive(p, 0.6)) {
    if (p.script) perform(town, p, p.script)
    else resume(town, p)
    return
  }
  steer(town, p, p.goalX, p.goalZ, p.haste, dt, 5.5)
}

export const dash = (p: Person, x: number, z: number, style: StyleId, most: number, then: Person['script']) => {
  p.mode = 'run'
  p.goalX = x
  p.goalZ = z
  p.haste = STYLES[style].speed * (0.6 + 0.4 * Math.min(1, p.actor.look.shape.tall))
  p.left = most
  p.script = then
  p.rest = 0
  p.actor.layer(null)
  p.actor.walk(style)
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
  actor.play(swim)
  if (rescue && town.solids.wet(actor.x, actor.z) < 0.55) {
    p.wind = 0
    p.base = actor.y
    resume(town, p)
  }
}
