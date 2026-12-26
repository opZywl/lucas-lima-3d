import table from '@shared/vegetation.json'
import type { Text } from '../types'

export type Species = keyof typeof table.species
export type Kind = 'tree' | 'bush' | 'plant'

export interface SpeciesInfo {
  name: Text
  kind: Kind
  height: number
  crownRadius: number
  trunkRadius: number
  box: [[number, number, number], [number, number, number]]
  lod: { near: number; far: number; triangles: number[] }
}

export const SPECIES = table.species as unknown as Record<Species, SpeciesInfo>
export const SPECIES_NAMES = Object.keys(SPECIES) as Species[]
export const isSpecies = (name: string): name is Species => name in SPECIES

export interface Motion {
  lean: number
  branch: number
  flutter: number
}

const MOTION: [string, Motion][] = [
  ['fir', { lean: 0.3, branch: 0.12, flutter: 0.03 }],
  ['araucaria', { lean: 0.24, branch: 0.16, flutter: 0.03 }],
  ['leafy', { lean: 0.24, branch: 0.17, flutter: 0.05 }],
  ['ipe', { lean: 0.17, branch: 0.12, flutter: 0.04 }],
  ['birch', { lean: 0.28, branch: 0.16, flutter: 0.045 }],
  ['palm', { lean: 0.42, branch: 0.32, flutter: 0.07 }],
  ['banana', { lean: 0.22, branch: 0.16, flutter: 0.05 }],
  ['bush', { lean: 0.09, branch: 0.05, flutter: 0.03 }],
  ['agave', { lean: 0.012, branch: 0.008, flutter: 0.004 }],
  ['fern', { lean: 0.06, branch: 0.05, flutter: 0.02 }],
  ['reed', { lean: 0.34, branch: 0.08, flutter: 0.03 }],
  ['beach_grass', { lean: 0.18, branch: 0.06, flutter: 0.02 }],
  ['grass_tuft', { lean: 0.08, branch: 0.03, flutter: 0.01 }],
  ['flower', { lean: 0.08, branch: 0.03, flutter: 0.012 }]
]

export const motionOf = (name: Species): Motion => MOTION.find(([prefix]) => name.startsWith(prefix))?.[1] ?? { lean: 0.1, branch: 0.05, flutter: 0.02 }
