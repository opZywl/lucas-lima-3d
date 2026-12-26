import type { Walker } from '../types.ts'
import type { Animal } from './animal.ts'
import { CAR_HALF, type Danger } from './danger.ts'
import { clamp, follow, TAU, wrap } from './dice.ts'
import type { Footing } from './footing.ts'
import type { Herd } from './herd.ts'
import { LOOPS, SEATED, type Deed, type Habit, type Still } from './traits.ts'

export interface Senses {
  danger: Danger
  footing: Footing
  company: (() => readonly Walker[]) | null
}

export type Speeds = readonly [walk: number, trot: number, run: number]

const TURNS = [0, 0.45, -0.45, 0.95, -0.95, 1.5, -1.5, 2.2, -2.2]

const begin = (a: Animal, deed: Deed, least: number, most: number) => {
  a.deed = deed
  a.next = null
  a.act = null
  if (LOOPS.has(deed)) {
    a.still = deed as Still
    a.clock = a.between(least, most)
    return
  }
  if (SEATED.has(deed) && a.still !== 'sit') {
    a.deed = a.still = 'sit'
    a.clock = a.between(1.3, 2.4)
    a.next = deed
    return
  }
  if (!SEATED.has(deed)) a.still = 'idle'
  a.act = deed as Animal['act']
  a.actTime = 0
  a.clock = 30
}

const wander = (a: Animal, footing: Footing, speeds: Speeds) => {
  const reach = Math.max(a.radius, 0.5)
  for (let i = 0; i < 9; i++) {
    const turn = a.random() * TAU
    const far = Math.sqrt(a.random()) * reach
    const x = a.homeX + Math.sin(turn) * far
    const z = a.homeZ + Math.cos(turn) * far
    if (Math.hypot(x - a.x, z - a.z) < Math.min(1, reach * 0.5)) continue
    const fine = Number.isNaN(a.deck) ? (a.swims ? footing.depth(x, z) > 0.36 : footing.calm(x, z, a.trait.half + 0.1) && footing.path(a.x, a.z, x, z, a.trait.half)) : !footing.fence.hit(x, a.deck, z, a.trait.half)
    if (!fine) continue
    a.deed = 'wander'
    a.still = a.swims ? 'swim' : 'idle'
    a.act = null
    a.clock = 26
    const pace = a.swims ? 0.42 : a.trait.roam === 'trot' && a.random() < 0.62 ? speeds[1] : speeds[0]
    a.go(x, z, pace * a.between(0.9, 1.08), a.trait.long * 0.7)
    return true
  }
  return false
}

const pick = (a: Animal, footing: Footing, speeds: Speeds) => {
  const habits = a.trait.habits[a.pose] ?? a.trait.habits.stand
  let total = 0
  const usable = (habit: Habit) => habit[0] !== a.deed && (habit[0] !== 'wander' || a.radius >= 0.8)
  for (const habit of habits) if (usable(habit)) total += habit[1]
  if (!total) return begin(a, habits[0][0], habits[0][2], habits[0][3])
  let at = a.random() * total
  for (const habit of habits) {
    if (!usable(habit)) continue
    at -= habit[1]
    if (at > 0) continue
    if (habit[0] !== 'wander') return begin(a, habit[0], habit[2], habit[3])
    if (wander(a, footing, speeds)) return
    return begin(a, habits[0][0], 4, 8)
  }
}

const escape = (a: Animal, dx: number, dz: number, far: number, pace: number, senses: Senses, clear: (x: number, z: number) => boolean) => {
  const { footing } = senses
  const base = Math.atan2(dx, dz)
  for (const turn of TURNS) {
    const x = a.x + Math.sin(base + turn) * far
    const z = a.z + Math.cos(base + turn) * far
    if (!clear(x, z)) continue
    if (!Number.isNaN(a.deck)) {
      if (Math.hypot(x - a.homeX, z - a.homeZ) > a.radius + 0.4) continue
    } else if (a.swims ? footing.depth(x, z) < 0.3 : !footing.open(x, z, a.trait.half, 0.4) || !footing.path(a.x, a.z, x, z, a.trait.half)) continue
    a.go(x, z, pace, 0.3)
    return true
  }
  a.go(a.x + Math.sin(base) * far * 0.6, a.z + Math.cos(base) * far * 0.6, pace, 0.3)
  return false
}

