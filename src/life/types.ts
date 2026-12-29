export const SPECIES = ['capybara', 'sheep', 'reindeer', 'dog', 'cat', 'fox', 'hare', 'crab', 'goat'] as const
export type SpeciesId = (typeof SPECIES)[number]

export const POSES = ['stand', 'graze', 'rest', 'sit', 'swim'] as const
export type AnimalPose = (typeof POSES)[number]

export type Triple = [number, number, number]

export interface RigData {
  bones: [string, number, number, number, number][]
  tips: Record<string, Triple>
  lids: Record<string, { axis: Triple; close: number }>
  box: number[]
}

export interface Seed {
  id: SpeciesId
  x: number
  z: number
  y?: number
  yaw?: number
  pose: AnimalPose
  radius: number
  crown?: boolean
  young?: boolean
}

export interface Walker {
  x: number
  y: number
  z: number
  vx: number
  vz: number
}
