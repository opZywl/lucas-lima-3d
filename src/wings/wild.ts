import type { Ctx } from '../core/context.ts'

const RECORD = 8

export interface Plant {
  x: number
  y: number
  z: number
  yaw: number
  scale: number
}

export async function wild(ctx: Ctx, names: string[], x: number, z: number, radius: number): Promise<(Plant & { name: string })[]> {
  const out: (Plant & { name: string })[] = []
  try {
    const [info, buffer] = await Promise.all([ctx.assets.json<{ size: number; species: [string, number][] }>('terrain/plants.json'), ctx.assets.binary('terrain/plants.bin')])
    const view = new DataView(buffer)
    let at = 0
    for (const [name, count] of info.species) {
      if (names.includes(name)) {
        for (let i = 0; i < count; i++) {
          const o = at + i * RECORD
          const px = (view.getUint16(o, true) / 65535 - 0.5) * info.size
          const pz = (view.getUint16(o + 2, true) / 65535 - 0.5) * info.size
          if (Math.hypot(px - x, pz - z) > radius) continue
          out.push({ name, x: px, y: ctx.ground.height(px, pz), z: pz, yaw: (view.getUint8(o + 4) / 256) * Math.PI * 2, scale: view.getUint8(o + 5) / 128 })
        }
      }
      at += count * RECORD
    }
  } catch (error) {
    console.warn('wings', error)
  }
  return out
}

const CROWNS: Record<string, number[][]> = {
  araucaria_a: [[-0.69, 17.5, -2.79], [0.99, 17.42, -2.01], [-0.66, 17.3, 1.69], [1.58, 17.3, 1.59]],
  araucaria_b: [[0.39, 16.05, -2.35], [0.42, 15.82, 2.19], [2.21, 15.78, 1.08]]
}

export function crown(plant: Plant & { name: string }, pick: number) {
  const list = CROWNS[plant.name]
  const [x, y, z] = list[pick % list.length]
  const c = Math.cos(plant.yaw)
  const s = Math.sin(plant.yaw)
  return { x: plant.x + (x * c + z * s) * plant.scale, y: plant.y + y * plant.scale, z: plant.z + (z * c - x * s) * plant.scale }
}
