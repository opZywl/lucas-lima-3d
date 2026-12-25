import type { BlockPlan } from './types.ts'

const CELL = 4
const SIDE = 8192
const BODY = 0.28
const HUGE = 160

interface Wall {
  x: number
  z: number
  cos: number
  sin: number
  hx: number
  hz: number
  low: number
  high: number
}

const cell = (x: number, z: number) => (Math.floor(x / CELL) + SIDE / 2) * SIDE + Math.floor(z / CELL) + SIDE / 2

export class Walls {
  #cells = new Map<number, Wall[]>()

  constructor(blocks: readonly BlockPlan[] = []) {
    for (const { at, half, quat } of blocks) {
      const [x, y, z, w] = quat ?? [0, 0, 0, 1]
      const yaw = Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y))
      const wall = { x: at[0], z: at[2], cos: Math.cos(yaw), sin: Math.sin(yaw), hx: half[0] + BODY, hz: half[2] + BODY, low: at[1] - half[1], high: at[1] + half[1] }
      const reach = Math.hypot(wall.hx, wall.hz)
      if (!(reach < HUGE)) continue
      for (let i = Math.floor((wall.x - reach) / CELL); i <= Math.floor((wall.x + reach) / CELL); i++) {
        for (let j = Math.floor((wall.z - reach) / CELL); j <= Math.floor((wall.z + reach) / CELL); j++) {
          const key = cell(i * CELL, j * CELL)
          const list = this.#cells.get(key)
          if (list) list.push(wall)
          else this.#cells.set(key, [wall])
        }
      }
    }
  }

  hit(x: number, y: number, z: number) {
    const list = this.#cells.get(cell(x, z))
    if (!list) return false
    for (const wall of list) {
      if (wall.high < y + 0.35 || wall.low > y + 1.5) continue
      const dx = x - wall.x
      const dz = z - wall.z
      if (Math.abs(dx * wall.cos - dz * wall.sin) < wall.hx && Math.abs(dx * wall.sin + dz * wall.cos) < wall.hz) return true
    }
    return false
  }
}
