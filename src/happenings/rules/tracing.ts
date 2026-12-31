import { even, lengthOf, type FigureId, type Stroke } from '../../spells/draw/signs.ts'
import type { Spot3 } from '../reach.ts'
import type { Floor } from './scamper.ts'

export const SCALE = 9.2
export const ENOUGH = 0.86
const REACH = 3.1
const LOST = 0.06
const STEEP = 0.75
const FIRST = 7
const NEAR = 13
const FAR = 110
const BEHIND = 14

export interface Bead extends Spot3 {
  readonly side: number
  readonly up: number
  readonly along: number
  readonly stroke: number
}

export type Lesson = readonly (readonly [x: number, z: number, turn: number])[]

export function lay(strokes: readonly Stroke[], centre: { x: number; z: number }, yaw: number, floor: Floor): Bead[] | null {
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)]
  const plan: (Omit<Bead, 'y'> & { y: number })[] = []
  strokes.forEach((points, stroke) => {
    const long = lengthOf(points) * SCALE
    const count = Math.max(4, Math.round(long)) + 1
    even(points, count).forEach(([u, v], i) => plan.push({ x: centre.x - c * u * SCALE + s * v * SCALE, y: NaN, z: centre.z + s * u * SCALE + c * v * SCALE, side: u * SCALE, up: v * SCALE, along: (long * i) / (count - 1), stroke }))
  })
  const spare = Math.floor(plan.length * LOST)
  let lost = 0
  for (let first = 0; first < FIRST; first++) {
    for (let i = first; i < plan.length; i += FIRST) {
      plan[i].y = floor(plan[i].x, plan[i].z)
      if (Number.isNaN(plan[i].y) && ++lost > spare) return null
    }
  }
  const beads = plan.filter(({ y }) => !Number.isNaN(y))
  for (let i = 1; i < beads.length; i++) {
    const [a, b] = [beads[i - 1], beads[i]]
    if (a.stroke === b.stroke && Math.abs(a.y - b.y) > STEEP * Math.max(1, b.along - a.along)) return null
  }
  return beads
}

export const facing = (figure: FigureId, dx: number, dz: number, turn: number) => (figure === 'circle' ? Math.atan2(dx, dz) : turn + (dx * Math.sin(turn) + dz * Math.cos(turn) < 0 ? Math.PI : 0))

export const nearest = (lessons: readonly Lesson[], from: { x: number; z: number }, ahead: { x: number; z: number }) => {
  const cost = ([[x, z]]: Lesson) => {
    const [dx, dz] = [x - from.x, z - from.z]
    const away = Math.hypot(dx, dz)
    return away < NEAR || away > FAR ? Infinity : away + (1 - (dx * ahead.x + dz * ahead.z) / (away * Math.hypot(ahead.x, ahead.z) || 1)) * BEHIND
  }
  return lessons.filter((lesson) => cost(lesson) < Infinity).sort((a, b) => cost(a) - cost(b))
}

export class Tracing {
  beads: readonly Bead[] = []
  readonly lit: Float32Array
  touched = 0

  constructor(room: number) {
    this.lit = new Float32Array(room)
  }

  open(beads: readonly Bead[]) {
    this.beads = beads
    this.touched = 0
    this.lit.fill(-1)
  }

  get share() {
    return this.beads.length ? this.touched / this.beads.length : 0
  }

  get done() {
    return this.share >= ENOUGH
  }

  touch(x: number, y: number, z: number, now: number) {
    let fresh = 0
    for (let i = 0; i < this.beads.length; i++) {
      const bead = this.beads[i]
      if (this.lit[i] >= 0 || Math.abs(bead.y - y) > 3 || Math.hypot(bead.x - x, bead.z - z) > REACH) continue
      this.lit[i] = now
      fresh++
    }
    this.touched += fresh
    return fresh
  }

  fill(now: number) {
    for (let i = 0; i < this.beads.length; i++) if (this.lit[i] < 0) this.lit[i] = now
    this.touched = this.beads.length
  }

  next(x: number, z: number): Bead | null {
    let best: Bead | null = null
    let gap = Infinity
    for (let i = 0; i < this.beads.length; i++) {
      if (this.lit[i] >= 0) continue
      const bead = this.beads[i]
      const away = Math.hypot(bead.x - x, bead.z - z)
      if (away < gap) [best, gap] = [bead, away]
    }
    return best
  }
}
