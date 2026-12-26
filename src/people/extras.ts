import type { BiomeId } from '../types.ts'
import type { Solids } from './mind/solids.ts'
import type { GamePlan, PeoplePlan, PoseId, WalkPlan } from './types.ts'

type Flat = [x: number, z: number]

interface Extra {
  at: Flat
  pose: PoseId
  biome: BiomeId
  look?: Flat
  radius?: number
}

const oval = (x: number, z: number, rx: number, rz: number, count = 14): Flat[] => Array.from({ length: count }, (_, i) => [x + Math.sin((i / count) * Math.PI * 2) * rx, z + Math.cos((i / count) * Math.PI * 2) * rz])

const SPOTS: Extra[] = [
  { at: [-6.6, 53], look: [0, 62], pose: 'wave', biome: 'lucas' },
  { at: [10.6, 51.4], look: [2, 43], pose: 'photo', biome: 'lucas' },
  { at: [-10.4, 66.6], look: [-9.4, 65.4], pose: 'talk', biome: 'lucas' },
  { at: [-9.3, 65.3], look: [-10.4, 66.6], pose: 'listen', biome: 'lucas' },
  { at: [0, 380], pose: 'swim', biome: 'praia', radius: 5 },
  { at: [34, 382], pose: 'swim', biome: 'praia', radius: 4 },
  { at: [51, 380], pose: 'swim', biome: 'praia', radius: 6 },
  { at: [-28, 381], pose: 'swim', biome: 'praia', radius: 5 }
]

const WALKS: WalkPlan[] = [{ path: oval(-15, 52, 4.6, 6.6), loop: true, count: 3, pace: 'skip', biome: 'lucas' }]

export const GAMES: GamePlan[] = [
  { kind: 'kick', at: [20, 61], biome: 'lucas', players: [[-3, -0.4], [3, 0.6]], young: true },
  { kind: 'snow', at: [-36, -341], biome: 'natal', players: [[-3.6, -2.4], [-3.2, 2.6], [3.4, 2.4], [3.8, -2.2]], young: true },
  { kind: 'volley', at: [25.5, 319], biome: 'praia', claim: 7.4, across: [1, 0] },
  { kind: 'catch', at: [-292, 22], biome: 'serra', players: [[0, -2.9], [2.6, 1.6], [-2.6, 1.6]] }
]

export const enrich = (plan: PeoplePlan, solids: Solids): PeoplePlan => ({
  ...plan,
  walks: [...plan.walks, ...WALKS],
  spots: [
    ...plan.spots,
    ...SPOTS.map(({ at: [x, z], look = [x, z - 1], pose, biome, radius }) => ({ at: [x, solids.floor(x, z, solids.ground.height(x, z) + 0.3), z] as [number, number, number], yaw: Math.atan2(x - look[0], z - look[1]), pose, biome, radius }))
  ],
  games: GAMES,
  floor: (x, z) => solids.floor(x, z, solids.ground.height(x, z) + 0.3),
  open: (x, z, room) => solids.roomy(x, solids.ground.height(x, z), z, room)
})
