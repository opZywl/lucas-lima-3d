import * as THREE from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, exp, float, fract, fwidth, length, max, min, mix, positionWorld, pow, smoothstep, uniform, uv, varying, vec3, vec4 } from 'three/tsl'
import { uNight, uTime } from '../core/uniforms'
import type { Gate } from './gate'

const HEIGHT = 4.4

export class Portals {
  readonly mesh: THREE.InstancedMesh
  #looks = new Float32Array(4)
  #look: THREE.InstancedBufferAttribute
  #size = uniform(new THREE.Vector2(9, HEIGHT))
  #matrix = new THREE.Matrix4()
  #turn = new THREE.Quaternion()
  #at = new THREE.Vector3()
  #scale = new THREE.Vector3()
  #up = new THREE.Vector3(0, 1, 0)
  #strength = 0

  constructor() {
    const geometry = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)
    this.#look = new THREE.InstancedBufferAttribute(this.#looks, 2)
    this.#look.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute('portalLook', this.#look)
    this.mesh = new THREE.InstancedMesh(geometry, this.#material(), 2)
    this.mesh.name = 'portals'
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 4
    this.mesh.visible = false
  }

  #material() {
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })
    material.name = 'portal'
    const look: any = varying(attribute('portalLook', 'vec2') as any)
    const shade = (Fn as any)(() => {
      const at = uv().mul(this.#size).toVar()
      const rim = min(min(at.x, this.#size.x.sub(at.x)), this.#size.y.sub(at.y)).toVar()
      const wide = max(fwidth(at.y), 0.004)
      const frame = smoothstep(wide.add(0.06), 0.05, rim)
      const halo = exp(rim.mul(-2.6)).mul(0.3)
      const sweep = fract(at.y.div(this.#size.y).mul(0.5).sub(uTime.mul(0.42)))
      const trail = pow(sweep, 7).mul(0.3)
      const slant = abs(fract(at.x.add(abs(at.y.sub(this.#size.y.mul(0.5)))).mul(0.62)).sub(0.5))
      const weave = smoothstep(wide.add(0.05), 0.03, slant).mul(trail).mul(1.6)
      const near = smoothstep(4, 16, length(cameraPosition.sub(positionWorld)))
      const alpha = max(frame.mul(0.95), halo.add(trail.mul(0.45)).add(weave)).mul(look.x).mul(near)
      return (vec4 as any)(vec3(1).mul(mix(float(2.2), float(1.5), uNight)), alpha)
    })().toVar()
    material.colorNode = shade.rgb
    material.opacityNode = shade.a
    return material
  }

  show(next: Gate | null, after: Gate | null, dt: number) {
    const goal = next ? 1 : 0
    this.#strength += (goal - this.#strength) * Math.min(1, dt * 5)
    this.mesh.visible = this.#strength > 0.01
    if (!this.mesh.visible || !next) return
    this.#size.value.set(next.width, HEIGHT)
    const place = (gate: Gate, i: number, power: number) => {
      this.#at.set(gate.at.x, gate.at.y, gate.at.z)
      this.#turn.setFromAxisAngle(this.#up, gate.yaw)
      this.#matrix.compose(this.#at, this.#turn, this.#scale.set(gate.width, HEIGHT, 1))
      this.mesh.setMatrixAt(i, this.#matrix)
      this.#looks[i * 2] = power * this.#strength
    }
    place(next, 0, 1)
    place(after ?? next, 1, after ? 0.32 : 0)
    this.mesh.instanceMatrix.needsUpdate = true
    this.#look.needsUpdate = true
  }
}
