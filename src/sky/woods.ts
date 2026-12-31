import type { Layout } from '../core/layout.ts'
import { within } from '../water/meres.ts'
import { GLOOM, type Mood } from './moods.ts'

const OUT = -8
const DEEP = 24

export const depthOf = (edge: Layout['woods'], x: number, z: number) => {
  let near = Infinity
  for (let i = 0, j = edge.length - 1; i < edge.length; j = i++) {
    const [ax, az] = edge[j]
    const [bx, bz] = edge[i]
    const dx = bx - ax
    const dz = bz - az
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
    near = Math.min(near, Math.hypot(ax + dx * t - x, az + dz * t - z))
  }
  return within(edge, x, z) ? near : -near
}

export class Woods {
  readonly mood: Partial<Mood> = GLOOM
  weight = 0
  #edge: Layout['woods']

  constructor(edge: Layout['woods']) {
    this.#edge = edge
  }

  update(x: number, z: number) {
    const t = Math.min(1, Math.max(0, (depthOf(this.#edge, x, z) - OUT) / (DEEP - OUT)))
    this.weight = t * t * (3 - 2 * t)
  }
}
