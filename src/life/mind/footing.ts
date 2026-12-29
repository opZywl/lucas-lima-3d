import type { Ground } from '../../types.ts'
import type { Fence } from './fence.ts'

const STEEP = 0.62

export class Footing {
  readonly ground: Ground
  readonly fence: Fence
  readonly steep: number

  constructor(ground: Ground, fence: Fence, steep = STEEP) {
    this.ground = ground
    this.fence = fence
    this.steep = steep
  }

  depth(x: number, z: number) {
    const level = this.ground.water(x, z)
    return level > -1e5 ? Math.max(0, level - this.ground.height(x, z)) : 0
  }

  slope(x: number, z: number) {
    const { ground } = this
    return Math.hypot(ground.height(x + 0.8, z) - ground.height(x - 0.8, z), ground.height(x, z + 0.8) - ground.height(x, z - 0.8)) / 1.6
  }

  open(x: number, z: number, radius: number, wade = 0.06) {
    return this.depth(x, z) <= wade && this.slope(x, z) < this.steep && !this.fence.hit(x, this.ground.height(x, z), z, radius)
  }

  calm(x: number, z: number, radius: number) {
    return this.ground.surface(x, z) !== 'asphalt' && this.open(x, z, radius)
  }

  path(ax: number, az: number, bx: number, bz: number, radius: number) {
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.7)
    for (let i = 1; i <= steps; i++) {
      const t = i / steps
      if (!this.open(ax + (bx - ax) * t, az + (bz - az) * t, radius)) return false
    }
    return true
  }
}
