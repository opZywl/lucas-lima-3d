import type { BiomeId } from '../types.ts'

export type PoseId = 'idle' | 'talk' | 'listen' | 'phone' | 'call' | 'photo' | 'wave' | 'cheer' | 'clap' | 'sit' | 'sitGround' | 'lie' | 'skate' | 'dance'
export type Pace = 'stroll' | 'walk' | 'brisk' | 'run'
export type RigId = 'man' | 'woman' | 'boy' | 'girl'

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

export interface BlockPlan {
  at: [number, number, number]
  half: [number, number, number]
  quat?: [number, number, number, number]
}

export interface PeoplePlan {
  walks: WalkPlan[]
  spots: SpotPlan[]
  blocks?: BlockPlan[]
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
