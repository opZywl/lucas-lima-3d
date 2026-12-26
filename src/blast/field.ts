import * as THREE from 'three/webgpu'
import { attribute, mix, smoothstep, step, uv, vec3 } from '../weather/tsl'
import { painted } from '../core/paint'
import type { DynamicSpec, Physics, SyncTarget } from '../physics/world'
import type { Frame } from '../types'
import { ROLES } from './cast'
import { Fuses, FUSE, GONE, IDLE, LIT, shiver, SHY, swell } from './fuses'
import type { Model } from './models'
import { mayReturn } from './regrow'
import { GIRTH, KINDS, type Kind, type Seat } from './rules'

export interface Planted extends Seat {
  set: number
}

interface Flock {
  mesh: THREE.InstancedMesh
  state: THREE.InstancedBufferAttribute
  ids: number[]
  target: SyncTarget
  base: Float32Array
  dirty: boolean
}

export interface FieldHooks {
  onLight(index: number, at: THREE.Vector3): void
  onBoom(index: number, at: THREE.Vector3, kind: Kind): void
  onBurn(at: THREE.Vector3, burnt: number): void
}

const CELL = 96
const REACH = { low: 130, medium: 190, high: 260, ultra: 340 }
const STIR = 0.32 ** 2
const TWIST = 0.9 ** 2
const WATCH = 90
const PATROL = 0.5
const PARKED = 150

export const SPARES: Record<Kind, number> = { bomb: 14, keg: 5, crate: 5, bauble: 5, snowman: 2, melon: 5 }

const material = () => {
  const made: any = painted({ tinted: true, shaded: true, rough: 0.5 })
  const state = (attribute as any)('state', 'vec2')
  const wick = uv().x
  const heat = state.x.mul(step(wick, 0.01))
  const glowing = smoothstep(0.62, 1, state.x)
  made.colorNode = mix(made.colorNode, mix(vec3(1, 0.16, 0.05), vec3(1, 0.93, 0.6), glowing), heat.mul(0.86))
  made.emissiveNode = mix(vec3(1, 0.12, 0.03), vec3(1, 0.72, 0.25), glowing).mul(heat).mul(1.15).add(vec3(1, 0.55, 0.12).mul(smoothstep(0.1, 0, wick.sub(state.y).abs())).mul(step(0.01, wick)).mul(step(state.y, 0.995)).mul(1.4))
  made.maskNode = wick.lessThan(state.y.max(0.015)).or(state.y.greaterThan(1.5))
  return made
}

export class Field {
  readonly group = new THREE.Group()
  readonly fuses: Fuses
  readonly seats: Planted[]
  readonly handles: number[]
  readonly #physics: Physics
  readonly #models: Map<string, Model>
  readonly #flocks: Flock[] = []
  readonly #hooks: FieldHooks
  readonly #material: THREE.Material
  readonly #planted: number
  readonly #reach: number
  readonly #at = new THREE.Vector3()
  readonly #tip = new THREE.Vector3()
  readonly #turn = new THREE.Quaternion()
  readonly #ball = new THREE.Sphere()
  readonly #frustum = new THREE.Frustum()
  readonly #sight = new THREE.Matrix4()
  readonly #v = { x: 0, y: 0, z: 0 }
  readonly #look = { wide: 1, tall: 1, heat: 0 }
  readonly #sets: number[][] = []
  readonly #hidden: Uint8Array
  readonly #flockOf: Int16Array
  readonly #fuse: Record<string, THREE.Vector3[]> = {}
  readonly #car = new THREE.Vector3()
  #clock = 0
  #time = 0
  #pace = 0
  #calm = false

