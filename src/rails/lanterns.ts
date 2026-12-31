import type { BiomeData } from '../biomes/data.ts'
import { HALO, type Glow } from '../hunt/draw/glow.ts'
import { mix } from '../hunt/maths.ts'
import type { Vec } from '../physics/math.ts'

const GLASS: Readonly<Record<string, number>> = { candeia: 1.88, pendente: -1.65 }
const REACH = 600
const NEAR = 25
const AFAR = 95
const BEFORE = 1
const TONE = [1, 0.5, 0.13] as const

export const lanternsOf = (instances: BiomeData['instances'] = {}): Vec[] =>
  Object.entries(GLASS).flatMap(([name, high]) => (instances[name] ?? []).map(([x, y, z, , wide]) => ({ x, y: y + high * wide, z })))

export class Lanterns {
  readonly spots: readonly Vec[]

  constructor(instances?: BiomeData['instances']) {
    this.spots = lanternsOf(instances)
  }

  draw(eye: Vec, glow: Pick<Glow, 'add'>) {
    for (const { x, y, z } of this.spots) {
      const dx = eye.x - x
      const dy = eye.y - y
      const dz = eye.z - z
      const away = Math.hypot(dx, dy, dz)
      if (away > REACH || away < BEFORE * 2) continue
      const far = Math.min(1, Math.max(0, (away - NEAR) / (AFAR - NEAR)))
      const power = mix(0.25, 2.2, far)
      const step = (BEFORE + far) / away
      glow.add(HALO, x + dx * step, y + dy * step, z + dz * step, mix(1.15, 2.3, far) + Math.max(0, away - AFAR) * 0.009, TONE[0] * power, TONE[1] * power, TONE[2] * power)
    }
  }
}
