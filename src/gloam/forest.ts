import { rest } from '../core/rest.ts'
import { depthOf } from '../sky/woods.ts'
import { clamp, wrapAngle } from '../wings/math.ts'
import type { Pack } from './den.ts'
import type { Ground } from './shove.ts'
import { Stage } from './stage.ts'
import { Wild, type Block } from './wild.ts'

export interface Trail {
  side: 1 | -1
  from: number
  to: number
  points: Float32Array
  at: Float32Array
  road: Float32Array
  length: number
}

export interface Step {
  s: number
  side: 1 | -1
  x: number
  z: number
  y: number
  lowX: number
  lowZ: number
  lowY: number
}

export interface Leap {
  s: number
  right: Step
  left: Step
}

export interface Perch {
  x: number
  y: number
  z: number
  yaw: number
  s: number
  foot: { x: number; z: number }
}

export interface Way {
  x: number
  z: number
  yaw: number
}

interface Plan {
  woods: [number, number][]
  pads: readonly { name: string; x: number; z: number; radius: number }[]
  roads: Record<string, { points: readonly (readonly number[])[]; width: number }>
}

export type Post = readonly [x: number, z: number, r: number]

export const BOX = [186, -222, 362, -92] as const
const BURROW = [203, -214, 308, -138] as const
const RUT = 5.2
const WOLF = 0.85
const BESIDE = 10.5
const LANE = 7.4
const HIGH = 1.7
const EVERY = 2
const STRETCH = 18
const LEG = 11
const WIDEST = 21
const HAVEN = 24

export class Road {
  readonly points: { x: number; z: number; s: number }[] = []
  readonly length: number
  readonly #near = { s: 0, off: 0 }

  constructor(points: readonly (readonly number[])[]) {
    let s = 0
    points.forEach(([x, , z], i) => {
      if (i) s += Math.hypot(x - points[i - 1][0], z - points[i - 1][2])
      this.points.push({ x, z, s })
    })
    this.length = s
  }

  at(s: number, out: Way) {
    const { points } = this
    let i = 1
    while (i < points.length - 1 && points[i].s < s) i++
    const a = points[i - 1]
    const b = points[i]
    const t = clamp((s - a.s) / (b.s - a.s || 1), 0, 1)
    out.x = a.x + (b.x - a.x) * t
    out.z = a.z + (b.z - a.z) * t
    out.yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z))
    return out
  }

  near(x: number, z: number) {
    const { points } = this
    let best = Infinity
    const out = this.#near
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]
      const b = points[i]
      const ex = b.x - a.x
      const ez = b.z - a.z
      const t = clamp(((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez || 1), 0, 1)
      const dx = x - a.x - ex * t
      const dz = z - a.z - ez * t
      const d = dx * dx + dz * dz
      if (d >= best) continue
      best = d
      out.s = a.s + (b.s - a.s) * t
      out.off = Math.sqrt(d) * (dz * ex - dx * ez >= 0 ? 1 : -1)
    }
    return out
  }
}

export interface Forest {
  box: typeof BOX
  wild: Wild
  burrow: Wild
  road: Road
  stage: Stage
  from: number
  to: number
  trails: Trail[]
  steps: Step[]
  leaps: Leap[]
  rocks: Perch[]
  marks: { x: number; z: number }[]
  inside(x: number, z: number): number
}