  constructor(physics: Physics, models: Map<string, Model>, seats: Planted[], tier: keyof typeof REACH, hooks: FieldHooks) {
    this.#physics = physics
    this.#models = models
    this.#hooks = hooks
    this.#reach = REACH[tier]
    this.#planted = seats.length
    this.#material = material()
    this.group.name = 'bombs'
    const spares: Planted[] = []
    for (const kind of KINDS) for (let k = 0; k < SPARES[kind]; k++) spares.push({ kind, x: 0, y: PARKED + k * 3, z: 0, yaw: 0, set: -1 })
    this.seats = [...seats, ...spares]
    this.fuses = new Fuses(this.seats.length)
    this.#hidden = new Uint8Array(this.seats.length)
    this.#flockOf = new Int16Array(this.seats.length)
    for (const kind of KINDS) this.#fuse[kind] = (models.get(kind)!.extras.fuse as number[][]).map((p) => new THREE.Vector3(...(p as [number, number, number])))
    this.handles = physics.addDynamics(this.seats.map((seat, i) => this.#spec(seat, i)))
    seats.forEach((seat, i) => (this.#sets[seat.set] ??= []).push(i))
    for (let i = this.#planted; i < this.seats.length; i++) this.#park(i)
    this.#gather()
  }

  #spec(seat: Planted, index: number): DynamicSpec {
    const { mass, impact, parts, friction, damping } = ROLES[seat.kind]
    return { id: `blast/${index}`, mass, impact, parts, friction, damping, restitution: 0.25, at: [seat.x, seat.y, seat.z], yaw: seat.yaw, sleeping: true }
  }

  #body(index: number) {
    return this.#physics.dynamics.bodies[this.handles[index]]
  }

  #park(index: number) {
    this.fuses.spend(index)
    this.#hidden[index] = 1
    this.#body(index).setEnabled(false)
  }

  #gather() {
    const cells = new Map<string, number[]>()
    this.seats.forEach(({ kind, x, z, set }, i) => {
      const key = set < 0 ? `${kind}/spare` : `${kind}/${Math.floor(x / CELL)}_${Math.floor(z / CELL)}`
      const list = cells.get(key)
      if (list) list.push(i)
      else cells.set(key, [i])
    })
    for (const [key, ids] of cells) {
      const { kind } = this.seats[ids[0]]
      const source = this.#models.get(kind)!.geometry
      const geometry = new THREE.BufferGeometry()
      geometry.setIndex(source.index)
      for (const [name, list] of Object.entries(source.attributes)) geometry.setAttribute(name, list)
      const state = new THREE.InstancedBufferAttribute(new Float32Array(ids.length * 2), 2).setUsage(THREE.DynamicDrawUsage)
      for (let k = 0; k < ids.length; k++) state.setY(k, 2)
      geometry.setAttribute('state', state)
      const mesh = new THREE.InstancedMesh(geometry, this.#material, ids.length)
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      mesh.name = `bombs/${key}`
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.matrixAutoUpdate = false
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1)
      const base = new Float32Array(ids.length * 16)
      for (const id of ids) this.#flockOf[id] = this.#flocks.length
      this.#flocks.push({ mesh, state, ids, base, dirty: true, target: { handles: ids.map((id) => this.handles[id]), matrices: base, seen: 0 } })
      this.group.add(mesh)
    }
    for (const flock of this.#flocks) this.#paint(flock)
  }

  where(index: number, out: THREE.Vector3) {
    this.#physics.positionOf(this.handles[index], out)
    return out
  }

  light(index: number, seconds = FUSE) {
    if (!this.fuses.light(index, seconds)) return
    this.#hooks.onLight(index, this.where(index, this.#at))
  }

  spread(at: THREE.Vector3, radius: number, from = -1) {
    return this.fuses.spread(
      from,
      radius,
      (i) => {
        this.where(i, this.#at)
        const dx = this.#at.x - at.x
        const dz = this.#at.z - at.z
        return Math.abs(this.#at.y - at.y) > radius ? Infinity : Math.sqrt(dx * dx + dz * dz)
      },
      (i) => this.#hooks.onLight(i, this.where(i, this.#at))
    )
  }

  drop(kind: Kind, at: THREE.Vector3, fuse: number, speed = 0) {
    let slot = -1
    for (let i = this.#planted; i < this.seats.length; i++)
      if (this.seats[i].kind === kind && this.fuses.state[i] === GONE && (slot < 0 || this.fuses.away[i] > this.fuses.away[slot])) slot = i
    if (slot < 0) return -1
    const body = this.#body(slot)
    this.fuses.renew(slot)
    this.#hidden[slot] = 0
    body.setEnabled(true)
    body.setTranslation(at, true)
    const yaw = (this.#time * 7.3 + slot) % 6.28
    body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true)
    body.setLinvel({ x: 0, y: -speed, z: 0 }, true)
    body.setAngvel({ x: Math.sin(yaw) * 1.4, y: 0.6, z: Math.cos(yaw) * 1.4 }, true)
    this.#flocks[this.#flockOf[slot]].dirty = true
    if (fuse >= 0) this.light(slot, fuse)
    return slot
  }

  #renew(index: number) {
    const body = this.#body(index)
    this.fuses.renew(index)
    this.#hidden[index] = 0
    body.setEnabled(true)
    this.#physics.reset(this.handles[index])
    this.#flocks[this.#flockOf[index]].dirty = true
  }

  #boom = (index: number) => {
    const at = this.where(index, this.#at)
    const lost = index >= this.#planted && at.y >= PARKED
    this.#hidden[index] = 1
    const body = this.#body(index)
    this.#v.x = this.#v.y = this.#v.z = 0
    body.setLinvel(this.#v, false)
    body.setAngvel(this.#v, false)
    body.setEnabled(false)
    this.#flocks[this.#flockOf[index]].dirty = true
    if (!lost) this.#hooks.onBoom(index, at, this.seats[index].kind)
  }

  #feel(car: THREE.Vector3) {
    const { fuses } = this
    for (let i = 0; i < this.seats.length; i++) {
      if (fuses.state[i] !== IDLE) continue
      const body = this.#body(i)
      if (body.isSleeping()) continue
      const v = body.linvel(this.#v)
      const pace = v.x * v.x + v.y * v.y + v.z * v.z
      const w = body.angvel(this.#v)
      const spin = w.x * w.x + w.y * w.y + w.z * w.z
      if (pace < STIR && spin < TWIST) continue
      this.where(i, this.#at)
      if (Math.abs(this.#at.x - car.x) > WATCH || Math.abs(this.#at.z - car.z) > WATCH) continue
      this.light(i)
    }
  }

  #return(car: THREE.Vector3) {
    if (!this.fuses.gone) return
    for (const set of this.#sets) {
      if (!set) continue
      let gone = Infinity
      let any = false
      let away = Infinity
      let seen = false
      for (const i of set) {
        if (this.fuses.state[i] === LIT) gone = 0
        if (this.fuses.state[i] !== GONE) continue
        any = true
        gone = Math.min(gone, this.fuses.away[i])
        const seat = this.seats[i]
        away = Math.min(away, Math.hypot(seat.x - car.x, seat.z - car.z))
        this.#ball.center.set(seat.x, seat.y, seat.z)
        this.#ball.radius = 1.6
        seen ||= this.#frustum.intersectsSphere(this.#ball)
      }
      if (any && mayReturn({ gone, away, seen })) for (const i of set) this.#renew(i)
    }
  }

  #paint({ mesh, state, ids, base }: Flock) {
    const out = mesh.instanceMatrix.array as Float32Array
    const { center } = mesh.boundingSphere!
    let count = 0
    center.set(0, 0, 0)
    for (let k = 0; k < ids.length; k++) {
      if (this.#hidden[ids[k]]) continue
      count++
      center.x += base[k * 16 + 12]
      center.y += base[k * 16 + 13]
      center.z += base[k * 16 + 14]
    }
    if (count) center.divideScalar(count)
    let far = 0
    for (let k = 0; k < ids.length; k++) {
      const id = ids[k]
      const s = k * 16
      if (this.#hidden[id]) {
        for (let c = 0; c < 12; c++) out[s + c] = 0
        out[s + 15] = 1
        continue
      }
      const burnt = this.fuses.burnt(id)
      const gap = burnt > 0 || this.#calm ? SHY : Math.hypot(base[s + 12] - this.#car.x, base[s + 14] - this.#car.z)
      const { wide, tall, heat } = burnt > 0 ? swell(burnt, this.#time + id * 0.37, this.#look) : shiver(gap, this.#pace, this.#time + id * 0.71, this.#look)
      for (let c = 0; c < 3; c++) {
        out[s + c] = base[s + c] * wide
        out[s + 4 + c] = base[s + 4 + c] * tall
        out[s + 8 + c] = base[s + 8 + c] * wide
        out[s + 12 + c] = base[s + 12 + c]
      }
      out[s + 15] = 1
      state.setXY(k, heat, burnt > 0 ? 1 - burnt * 0.92 : 2)
      far = Math.max(far, Math.hypot(out[s + 12] - center.x, out[s + 13] - center.y, out[s + 14] - center.z))
    }
    mesh.boundingSphere!.radius = far + 2.6
    mesh.instanceMatrix.needsUpdate = true
    state.needsUpdate = true
    return count
  }

  #tipOf(index: number, burnt: number, out: THREE.Vector3) {
    const path = this.#fuse[this.seats[index].kind]
    const at = (1 - burnt * 0.92) * (path.length - 1)
    const k = Math.min(path.length - 2, Math.floor(at))
    out.lerpVectors(path[k], path[k + 1], at - k)
    const { pose } = this.#physics.dynamics
    const s = this.handles[index] * 7
    this.#turn.set(pose[s + 3], pose[s + 4], pose[s + 5], pose[s + 6])
    out.applyQuaternion(this.#turn)
    out.x += pose[s]
    out.y += pose[s + 1]
    out.z += pose[s + 2]
    return out
  }

  update({ dt, time }: Frame, camera: THREE.PerspectiveCamera, car: THREE.Vector3, pace = 0, calm = false) {
    this.#time = time
    this.#car.copy(car)
    this.#pace = Math.abs(pace)
    this.#calm = calm
    this.#feel(car)
    this.fuses.step(dt, this.#boom)
    this.#clock -= dt
    if (this.#clock <= 0) {
      this.#clock = PATROL
      this.#frustum.setFromProjectionMatrix(this.#sight.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      this.#return(car)
    }
    for (const flock of this.#flocks) {
      const { mesh, ids } = flock
      const moved = this.#physics.sync(flock.target)
      let burning = false
      for (const id of ids) {
        if (this.fuses.state[id] !== LIT) continue
        burning = true
        const burnt = this.fuses.burnt(id)
        this.#hooks.onBurn(this.#tipOf(id, burnt, this.#tip), burnt)
      }
      const { center, radius } = mesh.boundingSphere!
      const shy = !calm && Math.hypot(center.x - car.x, center.z - car.z) < radius + SHY
      if (moved || burning || shy || flock.dirty) {
        mesh.userData.count = this.#paint(flock)
        flock.dirty = burning || shy
      }
      mesh.visible = mesh.userData.count > 0 && center.distanceTo(camera.position) - radius < this.#reach
    }
  }

  dispose() {
    for (const { mesh } of this.#flocks) {
      mesh.removeFromParent()
      mesh.dispose()
    }
    this.#material.dispose()
  }
}

export const heightOf = (kind: Kind) => GIRTH[kind].rest
