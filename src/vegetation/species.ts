import table from '@shared/vegetation.json'
import type { Text } from '../types'

export type Species = keyof typeof table.species
export type Group = 'conifer' | 'broadleaf' | 'tropical'
export type Kind = 'tree' | 'bush' | 'plant'

export interface SpeciesInfo {
  name: Text
  group: Group
  kind: Kind
  height: number
  crownRadius: number
  trunkRadius: number
  box: [[number, number, number], [number, number, number]]
  lod: { near: number; far: number; triangles: number[]; impostor?: Impostor }
}

export interface Impostor {
  half: number
  low: number
  high: number
  plain: number
  snowy: number
}

export const SPECIES = table.species as unknown as Record<Species, SpeciesInfo>
export const SPECIES_NAMES = Object.keys(SPECIES) as Species[]
export const isSpecies = (name: string): name is Species => name in SPECIES

export interface Motion {
  lean: number
  branch: number
  flutter: number
  hold?: number
}

const MOTION: [string, Motion][] = [
  ['fir', { lean: 0.26, branch: 0.1, flutter: 0.018 }],
  ['araucaria', { lean: 0.2, branch: 0.12, flutter: 0.016 }],
  ['leafy', { lean: 0.2, branch: 0.13, flutter: 0.034 }],
  ['ipe', { lean: 0.13, branch: 0.08, flutter: 0.024 }],
  ['birch', { lean: 0.26, branch: 0.12, flutter: 0.012, hold: 0 }],
  ['palm', { lean: 0.42, branch: 0.3, flutter: 0.05 }],
  ['banana', { lean: 0.22, branch: 0.14, flutter: 0.04 }],
  ['bush', { lean: 0.07, branch: 0.035, flutter: 0.018 }],
  ['agave', { lean: 0.008, branch: 0.004, flutter: 0.002 }],
  ['fern', { lean: 0.05, branch: 0.04, flutter: 0.012 }],
  ['reed', { lean: 0.34, branch: 0.08, flutter: 0.02 }],
  ['beach_grass', { lean: 0.16, branch: 0.05, flutter: 0.012 }],
  ['grass_tuft', { lean: 0.07, branch: 0.02, flutter: 0.006 }],
  ['flower', { lean: 0.06, branch: 0.02, flutter: 0.008 }]
]

export const motionOf = (name: Species): Motion => MOTION.find(([prefix]) => name.startsWith(prefix))?.[1] ?? { lean: 0.1, branch: 0.05, flutter: 0.02 }