async function drawn(wild: Wild, road: Road, side: 1 | -1, own: readonly Step[], off: Float32Array): Promise<Trail[]> {
  const tax = (x: number, z: number) => {
    const d = off[Math.floor(z - BOX[1]) * wild.nx + Math.floor(x - BOX[0])] * side
    return d < LANE ? 14 : Math.abs(d - BESIDE) * 0.12
  }
  const out: Trail[] = []
  const seat = { x: 0, z: 0 }
  const inner = (step: Step) => {
    const nx = step.x - step.lowX
    const nz = step.z - step.lowZ
    const long = Math.hypot(nx, nz) || 1
    return wild.near(step.x + (nx / long) * 1.8, step.z + (nz / long) * 1.8, WOLF + 0.25, seat, 3) ? { x: seat.x, z: seat.z, s: step.s } : null
  }
  let list: number[] = []
  let from = 0
  let last: { x: number; z: number; s: number } | null = null
  const close = () => {
    if (last && last.s - from > STRETCH) {
      const points = rounded(wild, Float32Array.from(list), list.length / 2)
      const count = points.length / 2
      const at = new Float32Array(count)
      const along = new Float32Array(count)
      let high = 0
      for (let i = 0; i < count; i++) {
        at[i] = i ? at[i - 1] + Math.hypot(points[i * 2] - points[i * 2 - 2], points[i * 2 + 1] - points[i * 2 - 1]) : 0
        high = Math.max(high, road.near(points[i * 2], points[i * 2 + 1]).s)
        along[i] = high
      }
      out.push({ side, from, to: last.s, points, at, road: along, length: at[count - 1] ?? 0 })
    }
    list = []
    last = null
  }
  for (const step of own) {
    await rest()
    if (last && step.s - last.s < LEG && step !== own[own.length - 1]) continue
    const spot = inner(step)
    if (!spot) continue
    if (last) {
      if (step.s - last.s > LEG * 2.2 || !wild.path(last.x, last.z, spot.x, spot.z, WOLF, 1.6, tax)) close()
      else for (let i = 1; i < wild.size; i++) list.push(wild.route[i * 2], wild.route[i * 2 + 1])
    }
    if (!last) {
      list = [spot.x, spot.z]
      from = step.s
    }
    last = spot
  }
  close()
  return out
}

export function rounded(wild: Wild, route: Float32Array, size: number, step = 1, r = WOLF, bar?: (x: number, z: number) => boolean) {
  let list = Array.from({ length: size }, (_, i) => [route[i * 2], route[i * 2 + 1]])
  const even = (rows: number[][]) => {
    const out = [rows[0]]
    for (let i = 1; i < rows.length; i++) {
      const [ax, az] = rows[i - 1]
      const [bx, bz] = rows[i]
      const parts = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / step))
      for (let k = 1; k <= parts; k++) out.push([ax + ((bx - ax) * k) / parts, az + ((bz - az) * k) / parts])
    }
    return out
  }
  list = even(list)
  const seat = { x: 0, z: 0 }
  for (let turn = 0; turn < 26; turn++) {
    const next = list.map((row, i) => {
      if (!i || i === list.length - 1) return row
      const x = row[0] + ((list[i - 1][0] + list[i + 1][0]) / 2 - row[0]) * 0.55
      const z = row[1] + ((list[i - 1][1] + list[i + 1][1]) / 2 - row[1]) * 0.55
      if ((wild.push(x, z, r + 0.25, seat) && !wild.open(seat.x, seat.z, r)) || bar?.(seat.x, seat.z)) return row
      return [seat.x, seat.z]
    })
    list = next
  }
  return Float32Array.from(even(list).flat())
}

