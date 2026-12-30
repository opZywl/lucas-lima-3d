import { clamp, span, wrap } from './dice.ts'
import type { Person, Town } from './person.ts'
import { HALF_LENGTH, HALF_WIDTH } from './threat.ts'

const FEELERS = [0.6, -0.6, 1.25, -1.25, 1.95, -1.95]
const SLIPS = [0.4, -0.4, 0.85, -0.85, 1.35, -1.35, 1.65, -1.65]
const ALONG = [0.4, 0.85, 1.35, 1.65, 2, -0.4, -0.85, -1.35, -1.65, -2]
const KEEP = 0.3
const AHEAD = 0.8
const PATIENCE = 2.4
const GHOST = 2.2
const SKIN = 0.08
const OVER = 0.55
const ISLE = 2
const SHY = 0.35

export const facing = (p: Person, x: number, z: number) => Math.atan2(p.actor.x - x, p.actor.z - z)

export const turnTo = (p: Person, goal: number, dt: number, stiff: number, limit: number) => {
  const { actor } = p
  const off = Math.abs(wrap(goal - actor.yaw))
  const steps = Math.max(1, Math.ceil(dt * 60))
  const h = dt / steps
  const damp = 2 * Math.sqrt(stiff)
  for (let i = 0; i < steps; i++) {
    p.spin = clamp(p.spin + (wrap(goal - actor.yaw) * stiff - p.spin * damp) * h, -limit, limit)
    actor.yaw += p.spin * h
  }
  actor.yaw = wrap(actor.yaw)
  return off
}

export const fits = (town: Town, p: Person, x: number, z: number) => town.solids.open(x, p.base, z)

export const goes = ({ solids }: Town, p: Person, x: number, z: number) => {
  const { actor, base } = p
  if (solids.open(x, base, z)) return true
  if (solids.open(actor.x, base, actor.z)) return false
  return !solids.hit(x, base + OVER, z, SKIN) || solids.hit(actor.x, base + OVER, actor.z, SKIN)
}

export const glide = (town: Town, p: Person, dt: number, brake: number) => {
  const { actor } = p
  if (p.speed <= 0) return
  p.speed = Math.max(0, p.speed - brake * dt)
  const x = actor.x - Math.sin(actor.yaw) * p.speed * dt
  const z = actor.z - Math.cos(actor.yaw) * p.speed * dt
  if (goes(town, p, x, z)) {
    actor.x = x
    actor.z = z
  } else p.speed = 0
}

export const stranded = ({ finder }: Town, { actor, base }: Person) => {
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    if (finder.clear(actor.x, base, actor.z, actor.x + Math.sin(a) * ISLE, actor.z + Math.cos(a) * ISLE, SKIN)) return false
  }
  return true
}

const slip = (town: Town, p: Person, aim: number, far: number) => {
  const { actor } = p
  for (const turn of town.time - p.slid < KEEP ? ALONG : SLIPS) {
    const x = actor.x - Math.sin(aim + turn * p.side) * far
    const z = actor.z - Math.cos(aim + turn * p.side) * far
    if (!fits(town, p, x, z)) continue
    actor.x = x
    actor.z = z
    if (turn < 0) p.side = -p.side
    p.slid = town.time
    return true
  }
  return false
}

