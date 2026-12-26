import * as THREE from 'three/webgpu'
import { attribute, mix, step, uv, vec3, uniform } from '../weather/tsl'
import { painted } from '../core/paint'
import { HEAVY, LIGHT, SLENDER, STATIC, TERRAIN } from '../physics/groups'
import type { DynamicPart, DynamicSpec, Physics, SyncTarget } from '../physics/world'
import type { Frame, ImpactKind } from '../types'
import type { Model } from './models'

export type PieceKind = 'wheel' | 'bonnet' | 'door' | 'roof' | 'bumper' | 'steering' | 'spring'

export interface Piece {
  kind: PieceKind
  at: [number, number, number]
  up: number
  out: number
  spin: number
  turn?: number
}

const PARKED = 210
const LOOSE = ((LIGHT << 16) | (TERRAIN | STATIC | SLENDER | LIGHT | HEAVY)) >>> 0
const FLAME = 0.34
const SMOKE = 1.5
const GAP = 0.075
const FLOAT = 0.42
const GROWN = 1.16
const FADE = 0.3
const WARM = 4

export const PIECES: Piece[] = [
  { kind: 'wheel', at: [-0.86, 0.45, -1.3], up: 5.2, out: 2.1, spin: 4.6 },
  { kind: 'wheel', at: [0.86, 0.45, -1.3], up: 4.4, out: 2.6, spin: 4 },
  { kind: 'wheel', at: [-0.86, 0.45, 1.3], up: 4.8, out: 2.4, spin: 5 },
  { kind: 'wheel', at: [0.86, 0.45, 1.3], up: 5.6, out: 1.9, spin: 3.6 },
  { kind: 'bonnet', at: [0, 1.2, -1.42], up: 6.3, out: 1.3, spin: 3.2 },
  { kind: 'door', at: [-0.92, 1.05, -0.3], up: 4.7, out: 2.7, spin: 3, turn: Math.PI },
  { kind: 'door', at: [0.92, 1.05, -0.3], up: 5.2, out: 2.4, spin: 3 },
  { kind: 'roof', at: [0, 1.95, 0.45], up: 7.2, out: 0.5, spin: 1.9 },
  { kind: 'bumper', at: [0, 0.62, -2.1], up: 4.2, out: 2.3, spin: 3 },
  { kind: 'bumper', at: [0, 0.62, 2.1], up: 4.6, out: 2.1, spin: 3, turn: Math.PI },
  { kind: 'steering', at: [-0.38, 1.3, -0.35], up: 6.6, out: 0.9, spin: 5 },
  { kind: 'spring', at: [0.5, 0.7, 0.2], up: 6, out: 1.5, spin: 4 }
]

const IMPACT: Record<PieceKind, ImpactKind> = { wheel: 'ball', bonnet: 'metal', door: 'metal', roof: 'metal', bumper: 'metal', steering: 'plastic', spring: 'metal' }

const partOf = (kind: PieceKind, half: number[]): DynamicPart =>
  kind === 'wheel' ? { shape: 'cylinder', radius: half[1], height: half[0] * 2, quat: [0, 0, Math.SQRT1_2, Math.SQRT1_2] } : { shape: 'box', half }

interface Flock {
  kind: PieceKind
  mesh: THREE.InstancedMesh
  target: SyncTarget
  base: Float32Array
  ids: number[]
}

export interface WreckHooks {
  onSmoke(at: THREE.Vector3, share: number): void
}

export class Wreck {
  readonly group = new THREE.Group()
  readonly body = uniform(new THREE.Color('#fff4e4'))
  readonly trim = uniform(new THREE.Color('#8a36ff'))
  readonly #physics: Physics
  readonly #hooks: WreckHooks
  readonly #handles: number[]
  readonly #flocks: Flock[] = []
  readonly #material: THREE.Material
  readonly #at = new THREE.Vector3()
  readonly #way = new THREE.Vector3()
  readonly #turn = new THREE.Quaternion()
  readonly #own = new THREE.Quaternion()
  readonly #up = new THREE.Vector3(0, 1, 0)
  #age = -1
  #left = 0
  #puff = 0
  #warm = WARM

