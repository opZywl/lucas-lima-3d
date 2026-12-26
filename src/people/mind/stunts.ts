import { ACTS } from '../acting/index.ts'
import { clamp, smooth, span, TAU } from './dice.ts'
import { facing, goes, turnTo } from './moving.ts'
import type { Person, Town } from './person.ts'
import { perform, SCRIPTS, temper } from './scripts.ts'
import { resume } from './stays.ts'
import { BONNET, CAB } from './threat.ts'

const AIR = 0.5
const EASY = 2.4
const PULL = 17
const NOSE = 0.13
const DEEP = 0.9
const WIDE = 0.27
const THIN = 0.04
const TALL = 0.55
const FARTHER = [1, 1.4, 1.8, 2.3]
const LEDGE = 0.5
const DROP = 3.2
const HOP = 3.1
const RISE = 0.9
const CLEAR = 0.35
const OFF = 2.4
const SHELL = 0.2
const DENT = 0.6
const BOUNCE = 4.8
const SHED = 1.2
const GLASS = 1
const SKIP = 7
const BUMP = 0.62
const BOWL = 2.4
export const FASTEST = 30
const HOPS = [0.9, 1.4, 2, 2.6]

const release = (p: Person) => {
  p.actor.layer(null)
  p.speed = 0
  p.rest = 0
  p.script = p.trail = null
  p.dodge = 0
  p.aimed = false
}

const airOf = ({ far }: Person) => (far > EASY ? AIR * Math.sqrt(far / EASY) : AIR)

export const leap = ({ solids }: Town, p: Person, dirX: number, dirZ: number, far: number, wait: number) => {
  const { actor } = p
  for (const more of FARTHER) {
    if (!solids.open(actor.x + dirX * far * more, p.base, actor.z + dirZ * far * more)) continue
    far *= more
    break
  }
  release(p)
  p.mode = 'leap'
  p.air = 0
  p.wind = clamp(wait * 0.2, 0.04, 0.13)
  p.dirX = dirX
  p.dirZ = dirZ
  p.far = far
  p.high = 0.3 + 0.14 * far
  actor.stage.air = airOf(p)
  actor.stage.lean = clamp(dirX * Math.cos(actor.yaw) - dirZ * Math.sin(actor.yaw), -1, 1)
  actor.again(ACTS.leap, p.wind)
}

export const leaping = (town: Town, p: Person, dt: number) => {
  const { actor } = p
  const time = airOf(p)
  const was = clamp((p.air - p.wind) / time, 0, 1)
  p.air += dt
  const u = clamp((p.air - p.wind) / time, 0, 1)
  if (u > was) {
    const step = p.far * ((1 - was) ** 1.7 - (1 - u) ** 1.7)
    const x = actor.x + p.dirX * step
    const z = actor.z + p.dirZ * step
    if (goes(town, p, x, z)) {
      actor.x = x
      actor.z = z
    }
  }
  const { threat } = town
  const { aimed } = p
  turnTo(p, aimed ? facing(p, p.aimX, p.aimZ) : facing(p, threat.x, threat.z), dt, 90, 8)
  actor.stage.lean = clamp(p.dirX * Math.cos(actor.yaw) - p.dirZ * Math.sin(actor.yaw), -1, 1)
  p.lift = 4 * p.high * u * (1 - u)
  if (u < 1) return
  p.lift = 0
  p.dirX = p.dirZ = 0
  actor.steps.reset()
  const roll = town.luck()
  const { scolded, amused, relieved, thrilled } = SCRIPTS
  perform(town, p, p.small ? (roll < 0.7 ? thrilled : amused) : roll < 0.4 ? scolded : roll < 0.7 ? amused : relieved)
  p.aimed = aimed
}

const whirl = (p: Person, wheel: boolean) => {
  const { actor } = p
  const count = p.vy > 8.6 ? 2 : 1
  const sin = Math.sin(actor.yaw)
  const cos = Math.cos(actor.yaw)
  p.turns = wheel ? 0 : count * TAU * (p.dirX * sin + p.dirZ * cos > 0 ? -1 : 1)
  p.rolls = wheel ? count * TAU * (p.dirX * cos - p.dirZ * sin > 0 ? -1 : 1) : 0
  p.rolled = 0
}