export async function forest(plan: Plan, ground: Ground, pack: Pack | undefined, blocks: readonly Block[], posts: readonly Post[]): Promise<Forest> {
  const { woods } = plan
  const pad = (name: string) => plan.pads.find((item) => item.name === name)
  const den = pad('den') ?? { x: 223, z: -176, radius: 16 }
  const hut = pad('hut') ?? { x: 271, z: -143, radius: 7 }
  const haven = pad('haven') ?? { x: 331, z: -82, radius: 21 }
  const inside = (x: number, z: number) => depthOf(woods, x, z)
  const wild = new Wild(BOX, ground, (x, z) => {
    if (Math.hypot(x - den.x, z - den.z) < den.radius + 0.5 || Math.hypot(x - hut.x, z - hut.z) < 5.6) return false
    if (inside(x, z) > 0.6) return true
    const far = Math.hypot(x - haven.x, z - haven.z)
    return far > HAVEN && far < HAVEN + 14 && z < haven.z - 14 && z > -118
  })
  await rest()
  for (const [x, z, r] of posts) if (wild.holds(x, z)) wild.post(x, z, r)
  await rest()
  for (const block of blocks) wild.block(block)
  await rest()
  const road = new Road(plan.roads.grove.points)
  const burrow = new Wild(BURROW, ground, (x, z) => Math.hypot(x - den.x, z - den.z) < den.radius - 1 || Math.abs(road.near(x, z).off) < RUT)
  for (const [x, z, r] of posts) if (burrow.holds(x, z)) burrow.post(x, z, r)
  for (const block of blocks) burrow.block(block)
  await rest()
  const rocks: Perch[] = []
  for (const { name, at, yaw = 0, ...rest } of pack?.points ?? []) {
    if (name !== 'rock' || (rest as { kind?: string }).kind !== 'wolf') continue
    wild.post(at[0], at[2], 2.7)
    rocks.push({ x: at[0], y: at[1], z: at[2], yaw, s: road.near(at[0], at[2]).s, foot: { x: at[0], z: at[2] } })
  }
  const off = new Float32Array(wild.nx * wild.nz)
  for (let j = 0; j < wild.nz; j++) {
    for (let i = 0; i < wild.nx; i++) off[j * wild.nx + i] = road.near(BOX[0] + i + 0.5, BOX[1] + j + 0.5).off
    if (j % 8 === 0) await rest()
  }
  let from = 0
  let to = road.length
  const spot = { x: 0, z: 0, yaw: 0 }
  while (from < road.length && inside(road.at(from, spot).x, spot.z) < 2) from++
  while (to > from && inside(road.at(to, spot).x, spot.z) < 2) to--
  const steps: Step[] = []
  const trails: Trail[] = []
  for (const side of [1, -1] as const) {
    const own: Step[] = []
    for (let s = Math.max(30, from - 14); s < to + 4; s += EVERY) {
      await rest()
      road.at(s, spot)
      const nx = Math.cos(spot.yaw) * side
      const nz = -Math.sin(spot.yaw) * side
      const base = ground(spot.x, spot.z)
      for (let far = LANE; far < 13; far += 0.4) {
        const x = spot.x + nx * far
        const z = spot.z + nz * far
        const y = ground(x, z)
        if (y < base + HIGH || !wild.open(x, z, WOLF + 0.1) || road.near(x, z).off * side < LANE - 0.6) continue
        own.push({ s, side, x, z, y, lowX: spot.x + nx * 2.7, lowZ: spot.z + nz * 2.7, lowY: ground(spot.x + nx * 2.7, spot.z + nz * 2.7) })
        break
      }
    }
    steps.push(...own)
    trails.push(...(await drawn(wild, road, side, own, off)))
  }
  const leaps: Leap[] = []
  const onward = (step: Step, dx: number, dz: number) => wild.straight(step.x, step.z, step.x + dx * 4, step.z + dz * 4, WOLF - 0.1)
  for (const right of steps) {
    if (right.side < 0 || (leaps.length && right.s - leaps[leaps.length - 1].s < 5)) continue
    await rest()
    let best = Infinity
    let pair: Step | null = null
    for (const left of steps) {
      if (left.side > 0 || Math.abs(left.s - right.s) > 8) continue
      const dx = left.x - right.x
      const dz = left.z - right.z
      const gap = Math.hypot(dx, dz)
      if (gap > WIDEST || Math.abs(left.y - right.y) > 3.4 || !onward(left, dx / gap, dz / gap) || !onward(right, -dx / gap, -dz / gap)) continue
      let free = true
      for (let t = 0.05; t < 1 && free; t += 0.05) free = wild.room(right.x + dx * t, right.z + dz * t) > 0.8
      const pay = gap + Math.abs(left.y - right.y)
      if (!free || pay >= best) continue
      best = pay
      pair = left
    }
    if (pair) leaps.push({ s: (right.s + pair.s) / 2, right, left: pair })
  }
  for (const rock of rocks) {
    let best = Infinity
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2
      for (const far of [4.6, 5.6, 6.6, 7.6]) {
        const x = rock.x + Math.cos(a) * far
        const z = rock.z + Math.sin(a) * far
        if (!wild.open(x, z, WOLF + 0.15)) continue
        const pay = Math.abs(rock.y - ground(x, z)) + far * 0.4 + Math.abs(road.near(x, z).off) * 0.05 + (Math.abs(wrapAngle(Math.atan2(rock.x - x, rock.z - z) - rock.yaw)) > 2.4 ? 0 : 0.6)
        if (pay >= best) continue
        best = pay
        rock.foot = { x, z }
      }
    }
  }
  rocks.sort((a, b) => a.s - b.s)
  return { box: BOX, wild, burrow, road, stage: new Stage(road, ground), from, to, trails, steps, leaps, rocks, marks: [...rocks.map(({ foot }) => foot), { x: den.x, z: den.z }, { x: hut.x, z: hut.z }], inside }
}