const dodge = (a: Animal, danger: Danger, senses: Senses, speeds: Speeds, corridor: number) => {
  const { miss, time } = danger
  const ux = danger.vx / danger.speed
  const uz = danger.vz / danger.speed
  const side = Math.abs(miss) < 0.12 ? (a.random() < 0.5 ? -1 : 1) : Math.sign(miss)
  const extra = a.trait.escape * a.between(0.35, 0.8)
  const need = corridor + 0.35 - Math.abs(miss)
  const pace = clamp((need / Math.max(0.22, time - 0.2)) * 1.2, speeds[1], speeds[2] * 1.15)
  const along = a.trait.escape ? 0.45 : 0.08
  const width = corridor
  const clear = (x: number, z: number) => Math.abs((x - danger.x) * -uz + (z - danger.z) * ux) > width
  escape(a, -uz * side + ux * along, ux * side + uz * along, need + extra + a.between(0.1, 0.6), pace, senses, clear)
}

const run = (a: Animal, x: number, z: number, senses: Senses, speeds: Speeds, haste: number) => {
  const dx = a.x - x || 0.01
  const dz = a.z - z || 0.01
  const near = Math.hypot(dx, dz)
  const far = Math.max(2, a.trait.escape * a.between(0.7, 1.15))
  const clear = (px: number, pz: number) => Math.hypot(px - x, pz - z) > near
  escape(a, dx + (a.random() - 0.5) * near * 0.7, dz + (a.random() - 0.5) * near * 0.7, far, speeds[1] + (speeds[2] - speeds[1]) * haste, senses, clear)
}

const flee = (a: Animal) => {
  a.mode = 'flee'
  a.act = null
  a.next = null
  a.still = a.swims ? 'swim' : 'idle'
  a.deed = 'idle'
  a.fear = 1
  a.think = 0.22
}

const nearest = (a: Animal, company: readonly Walker[]) => {
  let best = -1
  let gap = 9
  for (let i = 0; i < company.length; i++) {
    const p = company[i]
    if (Math.abs(p.y - a.y) > 1.5 || Math.hypot(p.vx, p.vz) < 0.6) continue
    const d = Math.hypot(p.x - a.x, p.z - a.z)
    if (d > gap) continue
    gap = d
    best = i
  }
  return best
}

const playful = (a: Animal, dt: number, senses: Senses, speeds: Speeds) => {
  const { danger, company } = senses
  a.cooldown -= dt
  if (a.mode === 'chase' || a.mode === 'heel') {
    a.clock -= dt
    const lost = Math.hypot(a.x - a.homeX, a.z - a.homeZ) > (a.mode === 'chase' ? 34 : 22)
    if (a.mode === 'chase') {
      const side = (a.x - danger.x) * -danger.fz + (a.z - danger.z) * danger.fx < 0 ? -1 : 1
      const back = 0.6 + a.trait.long
      a.go(danger.x - danger.fx * back - danger.fz * side * 2.5, danger.z - danger.fz * back + danger.fx * side * 2.5, clamp(danger.speed * 1.12 + 0.8, speeds[1], speeds[2] * 1.12), 0.4)
      if (a.clock > 0 && !lost && danger.distance < 20 && danger.speed > 1.2) return true
    } else {
      const people = company?.() ?? []
      const p = people[a.think | 0]
      const speed = p ? Math.hypot(p.vx, p.vz) : 0
      if (p && speed > 0.3 && a.clock > 0 && !lost && Math.hypot(p.x - a.x, p.z - a.z) < 14) {
        const ux = p.vx / speed
        const uz = p.vz / speed
        const side = (a.x - p.x) * -uz + (a.z - p.z) * ux < 0 ? -1 : 1
        const x = p.x + ux * 0.9 - uz * side * 0.85
        const z = p.z + uz * 0.9 + ux * side * 0.85
        const gap = Math.hypot(x - a.x, z - a.z)
        a.go(x, z, clamp(speed + gap * 0.9 - 0.2, 0, speeds[2] * 0.7), 0.15)
        return true
      }
    }
    const barks = a.mode === 'chase'
    a.mode = 'wary'
    a.going = false
    a.cooldown = a.between(9, 20)
    a.think = 0
    begin(a, 'idle', 0.7, 1.2)
    if (barks) a.next = 'bark'
    a.joy = 1
    return true
  }
  const passed = danger.time === Infinity
  if (a.cooldown > 0 || (a.mode !== 'calm' && !passed) || a.radius < 2.5 || !Number.isNaN(a.deck)) return false
  if (danger.distance < 15 && danger.speed > 2.4 && danger.speed < 16) {
    a.mode = 'chase'
    a.clock = a.between(3, 6)
    a.still = 'idle'
    a.act = null
    a.joy = 1
    return true
  }
  const people = company?.()
  if (people && a.mode === 'calm' && a.still !== 'rest') {
    const who = nearest(a, people)
    if (who >= 0) {
      a.mode = 'heel'
      a.think = who
      a.clock = a.between(10, 24)
      a.still = 'idle'
      a.act = null
      a.joy = 0.8
      return true
    }
    a.cooldown = 1.5
  }
  return false
}