export const launch = (town: Town, p: Person, vx: number, vy: number, vz: number, stray = 0.7) => {
  const { actor } = p
  release(p)
  p.mode = 'fly'
  p.air = 0
  p.hits++
  p.skips = 0
  const { luck } = town
  const veer = (luck() - 0.5) * stray
  p.dirX = vx * Math.cos(veer) + vz * Math.sin(veer)
  p.dirZ = vz * Math.cos(veer) - vx * Math.sin(veer)
  p.vy = vy * (0.88 + 0.26 * luck())
  whirl(p, luck() < 0.36)
  p.wind = 0
  actor.y = p.base + p.lift + 0.02
  p.lift = 0
  actor.flip = 0
  actor.again(ACTS.flail)
}

export const struck = (town: Town, p: Person) => {
  const { threat, luck } = town
  const { speed, tx, tz } = threat
  threat.aim(p.actor.x, p.actor.z)
  const sign = Math.abs(threat.lateral) < 0.15 ? p.side : Math.sign(threat.lateral)
  const aside = (2.3 + speed * 0.03 + luck() * 1.2) * sign
  const ahead = Math.min(FASTEST, speed * 1.04 + 1.3)
  town.thud(p, clamp(0.3 + speed * 0.03, 0.3, 0.9))
  launch(town, p, tx * ahead - tz * aside, 5 + Math.min(4.4, speed * 0.2) + luck() * 0.6, tz * ahead + tx * aside, 0.14)
}

export const hop = (town: Town, p: Person, up = false) => {
  const { solids, ground } = town
  const { actor, base } = p
  const aim = Math.atan2(p.goalX - actor.x, p.goalZ - actor.z)
  for (let i = 0; i < (up ? 3 : 8); i++) {
    const a = aim + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * TAU) / 8
    for (const far of HOPS) {
      const x = actor.x + Math.sin(a) * far
      const z = actor.z + Math.cos(a) * far
      const floor = solids.floor(x, z, up ? base + RISE : base)
      const rise = floor - base
      if (Math.abs(rise) < LEDGE || rise < -DROP || rise > 0 !== up || ground.water(x, z) - floor > THIN) continue
      if (solids.hit(x, floor, z) || solids.hit((actor.x + x) / 2, Math.max(base, floor), (actor.z + z) / 2)) continue
      release(p)
      p.mode = 'fly'
      p.air = p.turns = p.rolls = p.rolled = p.lift = 0
      p.high = rise
      p.vy = up ? Math.sqrt(2 * PULL * (rise + CLEAR)) : HOP
      p.far = (p.vy + Math.sqrt(p.vy * p.vy - 2 * PULL * rise)) / PULL
      p.fromX = actor.x
      p.fromZ = actor.z
      p.dirX = x - actor.x
      p.dirZ = z - actor.z
      actor.y = base
      actor.stage.lean = 0
      actor.stage.air = p.far
      actor.again(ACTS.leap, THIN)
      return true
    }
  }
  return false
}

const hopping = (town: Town, p: Person, dt: number) => {
  const { actor, base, high, far } = p
  p.air += dt
  const u = Math.min(1, p.air / far)
  const over = high > 0 ? smooth((u - 0.3) / 0.6) : 1 - (1 - u) ** 1.7
  actor.x = p.fromX + p.dirX * over
  actor.z = p.fromZ + p.dirZ * over
  actor.y = base + p.vy * p.air - (PULL / 2) * p.air * p.air
  turnTo(p, Math.atan2(-p.dirX, -p.dirZ), dt, 60, 7)
  if (u < 1) return
  actor.y = p.base = base + high
  p.dirX = p.dirZ = 0
  resume(town, p)
}

const barred = ({ solids }: Town, { actor: { x: ax, z: az } }: Person, x: number, y: number, z: number) => {
  const pad = solids.hit(ax, y, az) ? THIN : WIDE
  if (solids.hit(x, y, z, pad) && !solids.hit(ax, y, az, pad)) return true
  return solids.hit(x, y + TALL, z, THIN) && !solids.hit(ax, y + TALL, az, THIN)
}

