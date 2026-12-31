import type { BiomeId } from '../types'

export type Point3 = [number, number, number]

export interface Road {
  width: number
  surface: 'asphalt' | 'dirt' | 'stone'
  points: Point3[]
}

export interface Span {
  road: string
  width: number
  points: Point3[]
}

export interface Mere {
  name: string
  level: number
  shore: [number, number][]
}

export interface Rail {
  name: string
  points: Point3[]
  stretches: { kind: 'air' | 'land' | 'bore'; from: number; to: number }[]
}

export interface Layout {
  size: number
  samples: number
  height: { min: number; max: number }
  sea: number
  biomes: Record<BiomeId, { center: Point3 }>
  suns: Record<BiomeId, { elevation: number; azimuth: number }>
  pads: { name: string; x: number; z: number; radius: number; y: number }[]
  lake: { x: number; z: number; rx: number; rz: number; level: number }
  meres: Mere[]
  woods: [number, number][]
  rails: Rail[]
  river: [number, number, number, number][]
  roads: Record<string, Road>
  bridges: Span[]
  tunnels: Span[]
}
