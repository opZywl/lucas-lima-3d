import type { Span } from '../core/layout.ts'
import type { CarState } from '../types.ts'

const LOW = 0.3
const ROOM = 0.6

export const deckOver = (bridges: readonly Span[], { position, forward, speed }: Pick<CarState, 'position' | 'forward' | 'speed'>) => {
  for (const { points, width } of bridges)
    for (let i = 1; i < points.length; i++) {
      const [ax, ay, az] = points[i - 1]
      const [bx, by, bz] = points[i]
      const along = Math.hypot(bx - ax, bz - az)
      const dx = (bx - ax) / along
      const dz = (bz - az) / along
      const far = Math.min(along, Math.max(0, (position.x - ax) * dx + (position.z - az) * dz))
      const x = ax + dx * far
      const z = az + dz * far
      if (Math.hypot(position.x - x, position.z - z) > width / 2 + ROOM) continue
      const y = ay + ((by - ay) * far) / along
      if (position.y > y - LOW) return null
      const way = forward.x * dx + forward.z * dz < 0 ? -1 : 1
      return { x, y, z, yaw: Math.atan2(-dx * way, -dz * way), speed: Math.max(0, speed) }
    }
  return null
}