  constructor(physics: Physics, models: Map<string, Model>, hooks: WreckHooks) {
    this.#physics = physics
    this.#hooks = hooks
    this.group.name = 'wreckage'
    const made: any = painted({ rough: 0.55, shaded: true })
    const tone = (attribute as any)('color', 'vec4').rgb
    const role = uv().x
    made.colorNode = tone.mul(mix(mix(vec3(1), this.body as any, step(0.25, role)), this.trim as any, step(0.75, role)))
    this.#material = made
    const halves = (kind: PieceKind) => models.get(kind)!.extras.half as number[]
    this.#handles = physics.addDynamics(
      PIECES.map(({ kind }, i): DynamicSpec => ({
        id: `blast/piece/${i}`,
        mass: kind === 'steering' || kind === 'spring' ? 5 : 16,
        impact: IMPACT[kind],
        friction: 0.55,
        restitution: kind === 'wheel' || kind === 'spring' ? 0.62 : 0.4,
        damping: 0.25,
        parts: [partOf(kind, halves(kind))],
        at: [0, PARKED + i * 3, 0],
        yaw: 0,
        sleeping: true
      }))
    )
    for (const handle of this.#handles) {
      const body = physics.dynamics.bodies[handle]
      for (let i = 0; i < body.numColliders(); i++) body.collider(i).setCollisionGroups(LOOSE)
      body.setGravityScale(FLOAT, false)
      body.setEnabled(false)
    }
    for (const kind of new Set(PIECES.map((piece) => piece.kind))) {
      const ids = PIECES.flatMap((piece, i) => (piece.kind === kind ? [i] : []))
      const mesh = new THREE.InstancedMesh(models.get(kind)!.geometry, this.#material, ids.length)
      mesh.name = `wreckage/${kind}`
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      ;(mesh.instanceMatrix.array as Float32Array).fill(0)
      for (let k = 0; k < ids.length; k++) mesh.instanceMatrix.array[k * 16 + 15] = 1
      mesh.castShadow = mesh.receiveShadow = true
      mesh.frustumCulled = false
      mesh.matrixAutoUpdate = false
      const base = new Float32Array(ids.length * 16)
      this.#flocks.push({ kind, mesh, ids, base, target: { handles: ids.map((i) => this.#handles[i]), matrices: base, seen: 0 } })
      this.group.add(mesh)
    }
  }

  get flying() {
    return this.#age >= 0
  }

  throw(car: { position: THREE.Vector3; quaternion: THREE.Quaternion; velocity: THREE.Vector3 }, pace: number, lively = 1) {
    this.#age = 0
    this.#left = 0
    this.#puff = 0
    const push = { x: 0, y: 0, z: 0 }
    PIECES.forEach(({ at, up, out, spin, turn = 0 }, i) => {
      const body = this.#physics.dynamics.bodies[this.#handles[i]]
      this.#at.set(at[0], at[1], at[2]).applyQuaternion(car.quaternion).add(car.position)
      this.#way.set(at[0] || (Math.random() - 0.5) * 0.8, 0, at[2] || (Math.random() - 0.5) * 0.8).normalize().applyQuaternion(car.quaternion)
      const any = 0.82 + Math.random() * 0.36
      body.setEnabled(true)
      body.setTranslation(this.#at, true)
      this.#turn.copy(car.quaternion).multiply(this.#own.setFromAxisAngle(this.#up, turn))
      body.setRotation(this.#turn, true)
      push.x = (car.velocity.x / pace) * 0.4 + this.#way.x * out * any * lively
      push.y = up * any * (0.6 + 0.4 * lively)
      push.z = (car.velocity.z / pace) * 0.4 + this.#way.z * out * any * lively
      body.setLinvel(push, true)
      push.x = this.#way.z * spin * any * lively
      push.y = (Math.random() - 0.5) * spin * lively
      push.z = -this.#way.x * spin * any * lively
      body.setAngvel(push, true)
    })
  }

  gather() {
    if (this.#age >= 0 && !this.#left) this.#left = FADE
  }

  update({ dt }: Frame) {
    if (this.#age < 0) {
      if (this.#warm && !--this.#warm) this.group.visible = false
      return
    }
    this.group.visible = true
    this.#age += dt
    let share = 1
    if (this.#left > 0) {
      this.#left -= dt
      share = Math.max(0, this.#left / FADE)
      if (this.#left <= 0) return this.#park()
    }
    for (const { mesh, target, base, ids } of this.#flocks) {
      this.#physics.sync(target)
      const out = mesh.instanceMatrix.array as Float32Array
      for (let k = 0; k < ids.length; k++) {
        const s = k * 16
        for (let c = 0; c < 12; c++) out[s + c] = base[s + c] * share * GROWN
        out[s + 12] = base[s + 12]
        out[s + 13] = base[s + 13]
        out[s + 14] = base[s + 14]
        out[s + 15] = 1
      }
      mesh.instanceMatrix.needsUpdate = true
    }
    this.#puff -= dt
    if (this.#age > SMOKE || this.#puff > 0) return
    this.#puff = GAP
    for (const handle of this.#handles) {
      this.#physics.positionOf(handle, this.#at)
      if (this.#at.y < PARKED - 20) this.#hooks.onSmoke(this.#at, this.#age < FLAME ? 0 : this.#age / SMOKE)
    }
  }

  #park() {
    this.#age = -1
    this.#left = 0
    this.group.visible = false
    const still = { x: 0, y: 0, z: 0 }
    for (const handle of this.#handles) {
      const body = this.#physics.dynamics.bodies[handle]
      body.setLinvel(still, false)
      body.setAngvel(still, false)
      this.#physics.reset(handle)
      body.setEnabled(false)
    }
  }

  dispose() {
    this.#material.dispose()
    for (const { mesh } of this.#flocks) mesh.dispose()
    this.group.removeFromParent()
  }
}