const shed = (town: Town, p: Person) => {
  const { threat, solids } = town
  const { actor } = p
  if (Math.abs(actor.y - threat.y) > 2.4) return
  let deep = threat.overlap(actor.x, actor.z, SHELL)
  if (!deep) return
  const { top, vx, vz, fx, fz, side, ahead } = threat
  if (actor.y >= top) return
  let { gapX, gapZ } = threat
  if (p.vy < 0 && actor.y > top - DENT) {
    const sign = Math.abs(side) < 0.1 ? p.side : Math.sign(side)
    actor.y = top
    p.vy = BOUNCE
    p.dirX = vx * 0.8 - fz * sign * 3.4
    p.dirZ = vz * 0.8 + fx * sign * 3.4
    town.thud(p, 0.3)
    return
  }
  if (ahead < CAB && ahead > CAB - GLASS && actor.y > threat.y + BONNET - LEDGE) {
    deep = CAB - ahead + THIN
    gapX = fx
    gapZ = fz
  }
  const x = actor.x + gapX * deep
  const z = actor.z + gapZ * deep
  if (solids.hit(x, actor.y, z, THIN)) {
    p.vy = Math.max(p.vy, BOUNCE)
    return
  }
  actor.x = x
  actor.z = z
  const slow = SHED + (vx - p.dirX) * gapX + (vz - p.dirZ) * gapZ
  if (slow <= 0) return
  p.dirX += gapX * slow
  p.dirZ += gapZ * slow
}

const bowl = (town: Town, p: Person) => {
  const pace = span(p.dirX, p.dirZ)
  if (pace < BOWL) return
  const { near } = town
  const { x, y, z } = p.actor
  for (let i = 0; i < near.length; i++) {
    const q = near[i]
    const dx = q.actor.x - x
    if (dx > BUMP || dx < -BUMP) continue
    const dz = q.actor.z - z
    if (q === p || dx * dx + dz * dz > BUMP * BUMP || dx * p.dirX + dz * p.dirZ <= 0 || q.base - y > 1.2 || y - q.base > 1.4) continue
    if (q.kept || q.numb > 0 || q.mode === 'fly' || q.mode === 'leap' || q.mode === 'swim' || q.mode === 'ride') continue
    const size = span(dx, dz) || 1
    const nx = dx / size
    const nz = dz / size
    q.numb = 0.7
    if (q.small) leap(town, q, nx, nz, 1.2, 0.04)
    else {
      town.thud(q, 0.3)
      launch(town, q, p.dirX * 0.7 + nx * 1.4, 3.4 + Math.min(2.6, pace * 0.17), p.dirZ * 0.7 + nz * 1.4)
    }
    p.dirX *= 0.78
    p.dirZ *= 0.78
    return
  }
}

export const flying = (town: Town, p: Person, dt: number) => {
  const { actor } = p
  const { solids, ground } = town
  if (p.turns === 0 && p.rolls === 0) return hopping(town, p, dt)
  p.air += dt
  p.vy -= PULL * dt
  if (p.apart < 9) shed(town, p)
  bowl(town, p)
  let y = actor.y + p.vy * dt
  let x = actor.x + p.dirX * dt
  let z = actor.z + p.dirZ * dt
  if (barred(town, p, x, y, z)) {
    town.clutter?.knock(solids.owner, p.dirX, p.dirZ)
    if (!barred(town, p, x, y, actor.z)) p.dirZ *= -0.35
    else if (!barred(town, p, actor.x, y, z)) p.dirX *= -0.35
    else {
      p.dirX *= -0.35
      p.dirZ *= -0.35
    }
    x = actor.x
    z = actor.z
  } else if (p.vy < 0 && solids.hit(x, y, z, THIN) && !solids.hit(actor.x, actor.y, actor.z, THIN)) {
    const pace = span(p.dirX, p.dirZ) || 1
    const more = Math.max(1, OFF / pace)
    p.dirX *= more
    p.dirZ *= more
    p.vy = HOP
    y = actor.y
    town.thud(p, 0.2)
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
  const pace = span(p.dirX, p.dirZ)
  const skips = pace > SKIP && !p.skips
  if (!skips && left < NOSE && p.vy < 0 && actor.act !== ACTS.plop) actor.play(ACTS.plop, 0.5)
  if (left > 0) return
  actor.y = p.base = floor
  actor.flip = actor.roll = 0
  if (skips) {
    p.skips++
    p.vy = 2.9 + Math.min(1.7, pace * 0.07)
    p.dirX *= 0.64
    p.dirZ *= 0.64
    whirl(p, p.rolls !== 0)
    town.thud(p, 0.3)
    return
  }
  const keep = pace > 0 ? Math.min(1, 3.4 / pace) * 0.75 : 0
  p.dirX *= keep
  p.dirZ *= keep
  town.thud(p, 0.34)
  perform(town, p, SCRIPTS[temper(p, town.luck)])
}
