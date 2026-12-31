import type * as THREE from 'three/webgpu'

export type BiomeId = 'lucas' | 'natal' | 'praia' | 'serra' | 'mistico'
export const BIOMES: BiomeId[] = ['lucas', 'natal', 'praia', 'serra', 'mistico']

export type Lang = 'en' | 'pt'
export type Text = Record<Lang, string>

export interface Vec3Like {
  x: number
  y: number
  z: number
}

export type Tier = 'low' | 'medium' | 'high' | 'ultra'

export interface Quality {
  tier: Tier
  webgpu: boolean
  mobile: boolean
  pixelRatio: number
  samples: number
  shadowSize: number
  cascades: number
  viewDistance: number
  density: number
  people: number
  bloom: boolean
}

export type Surface =
  | 'asphalt'
  | 'stone'
  | 'wood'
  | 'metal'
  | 'grass'
  | 'dirt'
  | 'mud'
  | 'sand'
  | 'wetsand'
  | 'snow'
  | 'ice'
  | 'water'

export interface Ground {
  height(x: number, z: number): number
  normal(x: number, z: number, out?: THREE.Vector3): THREE.Vector3
  surface(x: number, z: number): Surface
  water(x: number, z: number): number
}

export interface Frame {
  dt: number
  time: number
}

export interface WheelState {
  center: THREE.Vector3
  contactPoint: THREE.Vector3
  steer: number
  spin: number
  compression: number
  contact: boolean
  surface: Surface
  slip: number
}

export interface CarState {
  position: THREE.Vector3
  quaternion: THREE.Quaternion
  velocity: THREE.Vector3
  forward: THREE.Vector3
  speed: number
  steer: number
  throttle: number
  brake: number
  reverse: boolean
  rpm: number
  gear: number
  load: number
  airborne: boolean
  boost: boolean
  submerged: number
  afloat?: boolean
  lights: boolean
  wheels: WheelState[]
}

export interface Climate {
  weights: Record<BiomeId, number>
  biome: BiomeId
  night: number
  wind: THREE.Vector3
  wet: number
}

export interface Project {
  id: string
  title: string
  description: string
  line?: string
  image: string
  liveUrl: string
  githubUrl: string
}

export interface Social {
  id: string
  label: string
  href: string
}

export interface Job {
  id: string
  role: string
  company: string
  start: string
  end: string
}

export interface StackGroup {
  id: string
  title: string
  items: string[]
}

export interface Certificate {
  id: string
  title: string
  institution: string
  url: string
}

export interface Download {
  id: string
  name: string
  description: string
  line?: string
  url: string
}

export interface Portfolio {
  name: string
  handle: string
  bio: string
  location: string
  status: string
  building: string[]
  learning: string[]
  reading: string
  projects: Project[]
  socials: Social[]
  jobs: Job[]
  stack: StackGroup[]
  certificates: Certificate[]
  downloads: Download[]
  live: boolean
}

export type PanelRequest =
  | { kind: 'project'; index: number }
  | { kind: 'projects' }
  | { kind: 'socials' }
  | { kind: 'social'; id: string }
  | { kind: 'jobs'; index?: number }
  | { kind: 'stack' }
  | { kind: 'certificates' }
  | { kind: 'downloads'; id?: string }
  | { kind: 'about' }
  | { kind: 'now' }

export interface Prompt {
  id: string
  label: Text
  hint?: Text
}

export type ImpactKind = 'metal' | 'wood' | 'stone' | 'snow' | 'sand' | 'plastic' | 'ball' | 'glass' | 'soft'

export interface GameEvents {
  start: void
  biome: { id: BiomeId }
  language: { lang: Lang }
  quality: { quality: Quality }
  pause: { open: boolean }
  panel: { request: PanelRequest | null }
  turn: void
  travel: { biome: BiomeId; to?: string }
  wave: { open: boolean }
  respawn: void
  horn: void
  impact: { kind: ImpactKind; force: number; position: THREE.Vector3 }
  splash: { force: number; position: THREE.Vector3 }
  collect: { id: string; found: number; total: number }
  lap: { seconds: number; best: number }
  gate: { passed: number; total: number }
  goal: { count: number }
  jump: { meters: number; seconds: number; record: boolean }
  strike: { pins: number }
  crash: { force: number; speed: number; position: THREE.Vector3 }
  wreck: { position: THREE.Vector3 }
  repaired: void
  hop: void
  lowrider: { up: boolean }
  flip: { kind: 'front' | 'back' | 'side'; turns: number }
  turtle: { seconds: number }
  boom: { position: THREE.Vector3; radius: number; source: string; car: boolean }
  topple: { set: string; down: number; total: number }
  place: { id: string; found: number; total: number }
  happening: { id: string; state: 'soon' | 'start' | 'end' | 'won' | 'lost'; position: Vec3Like | null }
  dragon: { kin: string; act: string; position: Vec3Like }
  wonder: { id: string; part?: string }
  hush: { seconds: number }
  rescue: { id: string; kin: string; found: number; total: number; position: Vec3Like }
  sunk: { id: string; by: 'ram' | 'fire' | 'bomb' | 'wave'; position: Vec3Like }
  netted: { seconds: number }
  unlock: { id: string }
  erase: void
  toast: { text: Text; detail?: Text }
}
