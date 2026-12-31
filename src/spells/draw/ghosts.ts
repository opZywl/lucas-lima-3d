import { DetachedBindMode, Group, Matrix4, MeshBasicNodeMaterial, Quaternion, SkinnedMesh, Vector3, type Material, type NodeMaterial } from 'three/webgpu'
import * as tsl from 'three/tsl'
import type { CarState, Vec3Like } from '../../types.ts'
import { backOut, clamp, damp, smooth } from '../../happenings/ease.ts'
import { tint } from './tones.ts'

const { Fn, dot, mix, normalView, output, positionViewDirection, smoothstep, uniform, vec3, vec4 } = tsl as any

const LATE = 0.26
const TRAIL = 2.2
const MEMORY = 64
const WIDE = 3.5
const BEHIND = 1.2
const AHEAD = 7.2
const HOP = 2.1
const EVERY = 3.4
const CROSSING = 1.05
const OPENING = 0.55
const CLOSING = 0.42
const STEEP = 1.3
const DEEP = tint('#5236c8')
const PALE = tint('#efe4ff')
const EDGE = tint('#b48cff')

interface Moment {
  at: Vector3
  turn: Quaternion
  floor: number
  time: number
}

export class Ghosts {
  readonly group = new Group()
  readonly spots: [Vector3, Vector3] = [new Vector3(), new Vector3()]
  live = false
  #meshes: SkinnedMesh[] = []
  #skins: Material[]
  #share = uniform(0)
  #past: Moment[] = Array.from({ length: MEMORY }, () => ({ at: new Vector3(), turn: new Quaternion(), floor: 0, time: -1 }))
  #next = 0
  #time = 0
  #age = 0
  #end = Infinity
  #high = [0, 0]
  #side = [0, 0]
  #met = false
  #then: Moment = { at: new Vector3(), turn: new Quaternion(), floor: 0, time: 0 }
  #lean = new Quaternion()
  readonly #up = new Vector3(0, 1, 0)
  readonly #ahead = new Vector3()

