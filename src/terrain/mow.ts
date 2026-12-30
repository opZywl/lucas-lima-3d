import { spend } from '../core/spend'
import type { Ground } from './ground'
import { PAINT, type WorldMaps } from './maps'

export type Lawn = [x: number, z: number, halfX: number, halfZ: number, yaw: number]

const GRASS = 2

export function mow(ground: Ground, maps: WorldMaps, size: number, lawns: Lawn[]) {
  if (!lawns.length) return
  const paint = ground.layers[PAINT.c]
  const stack = maps.paints.image.data as Uint8Array
  const first = paint.width * paint.height * 4 * PAINT.c
  const step = size / paint.width
  const cell = (v: number) => Math.min(paint.width - 1, Math.max(0, Math.floor((v + size / 2) / step)))
  for (const [x, z, halfX, halfZ, yaw] of lawns) {
    const reach = Math.hypot(halfX, halfZ) + step
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    for (let j = cell(z - reach); j <= cell(z + reach); j++) {
      for (let i = cell(x - reach); i <= cell(x + reach); i++) {
        const dx = (i + 0.5) * step - size / 2 - x
        const dz = (j + 0.5) * step - size / 2 - z
        if (Math.abs(dx * c - dz * s) > halfX || Math.abs(dx * s + dz * c) > halfZ) continue
        const at = (j * paint.width + i) * 4 + GRASS
        paint.data[at] = 0
        stack[first + at] = 0
      }
    }
  }
  maps.paints.needsUpdate = true
  spend(maps.paints)
}
