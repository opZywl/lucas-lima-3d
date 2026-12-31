import { slopeQuat, turnBy, vec, type Quat, type Vec } from '../physics/math.ts'
import type { Physics } from '../physics/world.ts'
import type { Line } from './line.ts'

export const FALL = 32
const ASIDE = [7, 9.5, 12.5, 16, 20.5]
const ALONG = [0, 5, -5, 11, -10]
export const CHOICES = ASIDE.length * ALONG.length * 2
const BERTH = 4.6
const LEVEL = 7
const DEEP = 1.25
const ROOM = 3.2
const STEP = 1.6
const STEEP = 0.8
const ROUGH = 1.15
const HIGH = 1.6
const FASTEST = 27
const SAMPLES = 9
const WIDE = 1.05
const MIDDLE = 0.95
const LEAN = 0.35
const DOWN = vec(0, -1, 0)
const BOX = { x: 1.2, y: 0.72, z: 2.35 }
const CORNERS = [[-1.05, -2.1], [1.05, -2.1], [-1.05, 2.1], [1.05, 2.1]] as const

export interface Arc {
  from: Vec
  speed: Vec
  goal: Vec
  up: Vec
  yaw: number
  time: number
  wet: boolean
}

export const blankArc = (): Arc => ({ from: vec(), speed: vec(), goal: vec(), up: vec(0, 1, 0), yaw: 0, time: 0, wet: false })

const spot = vec()
const probe = vec()
const way = vec()
const turn: Quat = { x: 0, y: 0, z: 0, w: 1 }
const lean = vec()

const look = (physics: Physics, x: number, z: number, from: number, reach: number) => {
  probe.x = x
  probe.y = from
  probe.z = z
  return physics.raycast(probe, DOWN, reach, 'solid')
}

export function settles(physics: Physics, line: Line, x: number, z: number, from: number, yaw: number, out: Arc) {
  const { ground, water } = physics
  line.at(line.near(x, z), spot)
  const bed = ground.height(x, z)
  if (Math.hypot(spot.x - x, spot.z - z) < BERTH && Math.abs(spot.y - bed) < LEVEL) return false
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const level = water.still(x, z)
  if (level > bed + DEEP) {
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4
      const px = x + Math.cos(a) * ROOM
      const pz = z + Math.sin(a) * ROOM
      if (!(water.still(px, pz) > ground.height(px, pz) + DEEP * 0.75)) return false
      if (k % 2 === 0 && look(physics, px, pz, from, from - level - 0.05)) return false
    }
    if (look(physics, x, z, from, from - level - 0.05)) return false
    out.goal.x = x
    out.goal.y = level
    out.goal.z = z
    out.up.x = out.up.z = 0
    out.up.y = 1
    out.wet = true
    return true
  }
  if (level > bed + 0.12) return false
  const hit = look(physics, x, z, from, from - bed + 3)
  if (!hit || hit.point.y > bed + STEP || hit.normal.y < STEEP) return false
  const y = hit.point.y
  lean.x = hit.normal.x
  lean.y = hit.normal.y
  lean.z = hit.normal.z
  for (const [cx, cz] of CORNERS) {
    const px = x + cx * c + cz * s
    const pz = z - cx * s + cz * c
    const side = look(physics, px, pz, from, from - bed + 6)
    const plane = y - (lean.x * (px - x) + lean.z * (pz - z)) / lean.y
    if (!side || Math.abs(side.point.y - y) > ROUGH || Math.abs(side.point.y - plane) > 0.5) return false
  }
  slopeQuat(yaw, lean, turn)
  spot.x = 0
  spot.y = HIGH - 0.35
  spot.z = 0
  turnBy(spot, turn, spot)
  spot.x += x
  spot.y += y
  spot.z += z
  if (physics.occupied(spot, turn, BOX)) return false
  out.goal.x = x
  out.goal.y = y
  out.goal.z = z
  out.up.x = lean.x
  out.up.y = lean.y
  out.up.z = lean.z
  out.wet = false
  return true
}

const free = (physics: Physics, { from, speed, time }: Arc) => {
  const flat = Math.hypot(speed.x, speed.z) || 1
  const ax = -speed.z / flat
  const az = speed.x / flat
  for (let side = -1; side <= 1; side++) {
    let px = from.x + ax * WIDE * side
    let py = from.y + MIDDLE
    let pz = from.z + az * WIDE * side
    for (let i = 1; i <= SAMPLES; i++) {
      const t = (time * 0.95 * i) / SAMPLES
      const x = from.x + speed.x * t + ax * WIDE * side
      const y = from.y + MIDDLE + speed.y * t - (FALL * t * t) / 2
      const z = from.z + speed.z * t + az * WIDE * side
      way.x = x - px
      way.y = y - py
      way.z = z - pz
      const long = Math.hypot(way.x, way.y, way.z) || 1
      way.x /= long
      way.y /= long
      way.z /= long
      probe.x = px
      probe.y = py
      probe.z = pz
      if (physics.cast(probe, way, long, 'solid')) return false
      px = x
      py = y
      pz = z
    }
  }
  return true
}

export interface Launch {
  from: Vec
  s: number
  side: number
  pace: number
  hop: number
  yaw: number | null
}

export function aim(physics: Physics, line: Line, launch: Launch, choice: number, out: Arc) {
  const { from, s, pace, hop } = launch
  const side = choice < CHOICES / 2 ? launch.side : -launch.side
  const one = choice % (CHOICES / 2)
  const aside = ASIDE[Math.floor(one / ALONG.length)]
  const along = ALONG[one % ALONG.length]
  const drift = pace * 0.55
  line.at(s + drift + along, spot, side * aside)
  const x = spot.x
  const z = spot.z
  const bed = Math.max(physics.ground.height(x, z), physics.water.still(x, z))
  const top = from.y + Math.max(hop, bed - from.y + 1.8)
  if (top - from.y > 9) return false
  const yaw = launch.yaw === null ? Math.atan2(-(x - from.x), -(z - from.z)) : launch.yaw - side * LEAN
  if (!settles(physics, line, x, z, Math.max(top, bed + 2.4), yaw, out)) return false
  const rise = top - from.y
  const lift = Math.sqrt(2 * FALL * rise)
  const fall = Math.max(0.2, top - out.goal.y)
  const time = (lift + Math.sqrt(2 * FALL * fall)) / FALL
  out.from.x = from.x
  out.from.y = from.y
  out.from.z = from.z
  out.speed.x = (x - from.x) / time
  out.speed.y = lift
  out.speed.z = (z - from.z) / time
  out.time = time
  out.yaw = yaw
  if (Math.hypot(out.speed.x, out.speed.z) > FASTEST) return false
  return free(physics, out)
}

export function flown({ from, speed }: Arc, t: number, out: Vec) {
  out.x = from.x + speed.x * t
  out.y = from.y + speed.y * t - (FALL * t * t) / 2
  out.z = from.z + speed.z * t
  return out
}
