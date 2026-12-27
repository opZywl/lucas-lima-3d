import * as THREE from 'three/webgpu'
import { Fn, attribute, exp, float, max, mix, step, vec3 } from '../../weather/tsl'
import { uDelta, uTime } from '../../core/uniforms'
import { Ring } from '../../weather/ring'

const STRIDE = 16

export interface Bit {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  life: number
  size: number
  drag: number
  fall: number
  floor: number
  r: number
  g: number
  b: number
  seed: number
  wait: number
}

export const blankBit = (): Bit => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1, size: 1, drag: 1, fall: 0, floor: -1e4, r: 1, g: 1, b: 1, seed: 0, wait: 0 })

export const traits = () => ({
  birth: (attribute as any)('birth', 'vec4'),
  flight: (attribute as any)('flight', 'vec4'),
  form: (attribute as any)('form', 'vec4'),
  tint: (attribute as any)('tint', 'vec4')
})

export const clock = {
  now: uTime as any,
  past: (uTime as any).sub(uDelta)
}

export const ageOf = (time: any) => {
  const { birth, flight } = traits()
  return time.sub(birth.w).div(flight.w)
}

export const aliveAt = (age: any) => step(0, age).mul(step(age, 1))

export const drifted = (time: any) => {
  const { birth, flight, form } = traits()
  const t = time.sub(birth.w).max(0).toVar()
  const drag = form.y.max(0.01)
  const slid = exp(t.mul(drag).negate()).oneMinus().div(drag)
  return birth.xyz.add(flight.xyz.mul(slid)).add(vec3(0, form.z.mul(-0.5).mul(t).mul(t), 0))
}

const HOPS = 3
const SPRING = 0.52
const RUB = 0.62

export const bounced = (Fn as any)(([time, lift]: [any, any]) => {
  const { birth, flight, form } = traits()
  const pull = form.z.max(0.1)
  const left = time.sub(birth.w).max(0).toVar()
  const spot = birth.xyz.toVar()
  const speed = flight.xyz.toVar()
  const rested = float(0).toVar()
  for (let hop = 0; hop < HOPS; hop++) {
    const drop = max(spot.y.sub(form.w).sub(lift), 0).toVar()
    const root = speed.y.mul(speed.y).add(pull.mul(2).mul(drop)).max(0).sqrt().toVar()
    const land = speed.y.add(root).div(pull).toVar()
    const flying = step(left, land).toVar()
    const spent = mix(land, left, flying).mul(rested.oneMinus()).toVar()
    const next = spot.add(speed.mul(spent)).sub(vec3(0, pull.mul(0.5).mul(spent).mul(spent), 0)).toVar()
    spot.assign(next)
    rested.assign(max(rested, flying))
    left.subAssign(spent)
    const kept = rested.oneMinus()
    speed.assign(mix(speed, vec3(speed.x.mul(RUB), root.mul(SPRING), speed.z.mul(RUB)), kept))
  }
  spot.y.assign(max(spot.y, form.w.add(lift)))
  return spot
})

export const tumble = (Fn as any)(([point, axis, angle]: [any, any, any]) => {
  const c = angle.cos().toVar()
  const s = angle.sin().toVar()
  return point.mul(c).add(axis.cross(point).mul(s)).add(axis.mul(axis.dot(point)).mul(c.oneMinus()))
})

export class Swarm {
  readonly mesh: THREE.Mesh
  readonly #geometry: THREE.InstancedBufferGeometry
  #ring: Ring
  #until = -1

  constructor(name: string, base: THREE.BufferGeometry, material: THREE.Material, count: number) {
    const ring = (this.#ring = new Ring(count, STRIDE))
    for (let i = 0; i < count; i++) {
      ring.data[i * STRIDE + 3] = -1e4
      ring.data[i * STRIDE + 7] = 1
    }
    const geometry = (this.#geometry = new THREE.InstancedBufferGeometry())
    geometry.setIndex(base.index)
    for (const key of ['position', 'normal', 'color'] as const) if (base.attributes[key]) geometry.setAttribute(key, base.attributes[key])
    geometry.setAttribute('birth', ring.part(4, 0))
    geometry.setAttribute('flight', ring.part(4, 4))
    geometry.setAttribute('form', ring.part(4, 8))
    geometry.setAttribute('tint', ring.part(4, 12))
    geometry.instanceCount = count
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 9000)
    const mesh = (this.mesh = new THREE.Mesh(geometry, material))
    mesh.name = name
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
  }

  spawn(bit: Bit, time: number) {
    const ring = this.#ring
    const { data } = ring
    const old = time >= this.#until
    if (old) ring.rewind()
    const at = ring.next()
    this.#geometry.instanceCount = Math.max(old ? 0 : this.#geometry.instanceCount, at / STRIDE + 1)
    data[at] = bit.x
    data[at + 1] = bit.y
    data[at + 2] = bit.z
    data[at + 3] = time + bit.wait
    data[at + 4] = bit.vx
    data[at + 5] = bit.vy
    data[at + 6] = bit.vz
    data[at + 7] = bit.life
    data[at + 8] = bit.size
    data[at + 9] = bit.drag
    data[at + 10] = bit.fall
    data[at + 11] = bit.floor
    data[at + 12] = bit.r
    data[at + 13] = bit.g
    data[at + 14] = bit.b
    data[at + 15] = bit.seed
    this.#until = Math.max(this.#until, time + bit.wait + bit.life)
  }

  update(time: number) {
    this.#ring.flush()
    this.mesh.visible = time < this.#until
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    ;(this.mesh.material as THREE.Material).dispose()
  }
}
