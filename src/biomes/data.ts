import type { ImpactKind, BiomeId, PanelRequest, Surface } from '../types'
import type { Near } from './near'

export type Vec3 = [number, number, number]

export interface ColliderData {
  shape: 'box' | 'cylinder' | 'ball' | 'hull' | 'mesh'
  at?: Vec3
  quat?: [number, number, number, number]
  half?: Vec3
  radius?: number
  height?: number
  points?: number[]
  indices?: number[]
  surface: Surface
}

export interface PointData {
  name: string
  at: Vec3
  yaw: number
  radius?: number
  panel?: PanelRequest
  [key: string]: unknown
}

export interface TextData {
  text: string
  at: Vec3
  yaw: number
  pitch: number
  size: number
  color: string
  width: number | null
  align: 'left' | 'center' | 'right'
  key: string | null
  glow: number
}

export interface ScreenData {
  name: string
  at: Vec3
  yaw: number
  pitch: number
  width: number
  height: number
  [key: string]: unknown
}

export interface LampData {
  at: Vec3
  color: string
  power: number
  reach: number
}

export interface MoverData {
  name: string
  protos: string[]
  kind: string
  [key: string]: unknown
}

export interface BodyData {
  mass: number
  impact: ImpactKind
  parts: { shape: 'box' | 'cylinder' | 'ball' | 'hull'; at?: Vec3; quat?: [number, number, number, number]; half?: Vec3; radius?: number; height?: number; points?: number[] }[]
  friction?: number
  restitution?: number
  sinkRatio?: number
}

export interface LooseData {
  proto: string
  at: Vec3
  yaw: number
  scale: number
  tint: number
  group?: string
}

export interface BiomeData {
  id: string
  center: Vec3
  half: number
  instances: Record<string, [number, number, number, number, number, number][]>
  protos: Record<string, { shadow: boolean; reach: number | null }>
  plants: Record<string, [number, number, number, number, number, number][]>
  colliders: ColliderData[]
  lights: LampData[]
  points: PointData[]
  walks: { path: [number, number][]; loop: boolean; count: number; pace: 'stroll' | 'walk' | 'brisk' | 'run'; biome: BiomeId }[]
  spots: { at: Vec3; yaw: number; pose: string; biome: BiomeId; seat?: number }[]
  texts: TextData[]
  screens: ScreenData[]
  movers: MoverData[]
  bodies?: Record<string, BodyData>
  loose?: LooseData[]
  mown?: [x: number, z: number, halfX: number, halfZ: number, yaw: number][]
  clear?: [x: number, z: number, radius: number][]
  light?: { map?: string; center: [number, number]; half: number | [number, number]; gain: number }
  near?: Near
  detail?: number
}
