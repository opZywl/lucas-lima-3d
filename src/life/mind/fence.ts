import type { ColliderData } from '../../biomes/data.ts'

const CELL = 4
const SIDE = 8192
const LARGE = 90
const KNEE = 0.28
const CHEST = 1

interface Block {
  x: number
  z: number
  cos: number
  sin: number
  hx: number
  hz: number
  low: number
  high: number
}

const cell = (i: number, j: number) => (i + SIDE / 2) * SIDE + j + SIDE / 2

export class Fence {
  #cells = new Map<number, Block[]>()

  #put(block: Block) {
    const reach = Math.hypot(block.hx, block.hz) + 0.4
    if (!(reach < LARGE)) return
    for (let i = Math.floor((block.x - reach) / CELL); i <= Math.floor((block.x + reach) / CELL); i++) {
      for (let j = Math.floor((block.z - reach) / CELL); j <= Math.floor((block.z + reach) / CELL); j++) {
        const key = cell(i, j)
        const list = this.#cells.get(key)
        if (list) list.push(block)
        else this.#cells.set(key, [block])
      }
    }
  }

  post(x: number, y: number, z: number, radius: number, height: number) {
    this.#put({ x, z, cos: 1, sin: 0, hx: radius, hz: radius, low: y, high: y + height })
  }

  build(colliders: readonly ColliderData[]) {
    for (const c of colliders) {
      const at = c.at ?? [0, 0, 0]
      if (c.shape === 'box' && c.half) {
        const [x, y, z, w] = c.quat ?? [0, 0, 0, 1]
        const yaw = Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y))
        this.#put({ x: at[0], z: at[2], cos: Math.cos(yaw), sin: Math.sin(yaw), hx: c.half[0], hz: c.half[2], low: at[1] - c.half[1], high: at[1] + c.half[1] })
      } else if (c.radius) {
        const half = (c.height ?? c.radius * 2) / 2
        this.#put({ x: at[0], z: at[2], cos: 1, sin: 0, hx: c.radius, hz: c.radius, low: at[1] - half, high: at[1] + half })
      } else if (c.points && c.points.length < 900) {
        const low = [Infinity, Infinity, Infinity]
        const high = [-Infinity, -Infinity, -Infinity]
        c.points.forEach((v, i) => {
          low[i % 3] = Math.min(low[i % 3], v)
          high[i % 3] = Math.max(high[i % 3], v)
        })
        if (high[0] - low[0] > 9 || high[2] - low[2] > 9) continue
        this.#put({ x: at[0] + (low[0] + high[0]) / 2, z: at[2] + (low[2] + high[2]) / 2, cos: 1, sin: 0, hx: (high[0] - low[0]) / 2, hz: (high[2] - low[2]) / 2, low: at[1] + low[1], high: at[1] + high[1] })
      }
    }
  }

  hit(x: number, y: number, z: number, radius: number) {
    const list = this.#cells.get(cell(Math.floor(x / CELL), Math.floor(z / CELL)))
    if (!list) return false
    for (const b of list) {
      if (b.high < y + KNEE || b.low > y + CHEST) continue
      const dx = x - b.x
      const dz = z - b.z
      if (Math.abs(dx * b.cos - dz * b.sin) < b.hx + radius && Math.abs(dx * b.sin + dz * b.cos) < b.hz + radius) return true
    }
    return false
  }
}
