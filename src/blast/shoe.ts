import * as THREE from 'three/webgpu'
import { painted } from '../core/paint'
import type { DynamicPart, Physics } from '../physics/world'
import type { Frame } from '../types'
import type { Model } from './models'

const MASS = 46
const STIRRED = 0.1
const BUMP = 0.8
const HUSH = 0.3
const SIGHT = { low: 160, medium: 230, high: 300, ultra: 380 }

export interface Lying {
  x: number
  z: number
  yaw: number
  pitch: number
  roll: number
  left?: boolean
}

export const LYING: Lying[] = [
  { x: -8.4, z: 41.6, yaw: -1.2, pitch: 0.05, roll: 0.17 },
  { x: -456, z: -108, yaw: 0.7, pitch: -0.1, roll: -0.35, left: true }
]

interface Shoe {
  mesh: THREE.Mesh
  handle: number
  home: THREE.Vector3
  found: boolean
  at: THREE.Vector3
  spin: THREE.Quaternion
  pace: THREE.Vector3
  squash: number
  push: number
  rest: number
}

export interface ShoesHooks {
  onFound(index: number, found: number, total: number, at: THREE.Vector3): void
  onBump(at: THREE.Vector3, force: number): void
}

const mirrored = (source: THREE.BufferGeometry) => {
  const out = source.clone()
  for (const name of ['position', 'normal']) {
    const list = out.attributes[name] as THREE.BufferAttribute
    for (let i = 0; i < list.count; i++) list.setX(i, -list.getX(i))
  }
  const index = out.index!
  for (let i = 0; i < index.count; i += 3) {
    const kept = index.getX(i + 1)
    index.setX(i + 1, index.getX(i + 2))
    index.setX(i + 2, kept)
  }
  return out
}

export const restOf = (hulls: number[][], turn: THREE.Quaternion, x: number, z: number, height: (x: number, z: number) => number) => {
  const p = new THREE.Vector3()
  let y = -Infinity
  for (const hull of hulls)
    for (let i = 0; i < hull.length; i += 3) {
      p.set(hull[i], hull[i + 1], hull[i + 2]).applyQuaternion(turn)
      y = Math.max(y, height(x + p.x, z + p.z) - p.y)
    }
  return y
}

export class Shoes {
  readonly group = new THREE.Group()
  readonly #physics: Physics
  readonly #hooks: ShoesHooks
  readonly #shoes: Shoe[] = []
  readonly #material: THREE.Material
  readonly #reach: number
  readonly #size = new THREE.Vector3()
  readonly #up = new THREE.Vector3()
  readonly #v = { x: 0, y: 0, z: 0 }
  readonly #target: { handles: number[]; positions: Float32Array; quaternions: Float32Array; seen: number }
  #found = 0
  #hushed = 0

  constructor(physics: Physics, models: Map<string, Model>, tier: keyof typeof SIGHT, hooks: ShoesHooks) {
    this.#physics = physics
    this.#hooks = hooks
    this.#reach = SIGHT[tier]
    this.group.name = 'shoes'
    this.#material = painted({ tinted: true, shaded: true, rough: 0.78 })
    const { geometry, extras } = models.get('shoe')!
    const height = (x: number, z: number) => physics.ground.height(x, z)
    LYING.forEach(({ x, z, yaw, pitch, roll, left }, i) => {
      const hulls = (extras.hulls as number[][]).map((hull) => (left ? hull.map((v, k) => (k % 3 ? v : -v)) : hull))
      const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'))
      const home = new THREE.Vector3(x, restOf(hulls, turn, x, z, height) + 0.01, z)
      const [handle] = physics.addDynamics([
        {
          id: `blast/shoe/${i}`,
          mass: MASS,
          impact: 'soft',
          friction: 0.55,
          restitution: 0.38,
          damping: 0.3,
          parts: hulls.map((points) => ({ shape: 'hull', points }) as unknown as DynamicPart),
          at: home.toArray(),
          quat: turn.toArray(),
          sleeping: true
        }
      ])
      const mesh = new THREE.Mesh(left ? mirrored(geometry) : geometry, this.#material)
      mesh.name = `shoe/${i}`
      mesh.castShadow = mesh.receiveShadow = true
      mesh.matrixAutoUpdate = false
      this.group.add(mesh)
      const shoe: Shoe = { mesh, handle, home, found: false, at: home.clone(), spin: turn, pace: new THREE.Vector3(), squash: 0, push: 0, rest: extras.rest as number }
      this.#shoes.push(shoe)
      this.#draw(shoe)
    })
    const count = this.#shoes.length
    this.#target = { handles: this.#shoes.map((shoe) => shoe.handle), positions: new Float32Array(count * 3), quaternions: new Float32Array(count * 4), seen: 0 }
  }

  get found() {
    return this.#found
  }

  #draw({ mesh, at, spin, squash, rest }: Shoe) {
    const flat = Math.min(0.42, Math.max(-0.3, squash))
    const wide = 1 + flat * 0.4
    this.#size.set(wide, 1 - flat, wide)
    mesh.matrix.compose(at, spin, this.#size)
    this.#up.set(0, 1, 0).applyQuaternion(spin)
    const drop = flat * rest
    mesh.matrix.elements[12] -= this.#up.x * drop
    mesh.matrix.elements[13] -= this.#up.y * drop
    mesh.matrix.elements[14] -= this.#up.z * drop
    mesh.matrixWorldNeedsUpdate = true
  }

  update({ dt }: Frame, camera: THREE.Vector3) {
    this.#hushed = Math.max(0, this.#hushed - dt)
    this.#physics.sync(this.#target)
    const { positions, quaternions } = this.#target
    for (let k = 0; k < this.#shoes.length; k++) {
      const shoe = this.#shoes[k]
      const { at, spin, pace, home, mesh, handle } = shoe
      mesh.visible = camera.distanceTo(at) < this.#reach
      const body = this.#physics.dynamics.bodies[handle]
      const awake = !body.isSleeping()
      if (!awake && Math.abs(shoe.squash) + Math.abs(shoe.push) < 1e-3 && at.x === positions[k * 3] && at.z === positions[k * 3 + 2]) continue
      at.set(positions[k * 3], positions[k * 3 + 1], positions[k * 3 + 2])
      spin.set(quaternions[k * 4], quaternions[k * 4 + 1], quaternions[k * 4 + 2], quaternions[k * 4 + 3])
      if (awake) {
        const v = body.linvel(this.#v)
        const knock = Math.hypot(v.x - pace.x, v.y - pace.y, v.z - pace.z)
        pace.set(v.x, v.y, v.z)
        if (knock > BUMP) {
          shoe.push = Math.min(4, shoe.push + knock * 0.8)
          if (this.#hushed <= 0) {
            this.#hushed = HUSH
            this.#hooks.onBump(at, knock)
          }
        }
        if (!shoe.found && at.distanceTo(home) > STIRRED) {
          shoe.found = true
          this.#hooks.onFound(k, ++this.#found, this.#shoes.length, at)
        }
      } else pace.set(0, 0, 0)
      const step = Math.min(dt, 1 / 40)
      shoe.push += (-shoe.squash * 300 - shoe.push * 11) * step
      shoe.squash += shoe.push * step
      this.#draw(shoe)
    }
  }

  dispose() {
    this.#material.dispose()
    this.group.removeFromParent()
  }
}