  constructor(source: SkinnedMesh) {
    const hull = new MeshBasicNodeMaterial({ colorWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 })
    this.#skins = [hull, this.#material(source.material as NodeMaterial)]
    for (let k = 0; k < 2; k++) {
      const [mesh, skin] = this.#skins.map((material, order) => {
        const one = new SkinnedMesh(source.geometry, material)
        one.name = 'car ghost'
        one.bindMode = DetachedBindMode
        one.bind(source.skeleton, new Matrix4())
        one.boundingSphere = source.geometry.boundingSphere!.clone()
        one.renderOrder = 1 + order
        return one
      })
      mesh.scale.x = -1
      mesh.add(skin)
      this.#meshes.push(mesh)
      this.group.add(mesh)
    }
    this.group.name = 'car ghosts'
  }

  open(car: CarState) {
    this.live = true
    this.#age = 0
    this.#end = Infinity
    this.#met = false
    this.#side[0] = this.#side[1] = this.#high[0] = this.#high[1] = 0
    for (const moment of this.#past) {
      moment.at.copy(car.position)
      moment.turn.copy(car.quaternion)
      moment.floor = car.position.y
      moment.time = this.#time - LATE
    }
  }

  close() {
    if (this.live && this.#end === Infinity) this.#end = this.#age + CLOSING
  }

  drop() {
    this.live = this.group.visible = false
  }

  #recall(late: number) {
    const when = this.#time - late
    let newer = this.#past[(this.#next + MEMORY - 1) % MEMORY]
    for (let i = 2; i <= MEMORY; i++) {
      const older = this.#past[(this.#next + MEMORY - i) % MEMORY]
      if (older.time > when) {
        newer = older
        continue
      }
      const k = clamp((when - older.time) / (newer.time - older.time || 1))
      const then = this.#then
      then.at.lerpVectors(older.at, newer.at, k)
      then.turn.slerpQuaternions(older.turn, newer.turn, k)
      then.floor = older.floor + (newer.floor - older.floor) * k
      return then
    }
    return newer
  }

  update(dt: number, car: CarState, floorAt: (x: number, y: number, z: number) => number, meet: (at: Vec3Like) => void, merge: () => void) {
    this.group.visible = this.live
    if (!this.live) return
    this.#time += dt
    this.#age += dt
    const fresh = this.#past[this.#next]
    this.#next = (this.#next + 1) % MEMORY
    fresh.at.copy(car.position)
    fresh.turn.copy(car.quaternion)
    fresh.floor = floorAt(car.position.x, car.position.y + 0.8, car.position.z)
    fresh.time = this.#time
    if (this.#age >= this.#end) {
      this.drop()
      merge()
      return
    }
    const pace = Math.max(6, Math.abs(car.speed))
    const then = this.#recall(Math.min(LATE, TRAIL / pace))
    const spread = Math.min(backOut(this.#age / OPENING, 1.2), 1 - smooth((this.#age - this.#end + CLOSING) / CLOSING))
    this.#share.value = clamp(this.#age / 0.25)
    const lap = (this.#age - OPENING) / EVERY
    const lapse = lap < 0 ? 0 : Math.floor(lap) + smooth((lap % 1) * (EVERY / CROSSING) - (EVERY / CROSSING - 1))
    const phase = lapse * Math.PI
    const out = Math.cos(phase)
    const over = Math.sin(phase) ** 2
    const ahead = this.#ahead.set(0, 0, -1).applyQuaternion(then.turn)
    const yaw = Math.atan2(-ahead.x, -ahead.z)
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)]
    for (let i = 0; i < 2; i++) {
      const mesh = this.#meshes[i]
      const k = i ? 1 : -1
      const side = k * out * WIDE * spread
      const back = (BEHIND - (BEHIND + AHEAD) * over) * spread
      const x = then.at.x + c * side + s * back
      const z = then.at.z - s * side + c * back
      const floor = floorAt(x, then.at.y + 0.8, z)
      const step = Math.abs(floor - then.floor) < STEEP ? floor - then.floor : 0
      this.#high[i] = damp(this.#high[i], step, 9, dt)
      const hop = i === Math.floor(Math.max(0, lap)) % 2 ? HOP * over ** 1.5 : 0
      const slide = dt > 0 ? (side - this.#side[i]) / dt : 0
      this.#side[i] = side
      mesh.position.set(x, then.at.y + this.#high[i] + hop, z)
      mesh.quaternion.copy(then.turn).premultiply(this.#lean.setFromAxisAngle(this.#up, clamp(-slide / pace, -0.55, 0.55)))
      this.spots[i].copy(mesh.position)
    }
    const meeting = Math.abs(out) < 0.22 && spread > 0.8
    if (meeting && !this.#met) {
      const [a, b] = this.spots
      this.#ahead.addVectors(a, b).multiplyScalar(0.5)
      this.#ahead.y += 1.2
      meet(this.#ahead)
    }
    this.#met = meeting
  }

  #material(source: NodeMaterial) {
    const material: any = source.clone()
    material.name = 'car ghost'
    material.transparent = true
    material.depthWrite = false
    const seen = material.outputNode ?? output
    material.outputNode = Fn(() => {
      const edge = dot(normalView, positionViewDirection).abs().oneMinus()
      const rim = smoothstep(0.45, 1, edge).toVar()
      const light = smoothstep(0.02, 0.75, dot(seen.rgb, vec3(0.2126, 0.7152, 0.0722)))
      const body = mix(vec3(...DEEP).mul(0.55), vec3(...PALE), light)
      return vec4(mix(body, seen.rgb, 0.4).add(vec3(...EDGE).mul(rim.mul(0.8))), rim.mul(0.12).add(0.86).mul(this.#share))
    })()
    material.castShadowPositionNode = null
    return material as NodeMaterial
  }

  dispose() {
    this.group.removeFromParent()
    for (const skin of this.#skins) skin.dispose()
  }
}
