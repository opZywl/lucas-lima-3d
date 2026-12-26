import type { Dice } from '../mind/dice.ts'
import { TAU } from '../mind/dice.ts'
import type { Footing } from '../mind/footing.ts'
import { TRAITS } from '../mind/traits.ts'
import type { Seed } from '../types.ts'
import type { Band } from './population.ts'

const TRIES = 60

export function settle(band: Band, footing: Footing, random: Dice): Seed[] {
  const trait = TRAITS[band.id]
  const seeds: Seed[] = []
  band.poses.forEach((pose, index) => {
    const wet = pose === 'swim'
    for (let i = 0; i < TRIES; i++) {
      const turn = random() * TAU
      const far = Math.sqrt(random()) * band.spread * (1 + (i / TRIES) * 1.6)
      const x = band.x + Math.sin(turn) * far
      const z = band.z + Math.cos(turn) * far
      const fine = wet ? footing.depth(x, z) > 0.4 : footing.calm(x, z, trait.half + 0.35) && footing.calm(x + 0.7, z, trait.half) && footing.calm(x, z + 0.7, trait.half)
      if (!fine) continue
      if (seeds.some((other) => Math.hypot(other.x - x, other.z - z) < trait.spread)) continue
      const yaw = band.yaw === undefined ? undefined : band.yaw + (random() - 0.5) * 1.4
      seeds.push({ id: band.id, x, z, yaw, pose, radius: band.roam, crown: band.crown && index === 0, young: index >= band.poses.length - (band.young ?? 0) })
      return
    }
  })
  return seeds
}
