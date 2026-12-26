import type { BiomeId } from '../types.ts'

export type PoseId = 'idle' | 'talk' | 'listen' | 'phone' | 'call' | 'photo' | 'wave' | 'cheer' | 'clap' | 'sit' | 'sitGround' | 'lie' | 'skate' | 'dance' | 'roast' | 'guitar' | 'fish' | 'nap' | 'swim' | 'ball' | 'snow'
export type Pace = 'stroll' | 'walk' | 'brisk' | 'run' | 'skip'

export interface WalkPlan {
  path: [number, number][]
  loop: boolean
  count: number
  biome: BiomeId
  pace?: Pace
}

export interface SpotPlan {
  at: [number, number, number]
  yaw: number
  pose: PoseId
  biome: BiomeId
  seat?: number
  radius?: number
}

export interface GamePlan {
  kind: 'kick' | 'catch' | 'volley' | 'snow'
  at: [x: number, z: number]
  biome: BiomeId
  players?: [x: number, z: number][]
  claim?: number
  across?: [x: number, z: number]
  young?: boolean
}

export interface PeoplePlan {
  walks: WalkPlan[]
  spots: SpotPlan[]
  games?: GamePlan[]
  fires?: [number, number, number][]
  floor?: (x: number, z: number) => number
  open?: (x: number, z: number, room: number) => boolean
}

export interface PersonBody {
  x: number
  y: number
  z: number
  vx: number
  vz: number
  radius: number
  height: number
}
