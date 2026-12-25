import * as THREE from 'three/webgpu'
import { Fn, abs, atan, attribute, cameraPosition, float, fract, fwidth, length, max, mix, positionGeometry, smoothstep, varying, vec2, vec3, vec4 } from 'three/tsl'
import { uTime } from '../core/uniforms'

export interface RingSpot {
  x: number
  y: number
  z: number
  radius: number
  tilt: THREE.Vector3
  purple: boolean
}

const TAU = Math.PI * 2
const MARGIN = 1.12

export class Rings {
  readonly mesh: THREE.InstancedMesh
  active = -1
  #open: Float32Array
  #lit: THREE.InstancedBufferAttribute

  constructor(spots: RingSpot[]) {
    const count = Math.max(1, spots.length)
    const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
    const places = new Float32Array(count * 4)
    const looks = new Float32Array(count * 2)
    this.#open = new Float32Array(count)
    this.#lit = new THREE.InstancedBufferAttribute(this.#open, 1)
    this.#lit.setUsage(THREE.DynamicDrawUsage)
    spots.forEach((spot, i) => {
      places.set([spot.x, spot.y, spot.z, spot.radius], i * 4)
      looks.set([spot.purple ? 1 : 0, (i * 0.618) % 1], i * 2)
    })
    geometry.setAttribute('ringPlace', new THREE.InstancedBufferAttribute(places, 4))
    geometry.setAttribute('ringLook', new THREE.InstancedBufferAttribute(looks, 2))
    geometry.setAttribute('ringLit', this.#lit)
    this.mesh = new THREE.InstancedMesh(geometry, this.#material(), count)
    this.mesh.name = 'rings'
    this.mesh.count = spots.length
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 3
    const matrix = new THREE.Matrix4()
    const turn = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    spots.forEach((spot, i) => {
      const size = spot.radius * MARGIN
      matrix.compose(new THREE.Vector3(spot.x, spot.y + 0.035, spot.z), turn.setFromUnitVectors(up, spot.tilt), new THREE.Vector3(size, 1, size))
      this.mesh.setMatrixAt(i, matrix)
    })
  }

  #material() {
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    material.name = 'ring'
    const place: any = attribute('ringPlace', 'vec4')
    const at: any = varying(vec2(positionGeometry.x, positionGeometry.z).mul(place.w.mul(MARGIN)))
    const edge: any = varying(place.w)
    const look: any = varying(attribute('ringLook', 'vec2') as any)
    const glow: any = varying(attribute('ringLit', 'float') as any)
    const near: any = varying(smoothstep(78, 40, length(cameraPosition.sub(place.xyz))))
    const shade = (Fn as any)(() => {
      const r = length(at).toVar()
      const wide = max(fwidth(r), 0.004).toVar()
      const line = (where: any, half: any) => smoothstep((float as any)(half).add(wide), half, abs(r.sub(where)))
      const angle = atan(at.y, at.x).div(TAU).add(uTime.mul(0.03)).add(look.y)
      const dash = smoothstep(0.14, 0.18, abs(fract(angle.mul(24)).sub(0.5)).add(glow.mul(0.2)))
      const outer = line(edge, 0.035)
      const inner = line(edge.sub(0.22), 0.05).mul(dash)
      const pulse = fract(uTime.mul(0.42).add(look.y)).toVar()
      const wave = line(edge.mul(pulse), 0.02).mul(pulse.oneMinus()).mul(glow.mul(0.5).add(0.35))
      const pool = smoothstep(edge, edge.mul(0.4), r).oneMinus().mul(smoothstep(edge.add(0.02), edge, r)).mul(glow).mul(0.22)
      const light = max(max(outer.mul(0.9), inner), max(wave, pool)).toVar()
      const alpha = max(light, line(edge, 0.09).mul(0.35)).toVar()
      const ink = mix(vec3(1), vec3(0.42, 0.13, 0.86), look.x)
      return (vec4 as any)(ink.mul(light.div(max(alpha, 0.001))).mul(mix(float(1.1), float(1.9), glow)), alpha.mul(near))
    })().toVar()
    material.colorNode = shade.rgb
    material.opacityNode = shade.a
    return material
  }

  update(dt: number) {
    let moved = false
    const pace = Math.min(1, dt * 7)
    for (let i = 0; i < this.#open.length; i++) {
      const gap = (i === this.active ? 1 : 0) - this.#open[i]
      if (Math.abs(gap) < 0.002) continue
      this.#open[i] += gap * pace
      moved = true
    }
    if (moved) this.#lit.needsUpdate = true
  }
}
