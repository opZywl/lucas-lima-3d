import type { BiomeId } from '../types.ts'

export type PoseId =
  | 'idle' | 'talk' | 'listen' | 'phone' | 'call' | 'photo' | 'wave' | 'cheer' | 'clap' | 'sit' | 'sitGround' | 'lie' | 'skate' | 'dance' | 'roast' | 'guitar' | 'fish' | 'nap' | 'swim' | 'ball' | 'snow'
  | 'watch' | 'queue' | 'warm' | 'map' | 'read' | 'sing' | 'train' | 'ride'
export type Pace = 'stroll' | 'walk' | 'brisk' | 'run' | 'skip'
export type AgeId = 'tot' | 'child' | 'teen' | 'adult' | 'elder'
export type Part = 'tale' | 'friend' | 'child' | 'omen'
export type Flat = [x: number, z: number]
export type Point = [x: number, y: number, z: number]

export interface WalkPlan {
  path: Flat[]
  loop: boolean
  count: number
  biome: BiomeId
  pace?: Pace
  pull?: number
  high?: number
  part?: Part
}

export interface RidePlan {
  kind: 'spin' | 'bounce' | 'hop'
  at: Flat
  radius: number
  speed?: number
  path?: Flat[]
}

export interface SeatPlan {
  body: string
  at: Point
  front: number
}

export interface SpotPlan {
  at: Point
  yaw: number
  pose: PoseId
  biome: BiomeId
  seat?: number
  radius?: number
  view?: Point
  pull?: number
  age?: AgeId
  ride?: RidePlan
  chair?: SeatPlan
  stay?: boolean
  part?: Part
}

export interface GamePlan {
  kind: 'kick' | 'catch' | 'volley' | 'snow'
  at: Flat
  biome: BiomeId
  players?: Flat[]
  claim?: number
  across?: Flat
  young?: boolean
  pull?: number
}

export interface PeoplePlan {
  walks: WalkPlan[]
  spots: SpotPlan[]
  games?: GamePlan[]
  fires?: Point[]
  floor?: (x: number, z: number) => number
  open?: (x: number, z: number, room: number) => boolean
  pave?: (path: Flat[], loop: boolean, high?: number) => Promise<{ path: Flat[]; loop: boolean; high: number } | null>
  rise?: (x: number, z: number, y: number) => number
}

export interface PersonBody {
  who: number
  x: number
  y: number
  z: number
  vx: number
  vz: number
  radius: number
  height: number
}
