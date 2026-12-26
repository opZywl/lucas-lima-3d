import * as THREE from 'three/webgpu'
import * as nodes from 'three/tsl'
import { lampOf, type LampName } from './bones'
import { groundMotion, settled } from './still'

const { length, max, mix, positionGeometry, smoothstep, uniform, varying, vec2, vec3 } = nodes as any

const SPAN = { x: 2.6, front: -3.4, back: 5.2 }
const RED = vec3(1, 0.07, 0.07)
const AMBER = vec3(1, 0.42, 0.05)
const WARM = vec3(1, 0.85, 0.6)
const INK = vec3(0.035, 0.018, 0.11)

export class Floor {
  readonly mesh: THREE.Mesh
  readonly weight = uniform(1)
  readonly spill = uniform(0)
  readonly #corners = [0, 1, 2, 3].map(() => uniform(new THREE.Vector3()))
  #ahead = new THREE.Vector3()
  #aside = new THREE.Vector3()
  #height = 0
  #slope = { x: 0, z: 0 }
  #fresh = true

  constructor(levels: any, moving: boolean) {
    const depth = SPAN.back - SPAN.front
    const geometry = new THREE.PlaneGeometry(SPAN.x * 2, depth, 6, 10).rotateX(-Math.PI / 2).translate(0, 0, (SPAN.back + SPAN.front) / 2)
    const material: any = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
    material.name = 'car floor'
    material.blending = THREE.CustomBlending
    material.blendSrc = THREE.OneFactor
    material.blendDst = THREE.OneMinusSrcAlphaFactor
    const at = varying(positionGeometry)
    const level = (name: LampName) => levels.element(lampOf(name)).sub(0.16).max(0)
    const pool = (x: number, z: number, wide: number) => smoothstep(1, 0, length(at.xz.sub(vec2(x, z)).div(vec2(wide * 0.8, wide)))).pow(1.7)
    const rear = max(pool(-0.6, 2.7, 1.9), pool(0.6, 2.7, 1.9))
    const lit = RED.mul(rear).mul(level('tail'))
      .add(WARM.mul(rear).mul(level('reverse')).mul(0.5))
      .add(AMBER.mul(pool(-1.2, 1.7, 1.7).add(pool(-1.2, -1.6, 1.7))).mul(level('blink_l')))
      .add(AMBER.mul(pool(1.2, 1.7, 1.7).add(pool(1.2, -1.6, 1.7))).mul(level('blink_r')))
    const box = vec2(at.x.abs().sub(0.62).max(0), at.z.abs().sub(1.55).max(0)).length()
    const wheel = (z: number) => length(vec2(at.x.abs().sub(0.83), at.z.sub(z)).div(vec2(0.42, 0.52)))
    const shade = max(smoothstep(0.62, 0, box).mul(0.62), max(smoothstep(1.05, 0.35, wheel(1.3)), smoothstep(1.05, 0.35, wheel(-1.3))).mul(0.72)).mul(this.weight)
    material.colorNode = INK.mul(shade).add(lit.mul(this.spill).mul(shade.oneMinus()))
    material.opacityNode = shade
    const [a, b, c, d] = this.#corners as any[]
    const u = positionGeometry.x.div(SPAN.x * 2).add(0.5)
    const v = positionGeometry.z.sub(SPAN.front).div(depth)
    material.positionNode = settled(() => mix(mix(a, b, u), mix(c, d, u), v))
    if (moving) material.mrtNode = groundMotion()
    this.mesh = new THREE.Mesh(geometry, material)
    this.mesh.name = 'car_floor'
    this.mesh.frustumCulled = false
    this.mesh.matrixWorldAutoUpdate = false
    this.mesh.renderOrder = -1
  }

  place(position: THREE.Vector3, forward: THREE.Vector3, right: THREE.Vector3, contacts: THREE.Vector3[], grip: number, floor: number, dt: number) {
    const ahead = this.#ahead.set(forward.x, 0, forward.z)
    if (ahead.lengthSq() < 0.05) ahead.set(right.z, 0, -right.x)
    ahead.normalize()
    const aside = this.#aside.set(-ahead.z, 0, ahead.x)
    let height = floor
    let sx = 0
    let sz = 0
    if (grip > 0.7) {
      const [fl, fr, rl, rr] = contacts
      height = (fl.y + fr.y + rl.y + rr.y) / 4
      sx = (fr.y + rr.y - fl.y - rl.y) / 2 / 1.64
      sz = (rl.y + rr.y - fl.y - fr.y) / 2 / 2.6
    }
    const k = this.#fresh ? 1 : 1 - Math.exp(-dt * 22)
    this.#fresh = false
    this.#height += (height - position.y - this.#height) * k
    this.#slope.x += (sx - this.#slope.x) * k
    this.#slope.z += (sz - this.#slope.z) * k
    for (let i = 0; i < 4; i++) {
      const x = i % 2 ? SPAN.x : -SPAN.x
      const z = i > 1 ? SPAN.back : SPAN.front
      const at = this.#corners[i].value.copy(position).addScaledVector(aside, x).addScaledVector(ahead, -z)
      at.y = position.y + this.#height + this.#slope.x * x + this.#slope.z * z + 0.025
    }
    const away = Math.max(0, -this.#height)
    this.weight.value = Math.max(0.12, 1 - away * 0.22)
  }

  reset() {
    this.#fresh = true
  }

  dispose() {
    this.mesh.geometry.dispose()
    ;(this.mesh.material as THREE.Material).dispose()
  }
}
