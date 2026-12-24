import type { PerspectiveCamera, Scene, WebGPURenderer } from 'three/webgpu'
import type { CarState, Climate, Ground, Quality } from '../types'
import type { Assets } from './assets'
import type { Events } from './events'

export interface Ctx {
  renderer: WebGPURenderer
  scene: Scene
  camera: PerspectiveCamera
  assets: Assets
  quality: Quality
  events: Events
  ground: Ground
  car: CarState
  climate: Climate
}
