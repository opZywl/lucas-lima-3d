import * as THREE from 'three/webgpu'
import { Fn, abs, atan, attribute, cameraPosition, exp, float, fract, fwidth, length, max, mix, positionGeometry, smoothstep, step, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uTime } from '../core/uniforms'
import { Spring } from './spring'

export interface RingSpot {
  x: number
  y: number
  z: number
  radius: number
  tilt: THREE.Vector3
  purple: boolean
}

const TAU = Math.PI * 2
const MARGIN = 1.9
const DASHES = 9
const LONG_AGO = -1000

export class Rings {
  readonly mesh: THREE.InstancedMesh
  active = -1
  #live: Float32Array
  #springs: Spring[]
  #lit: THREE.InstancedBufferAttribute
  #place: THREE.InstancedBufferAttribute
  #look: THREE.InstancedBufferAttribute

  constructor(room: number) {
    const count = Math.max(1, room)
    const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
    this.#live = new Float32Array(count * 2)
    for (let i = 0; i < count; i++) this.#live[i * 2 + 1] = LONG_AGO
    this.#springs = Array.from({ length: count }, () => new Spring(0, 260, 13))
    this.#lit = new THREE.InstancedBufferAttribute(this.#live, 2)
    this.#lit.setUsage(THREE.DynamicDrawUsage)
    this.#place = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4)
    this.#look = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2)
    geometry.setAttribute('ringPlace', this.#place)
    geometry.setAttribute('ringLook', this.#look)
    geometry.setAttribute('ringLive', this.#lit)
    this.mesh = new THREE.InstancedMesh(geometry, this.#material(), count)
    this.mesh.name = 'rings'
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 3
  }

  lay(spots: RingSpot[]) {
    const matrix = new THREE.Matrix4()
    const turn = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    const list = spots.slice(0, this.#springs.length)
    list.forEach((spot, i) => {
      const size = spot.radius * MARGIN
      ;(this.#place.array as Float32Array).set([spot.x, spot.y, spot.z, spot.radius], i * 4)
      ;(this.#look.array as Float32Array).set([spot.purple ? 1 : 0, (i * 0.618) % 1], i * 2)
      matrix.compose(new THREE.Vector3(spot.x, spot.y + 0.035, spot.z), turn.setFromUnitVectors(up, spot.tilt), new THREE.Vector3(size, 1, size))
      this.mesh.setMatrixAt(i, matrix)
    })
    this.active = -1
    this.#springs.forEach((spring) => spring.rest(0))
    this.#live.fill(0)
    for (let i = 0; i < this.#springs.length; i++) this.#live[i * 2 + 1] = LONG_AGO
    this.mesh.count = list.length
    this.mesh.instanceMatrix.needsUpdate = true
    this.#place.needsUpdate = this.#look.needsUpdate = this.#lit.needsUpdate = true
  }

  burst(index: number) {
    if (index < 0) return
    this.#live[index * 2 + 1] = uTime.value
    this.#lit.needsUpdate = true
  }

  #material() {
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    material.name = 'ring'
    const place: any = attribute('ringPlace', 'vec4')
    const at: any = varying(vec2(positionGeometry.x, positionGeometry.z).mul(place.w.mul(MARGIN)))
    const radius: any = varying(place.w)
    const look: any = varying(attribute('ringLook', 'vec2') as any)
    const live: any = varying(attribute('ringLive', 'vec2') as any)
    const near: any = varying(smoothstep(86, 60, length(cameraPosition.sub(place.xyz))))
    const shade = (Fn as any)(() => {
      const age = uTime.sub(live.y).toVar()
      const fled = smoothstep(0, 0.34, age).mul(step(age, 0.34)).toVar()
      const born = age.sub(0.5).toVar()
      const grown = exp(born.mul(-7)).mul(born.mul(13).cos()).oneMinus().mul(step(0, born)).toVar()
      const lit = live.x.toVar()
      const breath = uTime.mul(2.3).add(look.y.mul(TAU)).sin().mul(0.02)
      const edge = radius.mul(mix(grown, fled.mul(0.75).add(1), step(age, 0.34))).mul(lit.mul(0.2).add(breath).add(1)).toVar()
      const r = length(at).toVar()
      const wide = max(fwidth(r), 0.004).toVar()
      const line = (where: any, half: any) => smoothstep((float as any)(half).add(wide), half, abs(r.sub(where)))
      const angle = atan(at.y, at.x).div(TAU).add(uTime.mul(0.045)).add(look.y).add(lit.mul(0.22))
      const dash = smoothstep(0.17, 0.2, abs(fract(angle.mul(DASHES)).sub(0.5)))
      const thin = fled.oneMinus()
      const outer = line(edge, thin.mul(0.095).add(0.01))
      const inner = line(edge.sub(0.38), thin.mul(0.11)).mul(dash).mul(step(0.34, age).mul(step(born, 0)).oneMinus())
      const pulse = fract(uTime.mul(0.55).add(look.y)).toVar()
      const wave = line(edge.mul(pulse.mul(0.72)), pulse.oneMinus().mul(0.07)).mul(lit.mul(0.7).add(0.3)).mul(step(0, born))
      const pool = smoothstep(edge.add(0.02), edge, r).mul(lit.clamp(0, 1)).mul(0.24).mul(step(0, born))
      const solid = max(max(outer, inner), wave).mul(step(0.06, edge)).toVar()
      const alpha = max(solid, pool).toVar()
      const ink = mix(vec3(1), vec3(0.45, 0.14, 0.95), look.x)
      return (vec4 as any)(ink.mul(mix(float(1.15), float(1.8), lit.clamp(0, 1))), alpha.mul(near))
    })().toVar()
    material.colorNode = shade.rgb
    material.opacityNode = shade.a
    return material
  }

  update(dt: number) {
    let moved = false
    for (let i = 0; i < this.mesh.count; i++) {
      const spring = this.#springs[i]
      const goal = i === this.active ? 1 : 0
      if (Math.abs(goal - spring.value) < 0.001 && Math.abs(spring.speed) < 0.01) continue
      this.#live[i * 2] = spring.step(goal, dt)
      moved = true
    }
    if (moved) this.#lit.needsUpdate = true
  }
}
