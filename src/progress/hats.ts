import car from '@shared/car.json'
import * as THREE from 'three/webgpu'
import { attribute, cos, normalLocal, positionLocal, sin, step, transformNormalToView, vec3, uniform } from 'three/tsl'
import { loadModels, type Model } from '../blast/models'
import type { Ctx } from '../core/context'
import { painted } from '../core/paint'
import type { CarState } from '../types'

const SEAT = { x: 0.34, front: -0.15, back: 0.85, middle: 0.36 }
const STIFF = 150
const LOOSE = 7.5
const LEAN = 0.028
const LIMIT = 0.42
const POP = 210
const STEP = 1 / 120
const TALLEST = car.size.height + 0.01

interface Spring {
  at: number
  speed: number
}

const spring = (): Spring => ({ at: 0, speed: 0 })

const pull = (item: Spring, to: number, stiff: number, damp: number, dt: number) => {
  item.speed += ((to - item.at) * stiff - item.speed * damp) * dt
  item.at += item.speed * dt
}

export function roofOf(body: THREE.Object3D) {
  const inverse = new THREE.Matrix4()
  const matrix = new THREE.Matrix4()
  const point = new THREE.Vector3()
  body.updateWorldMatrix(true, true)
  inverse.copy(body.matrixWorld).invert()
  let top = 0
  body.traverse((child) => {
    const mesh = child as THREE.Mesh
    if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh || (mesh.material as THREE.Material).transparent) return
    const { position } = mesh.geometry.attributes
    matrix.multiplyMatrices(inverse, mesh.matrixWorld)
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(matrix)
      if (Math.abs(point.x) < SEAT.x && point.z > SEAT.front && point.z < SEAT.back && point.y > top && point.y < TALLEST) top = point.y
    }
  })
  return top || TALLEST - 0.1
}

export class Hats {
  readonly seat = new THREE.Group()
  calm = false
  #models: Map<string, Model>
  #mesh: THREE.Mesh
  #body: THREE.Object3D
  #roof: number
  #spin = uniform(0)
  #size = spring()
  #tilt = { x: spring(), z: spring(), lift: spring() }
  #before = new THREE.Vector3()
  #push = new THREE.Vector3()
  #turn = new THREE.Quaternion()
  #wanted = ''
  #fresh = true

  static async create(ctx: Ctx, body: THREE.Object3D) {
    return new Hats(await loadModels(ctx.assets, 'progress/hats.glb'), body)
  }

  private constructor(models: Map<string, Model>, body: THREE.Object3D) {
    this.#models = models
    this.#body = body
    this.#roof = roofOf(body)
    this.#mesh = new THREE.Mesh([...models.values()][0].geometry, this.#material())
    this.#mesh.name = 'hat'
    this.#mesh.castShadow = this.#mesh.receiveShadow = true
    this.#mesh.rotation.y = Math.PI
    this.seat.name = 'hat seat'
    this.seat.add(this.#mesh)
  }

  #material() {
    const material: any = painted({ rough: 0.62, tinted: true, shaded: true })
    material.name = 'hat'
    const angle = (this.#spin as any).mul(step(0.5, (attribute as any)('uv', 'vec2').x))
    const c = cos(angle)
    const s = sin(angle)
    const turned = (v: any) => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)))
    material.positionNode = turned(positionLocal as any)
    material.normalNode = (transformNormalToView as any)(turned(normalLocal as any)).normalize()
    return material
  }

  get height() {
    return this.seat.visible ? (this.#mesh.geometry.boundingBox?.max.y ?? 0) : 0
  }

  get names() {
    return [...this.#models.keys()]
  }

  geometry(id: string) {
    return this.#models.get(id)?.geometry ?? null
  }

  wear(id: string, now = false) {
    this.#wanted = this.#models.has(id) ? id : ''
    if (!now) return
    this.#dress()
    this.#size.at = this.#wanted ? 1 : 0
  }

  #dress() {
    const model = this.#models.get(this.#wanted)
    if (model) this.#mesh.geometry = model.geometry
    this.#mesh.userData.id = this.#wanted
  }

  update(dt: number, state: CarState) {
    if (this.seat.parent !== this.#body) this.#body.add(this.seat)
    const step = Math.min(dt, 0.05)
    const worn = this.#mesh.userData.id as string | undefined
    const swapping = (worn ?? '') !== this.#wanted
    const goal = this.#wanted && !swapping ? 1 : 0
    if (this.calm) {
      this.#size.at = 1
      if (swapping) this.#dress()
    } else {
      for (let t = step; t > 0; t -= STEP) pull(this.#size, goal, POP, goal ? 13 : 26, Math.min(t, STEP))
      if (swapping && this.#size.at < 0.06) {
        this.#size.at = this.#size.speed = 0
        this.#dress()
      }
    }
    this.seat.visible = Boolean(this.#mesh.userData.id) && this.#size.at > 0.02
    if (!this.seat.visible) return
    this.#spin.value = (this.#spin.value + step * (2.4 + state.speed * 1.6)) % (Math.PI * 2)
    this.#wobble(step, state)
  }

  #wobble(dt: number, { velocity, quaternion }: CarState) {
    this.#push.copy(velocity).sub(this.#before)
    this.#before.copy(velocity)
    if (this.#fresh || dt <= 0 || this.#push.length() > 24) {
      this.#push.set(0, 0, 0)
      this.#fresh = false
    } else this.#push.divideScalar(dt).applyQuaternion(this.#turn.copy(quaternion).invert())
    const hold = (value: number, most: number) => Math.max(-most, Math.min(most, value))
    const { x, z, lift } = this.#tilt
    const lean = this.calm ? 0 : LEAN
    const towards = { x: hold(this.#push.z * lean, LIMIT), z: hold(-this.#push.x * lean, LIMIT), lift: hold(-this.#push.y * lean * 0.5, 0.3) }
    for (let t = dt; t > 0; t -= STEP) {
      const part = Math.min(t, STEP)
      pull(x, towards.x, STIFF, LOOSE, part)
      pull(z, towards.z, STIFF, LOOSE, part)
      pull(lift, towards.lift, STIFF * 1.6, LOOSE * 1.2, part)
    }
    const size = Math.max(0.01, this.#size.at)
    const stretch = hold(lift.at, 0.32)
    this.seat.position.set(0, this.#roof - 0.015 + Math.max(0, stretch) * 0.35, SEAT.middle)
    this.seat.rotation.set(hold(x.at, 0.6), 0, hold(z.at, 0.6))
    this.seat.scale.set(size * (1 - stretch * 0.4), size * (1 + stretch), size * (1 - stretch * 0.4))
  }
}
