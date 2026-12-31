import * as THREE from 'three/webgpu'
import { shared, sharedArray } from '../../core/uniforms.ts'

export const createCharms = (bones: number) => ({
  bones: sharedArray(Array.from({ length: bones * 3 }, () => new THREE.Vector4())) as any,
  swell: shared(0) as any,
  raise: shared(0) as any,
  lids: shared(new THREE.Vector2()) as any,
  heart: shared(new THREE.Vector3()) as any,
  wave: shared(0) as any,
  glow: shared(0) as any,
  dream: shared(0) as any,
  puff: shared(new THREE.Vector4(0, 0, 0, 9)) as any,
  aim: shared(new THREE.Vector3(0, 0, -1)) as any,
  lively: shared(1) as any
})

export type Charms = ReturnType<typeof createCharms>