export const steer = (town: Town, p: Person, tx: number, tz: number, goal: number, dt: number, sharp = 3.4, sure = false) => {
  const { actor } = p
  const { x, z } = actor
  let dx = tx - x
  let dz = tz - z
  const size = span(dx, dz) || 1
  dx /= size
  dz /= size
  let slow = 1
  let pushed = false
  const { near } = town
  for (let i = 0; i < near.length; i++) {
    const q = near[i]
    if (q === p || q.home === p.home?.lead || q.home === p.home?.mate) continue
    const rx = q.actor.x - x
    if (rx > 2.41 || rx < -2.41) continue
    const rz = q.actor.z - z
    const square = rx * rx + rz * rz
    if (square > 5.8 || square < 1e-6) continue
    const d = Math.sqrt(square)
    const ahead = (rx * dx + rz * dz) / d
    if (ahead < 0.2) continue
    const across = rx * -dz + rz * dx
    const sign = Math.abs(across) < 0.1 ? -1 : -Math.sign(across)
    const push = (1 - d / 2.41) * ahead * 1.3 * sign
    const ox = -dz * push
    dz += dx * push
    dx += ox
    pushed = true
    if (d < 0.75 && ahead > 0.8) slow = Math.min(slow, 0.45)
  }
  if (sure && pushed) {
    const n = span(dx, dz) || 1
    if (!fits(town, p, x + (dx / n) * SHY, z + (dz / n) * SHY)) {
      dx = (tx - x) / size
      dz = (tz - z) / size
    }
  }
  const { threat } = town
  const cx = x - threat.x
  const cz = z - threat.z
  if (cx * cx + cz * cz < 64 && Math.abs(p.base - threat.y) < 1.8) {
    const { fx, fz } = threat
    const berth = sure ? 0.06 : 0.62
    const reach = sure ? Math.min(size, 3.5) : 3.5
    const wide = HALF_WIDTH + berth
    const long = HALF_LENGTH + berth
    const lx = cx * -fz + cz * fx
    const lz = cx * fx + cz * fz
    const ax = dx * -fz + dz * fx
    const az = dx * fx + dz * fz
    let inside = false
    for (let t = 0.4; t < reach && !inside; t += 0.75) inside = Math.abs(lx + ax * t) < wide && Math.abs(lz + az * t) < long
    if (inside) {
      let gx: number
      let gz: number
      if (Math.abs(lx) >= wide - 0.05) {
        gx = Math.sign(lx) * (wide + 0.25)
        gz = (Math.sign(az) || 1) * (long + 0.4)
      } else {
        gx = (Math.abs(ax) > 0.25 ? Math.sign(ax) : Math.sign(lx) || 1) * (wide + 0.25)
        gz = Math.sign(lz || 1) * (long + 0.15)
      }
      const ux = gx - lx
      const uz = gz - lz
      const n = span(ux, uz) || 1
      dx = (ux * -fz + uz * fx) / n
      dz = (ux * fx + uz * fz) / n
    }
  }
  const n = span(dx, dz) || 1
  dx /= n
  dz /= n
  p.ghost = Math.max(0, p.ghost - dt)
  if (!sure && goal > 0 && size > 0.5 && p.ghost <= 0) {
    p.detour = Math.max(0, p.detour - dt)
    const reach = Math.min(AHEAD, size)
    if (!fits(town, p, x + dx * reach, z + dz * reach) && fits(town, p, x, z)) {
      if (p.detour <= 0) p.side = -p.side
      p.detour = 0.9
      slow = Math.min(slow, 0.25)
      for (let i = 0; i < FEELERS.length; i++) {
        const a = FEELERS[i] * p.side
        const c = Math.cos(a)
        const s = Math.sin(a)
        const nx = dx * c + dz * s
        const nz = dz * c - dx * s
        if (!fits(town, p, x + nx * reach, z + nz * reach)) continue
        dx = nx
        dz = nz
        slow = 0.7
        if (i % 2) p.side = -p.side
        break
      }
      p.laneTo = 0
      p.lane *= 1 - Math.min(1, dt * 2.5)
    }
  }
  const off = turnTo(p, Math.atan2(-dx, -dz), dt, 36, sharp)
  if (off > 0.9) slow = Math.min(slow, off > 1.8 ? 0.12 : 0.4)
  p.speed += clamp(goal * slow - p.speed, -5 * dt, 3.4 * dt)
  p.stuck = goal > 0.3 && p.speed < goal * 0.35 ? p.stuck + dt : Math.max(0, p.stuck - dt * 2)
  if (p.stuck > PATIENCE) {
    p.stuck = 0
    if (p.shown) p.jammed = true
    else p.ghost = GHOST
  }
  if (p.shown) p.ghost = 0
  const px = actor.x - Math.sin(actor.yaw) * p.speed * dt
  const pz = actor.z - Math.cos(actor.yaw) * p.speed * dt
  if (p.ghost > 0 || goes(town, p, px, pz)) {
    actor.x = px
    actor.z = pz
  } else if (!slip(town, p, Math.atan2(-dx, -dz), Math.max(p.speed, 0.4) * dt)) p.speed *= 0.5
}

export const arrive = (p: Person, reach: number) => {
  const dx = p.goalX - p.actor.x
  const dz = p.goalZ - p.actor.z
  return dx * dx + dz * dz < reach * reach
}

export const ring = (p: Person) => {
  const { home, actor } = p
  p.far = home!.radius
  p.s = Math.atan2(actor.x - home!.x, actor.z - home!.z)
}
