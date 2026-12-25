import * as THREE from 'three/webgpu'
import { Fn, abs, dot, float, max, min, mix, mx_noise_float, normalize, positionGeometry, smoothstep, vec3 } from 'three/tsl'
import type { Physics } from '../physics/world'

const PHI = (1 + Math.sqrt(5)) / 2
const unit = (x: number, y: number, z: number, size: number): [number, number, number] => {
  const length = Math.hypot(x, y, z) * size
  return [x / length, y / length, z / length]
}
const FIVES = [unit(0, 1, PHI, 2.3274), unit(1, PHI, 0, 2.3274), unit(PHI, 0, 1, 2.3274)]
const SIXES = [
  [1, 1, 1],
  [-1, 1, 1],
  [1, -1, 1],
  [1, 1, -1],
  [0, 1 / PHI, PHI],
  [0, -1 / PHI, PHI],
  [1 / PHI, PHI, 0],
  [-1 / PHI, PHI, 0],
  [PHI, 0, 1 / PHI],
  [PHI, 0, -1 / PHI]
].map(([x, y, z]) => unit(x, y, z, 2.2673))

export function ballMaterial() {
  const material = new THREE.MeshPhysicalNodeMaterial({ metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.35 })
  material.name = 'football'
  const panels = (Fn as any)(() => {
    const n = normalize(positionGeometry).toVar()
    const m = abs(n).toVar()
    const five = float(0).toVar()
    for (const c of FIVES) five.assign(max(five, dot(m, vec3(...c))))
    const best = float(0).toVar()
    const second = float(0).toVar()
    for (const c of SIXES) {
      const value = dot(m, vec3(...(c as [number, number, number]))).toVar()
      second.assign(max(second, min(best, value)))
      best.assign(max(best, value))
    }
    const seam = min(abs(best.sub(five)), max(best.sub(second), five.sub(best).mul(9)))
    const dark = smoothstep(-0.0004, 0.0004, five.sub(best))
    return vec3(dark, smoothstep(0.001, 0.0062, seam), (mx_noise_float as any)(n.mul(7)))
  })().toVar()
  material.colorNode = mix(vec3(0.86, 0.85, 0.82), vec3(0.022), panels.x).mul(mix(float(0.42), float(1), panels.y)).mul(panels.z.mul(0.07).add(0.97))
  material.roughnessNode = mix(float(0.42), float(0.36), panels.x).add(panels.y.oneMinus().mul(0.35))
  return material
}

export interface BallSpot {
  x: number
  y: number
  z: number
  radius: number
}

export class Balls {
  readonly mesh: THREE.InstancedMesh
  readonly ids: number[]
  readonly spots: BallSpot[]
  #physics: Physics
  #target: Parameters<Physics['sync']>[0]

  constructor(physics: Physics, spots: BallSpot[]) {
    this.#physics = physics
    this.spots = spots
    this.ids = physics.addDynamics(
      spots.map((spot, i) => ({ id: `football ${i} ${Math.round(spot.x)} ${Math.round(spot.z)}`, shape: 'ball' as const, radius: spot.radius, mass: 9 * spot.radius ** 2 * 1.6, at: [spot.x, spot.y + spot.radius, spot.z] as [number, number, number], impact: 'ball' as const, restitution: 0.72, friction: 0.7, damping: 0.42 }))
    )
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 12), ballMaterial(), spots.length)
    this.mesh.name = 'footballs'
    this.mesh.castShadow = true
    this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
    const matrix = new THREE.Matrix4()
    spots.forEach((spot, i) => this.mesh.setMatrixAt(i, matrix.makeScale(spot.radius, spot.radius, spot.radius).setPosition(spot.x, spot.y + spot.radius, spot.z)))
    this.#target = { handles: this.ids, matrices: this.mesh.instanceMatrix.array as Float32Array, scales: spots.map((spot) => spot.radius) }
  }

  update() {
    if (this.#physics.sync(this.#target)) this.mesh.instanceMatrix.needsUpdate = true
  }

  reset(index: number) {
    this.#physics.reset(this.ids[index])
  }
}
