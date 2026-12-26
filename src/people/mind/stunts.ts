import { ACTS } from '../acting/index.ts'
import { clamp, span, TAU } from './dice.ts'
import { facing, turnTo } from './moving.ts'
import type { Person, Town } from './person.ts'
import { perform, SCRIPTS, temper } from './scripts.ts'

const AIR = 0.5
const PULL = 17
const NOSE = 0.13
const DEEP = 0.9

const release = (p: Person) => {
  p.actor.layer(null)
  p.speed = 0
  p.rest = 0
  p.script = null
  p.dodge = 0
}

export const leap = (town: Town, p: Person, dirX: number, dirZ: number, far: number, wait: number) => {
  const { actor } = p
  release(p)
  p.mode = 'leap'
  p.air = 0
  p.wind = clamp(wait * 0.2, 0.04, 0.13)
  p.fromX = actor.x
  p.fromZ = actor.z
  p.dirX = dirX
  p.dirZ = dirZ
  p.far = far
  p.high = 0.3 + 0.14 * far
  actor.stage.lean = clamp(dirX * Math.cos(actor.yaw) - dirZ * Math.sin(actor.yaw), -1, 1)
  actor.again(ACTS.leap, p.wind)
}

export const leaping = (town: Town, p: Person, dt: number) => {
  const { actor } = p
  p.air += dt
  const u = clamp((p.air - p.wind) / AIR, 0, 1)
  if (u > 0) {
    const away = p.far * (1 - (1 - u) ** 1.7)
    const x = p.fromX + p.dirX * away
    const z = p.fromZ + p.dirZ * away
    if (town.solids.open(x, p.base, z) || !town.solids.open(actor.x, p.base, actor.z)) {
      actor.x = x
      actor.z = z
    }
  }
  const { threat } = town
  turnTo(p, facing(p, threat.x, threat.z), dt, 90, 8)
  actor.stage.lean = clamp(p.dirX * Math.cos(actor.yaw) - p.dirZ * Math.sin(actor.yaw), -1, 1)
  p.lift = 4 * p.high * u * (1 - u)
  if (u < 1) return
  p.lift = 0
  p.dirX = p.dirZ = 0
  actor.steps.reset()
  const roll = town.luck()
  const { scolded, amused, relieved, thrilled } = SCRIPTS
  perform(town, p, p.small ? (roll < 0.7 ? thrilled : amused) : roll < 0.4 ? scolded : roll < 0.7 ? amused : relieved)
}

export const launch = (town: Town, p: Person, vx: number, vy: number, vz: number) => {
  const { actor } = p
  release(p)
  p.mode = 'fly'
  p.air = 0
  p.hits++
  const { luck } = town
  const veer = (luck() - 0.5) * 0.7
  p.dirX = vx * Math.cos(veer) + vz * Math.sin(veer)
  p.dirZ = vz * Math.cos(veer) - vx * Math.sin(veer)
  p.vy = vy * (0.88 + 0.26 * luck())
  const count = p.vy > 8.6 ? 2 : 1
  const sin = Math.sin(actor.yaw)
  const cos = Math.cos(actor.yaw)
  const wheel = luck() < 0.36
  p.turns = wheel ? 0 : count * TAU * (p.dirX * sin + p.dirZ * cos > 0 ? -1 : 1)
  p.rolls = wheel ? count * TAU * (p.dirX * cos - p.dirZ * sin > 0 ? -1 : 1) : 0
  p.rolled = 0
  p.wind = 0
  actor.y = p.base + p.lift + 0.02
  p.lift = 0
  actor.flip = 0
  actor.again(ACTS.flail)
}

export const flying = (town: Town, p: Person, dt: number) => {
  const { actor } = p
  const { solids, ground } = town
  p.air += dt
  p.vy -= PULL * dt
  const y = actor.y + p.vy * dt
  let x = actor.x + p.dirX * dt
  let z = actor.z + p.dirZ * dt
  if (solids.hit(x, y, z) && !solids.hit(actor.x, y, actor.z)) {
    if (!solids.hit(x, y, actor.z)) p.dirZ *= -0.35
    else if (!solids.hit(actor.x, y, z)) p.dirX *= -0.35
    else {
      p.dirX *= -0.35
      p.dirZ *= -0.35
    }
    x = actor.x
    z = actor.z
  }
  actor.x = x
  actor.z = z
  actor.y = y
  const floor = solids.floor(x, z, y + 0.2)
  const drop = y - floor
  const left = drop <= 0 && p.vy < 0 ? 0 : (p.vy + Math.sqrt(p.vy * p.vy + 2 * PULL * Math.max(0, drop))) / PULL
  const k = clamp(dt / Math.max(left - 0.05, dt), 0, 1)
  actor.flip += (p.turns - actor.flip) * k
  p.rolled += (p.rolls - p.rolled) * k
  actor.roll = p.rolled + 0.3 * Math.sin(p.air * 5) * clamp(left * 3, 0, 1)
  const sea = ground.water(x, z)
  if (sea - floor > DEEP && y < sea - 0.55 && p.vy < 0) {
    actor.flip = actor.roll = 0
    actor.y = sea - 0.9 * actor.look.shape.tall
    town.splash(p)
    p.mode = 'swim'
    p.wind = 1
    p.speed = 0.3
    actor.steps.reset()
    actor.play(ACTS.swim, 0, 0.12)
    return
  }
  if (left < NOSE && p.vy < 0 && actor.act !== ACTS.plop) actor.play(ACTS.plop, 0.5)
  if (left > 0) return
  actor.y = p.base = floor
  actor.flip = actor.roll = 0
  const pace = span(p.dirX, p.dirZ)
  const keep = pace > 0 ? Math.min(1, 2.6 / pace) * 0.6 : 0
  p.dirX *= keep
  p.dirZ *= keep
  town.thud(p, 0.34)
  perform(town, p, SCRIPTS[temper(p, town.luck)])
}