const attend = (a: Animal, dt: number, danger: Danger) => {
  const { trait } = a
  const loud = danger.horn > 0 && danger.distance < 60
  const curious = danger.distance < trait.notice && (danger.speed > 0.8 || danger.distance < 5)
  if ((curious && a.bored < trait.patience) || loud || a.mode === 'wary' || a.mode === 'flee') a.watch = Math.min(1, a.watch + dt * 3)
  else a.watch = Math.max(0, a.watch - dt * 0.7)
  a.bored = clamp(a.bored + (curious ? dt : -dt * 0.22), 0, trait.patience * 1.6)
  a.glance -= dt
  if (a.glance < 0) {
    a.glance = a.between(1.6, 6.5)
    const away = a.random() < 0.4
    a.glanceYaw = away ? 0 : a.between(-0.75, 0.75)
    a.glancePitch = away ? 0 : a.between(-0.14, 0.16)
  }
  let yaw = a.glanceYaw * (a.still === 'graze' || a.act ? 0.2 : 1)
  let pitch = a.glancePitch * (a.still === 'graze' || a.act ? 0.2 : 1)
  if (a.speed > 0.3) yaw = clamp(a.spin * 0.35, -0.5, 0.5) + yaw * 0.3
  if (a.watch > 0 && a.act !== 'groom') {
    const dx = danger.x - a.x
    const dz = danger.z - a.z
    const at = wrap(Math.atan2(-dx, -dz) - a.yaw)
    const limit = a.mode === 'flee' ? 0.5 : 1.25
    const share = a.watch * (Math.abs(at) > 2.4 ? 0 : 1)
    yaw += (clamp(at, -limit, limit) - yaw) * share
    pitch += (clamp(Math.atan2(danger.y + 0.7 - (a.y + 0.6 * a.scale), Math.max(1.5, danger.distance)), -0.3, 0.4) - pitch) * share
  }
  a.gazeYaw = follow(a.gazeYaw, yaw, 4.5, dt)
  a.gazePitch = follow(a.gazePitch, pitch, 4.5, dt)
  a.tilt = follow(a.tilt, a.id === 'dog' && a.watch > 0.5 && a.speed < 0.1 ? Math.sin(a.homeX + Math.floor(a.bored) * 2.1) * 0.24 : 0, 5, dt)
}

export function consider(a: Animal, dt: number, herd: Herd, senses: Senses, speeds: Speeds) {
  const { danger, footing } = senses
  const { trait } = a
  danger.meet(a.x, a.y, a.z)
  const corridor = CAR_HALF + trait.half + trait.shy + Math.min(1, danger.time * 0.4)
  const threat = danger.time < trait.nerve && Math.abs(danger.miss) < corridor
  const crowded = !a.tied && trait.flight > 0 && danger.distance < trait.flight && Math.abs(a.y - danger.y) < 6 && (danger.speed > 0.8 || danger.distance < trait.flight * 0.5)
  a.fear = Math.max(0, a.fear - dt * 0.4)
  a.joy = Math.max(a.mode === 'chase' || a.mode === 'heel' ? 0.8 : a.id === 'dog' && danger.distance < 9 ? 0.55 : 0.12, a.joy - dt * 0.12)
  a.heat = clamp(a.heat + (a.speed > speeds[1] * 1.2 ? dt * 0.4 : -dt * 0.09), 0, 1)
  attend(a, dt, danger)

  if (threat) {
    if (a.mode !== 'flee' || a.think <= 0) {
      const settled = a.mode === 'flee' && a.going && Math.abs((a.tx - danger.x) * -danger.vz + (a.tz - danger.z) * danger.vx) / Math.max(danger.speed, 0.1) > corridor * 0.85
      flee(a)
      if (!settled) dodge(a, danger, senses, speeds, corridor)
      if (trait.flight) herd.shout(danger.x, danger.z)
    }
  } else if (crowded && (a.mode !== 'flee' || (!a.going && a.think <= 0))) {
    const haste = clamp(1.3 - danger.distance / trait.flight + (danger.speed > 6 ? 0.4 : 0), 0.15, 1)
    run(a, danger.x, danger.z, senses, speeds, haste)
    flee(a)
    herd.shout(danger.x, danger.z)
  } else if (herd.alarm > 0 && !a.tied && a.mode === 'calm' && trait.flight && a.startle < 0) a.startle = a.between(0.05, 0.5)
  a.think -= a.mode === 'heel' ? 0 : dt

  if (a.startle >= 0) {
    a.startle -= dt
    if (a.startle < 0 && a.mode === 'calm') {
      run(a, herd.alarmX, herd.alarmZ, senses, speeds, a.between(0.35, 0.85))
      flee(a)
    }
  }
  if (a.id === 'dog' && !threat && playful(a, dt, senses, speeds)) return

  if (a.mode === 'flee') {
    if (a.going) return
    a.mode = 'wary'
    begin(a, a.id === 'hare' && a.random() < 0.6 ? 'alert' : a.swims ? 'swim' : 'idle', 1.6, 4.2)
    a.next = trait.flight && a.random() < 0.4 ? (a.id === 'reindeer' || a.id === 'sheep' ? (a.random() < 0.5 ? 'stamp' : 'shake') : null) : null
    return
  }
  if (a.act) {
    a.clock -= dt
    if (a.clock > 0) return
    a.act = null
  }
  if (a.going) {
    a.clock -= dt
    if (a.clock < 0) a.going = false
    return
  }
  a.clock -= dt
  if (a.still === 'graze' && a.mode === 'calm' && a.watch > 0.6 && danger.distance < trait.notice * 0.55 && a.bored < 1.2 && trait.flight > 0) begin(a, 'idle', 2, 4.5)
  if (a.deed !== 'wander' && a.clock > 0) return
  if (a.next && a.speed > 0.35) return
  if (a.next) return begin(a, a.next, 3, 6)
  if (a.mode === 'wary') {
    a.mode = 'calm'
    if (Math.hypot(a.x - a.homeX, a.z - a.homeZ) > (a.tied ? 0.3 : a.radius + 1) && (!trait.flight || a.tied || Math.hypot(a.homeX - danger.x, a.homeZ - danger.z) > trait.flight + 1)) {
      a.deed = 'wander'
      a.still = a.swims ? 'swim' : 'idle'
      a.clock = 40
      const turn = a.random() * TAU
      const far = a.tied ? 0 : a.radius * 0.6 * a.random()
      a.go(a.homeX + Math.sin(turn) * far, a.homeZ + Math.cos(turn) * far, a.swims ? 0.5 : trait.escape > 8 || a.id === 'dog' ? speeds[1] : speeds[0], a.tied ? 0.12 : 0.4)
      return
    }
  }
  pick(a, footing, speeds)
}
