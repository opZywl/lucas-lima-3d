import * as THREE from 'three/webgpu'
import { painted } from '../core/paint'
import { pointerGeometry } from './arrow'
import { Spring } from './spring'

interface Pointer {
  x: number
  y: number
  z: number
  size: number
  wanted: boolean
  phase: number
  turn: number
  spring: Spring
}

const PACE = 3.3
const SPIN = 1.5
const LEAP = 0.62
const FLOOR = 0.3

export class Pointers {
  readonly mesh: THREE.InstancedMesh
  still = false
  readonly #list: Pointer[]
  readonly #matrix = new THREE.Matrix4()
  readonly #at = new THREE.Vector3()
  readonly #turn = new THREE.Quaternion()
  readonly #scale = new THREE.Vector3()
  readonly #up = new THREE.Vector3(0, 1, 0)

  constructor(count: number) {
    this.#list = Array.from({ length: count }, (_, i) => ({ x: 0, y: -50, z: 0, size: 1, wanted: false, phase: i * 1.7, turn: i, spring: new Spring(0, 210, 13) }))
    const material = painted({ color: '#ffc21f', glow: '#ff9200', power: 0.3, rough: 0.7 })
    material.name = 'pointer'
    this.mesh = new THREE.InstancedMesh(pointerGeometry(), material, Math.max(1, count))
    this.mesh.name = 'pointers'
    this.mesh.castShadow = true
    this.mesh.frustumCulled = false
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.#matrix.makeScale(0, 0, 0)
    for (let i = 0; i < this.mesh.count; i++) this.mesh.setMatrixAt(i, this.#matrix)
  }

  aim(index: number, wanted: boolean, x = 0, y = 0, z = 0, size = 1) {
    const pointer = this.#list[index]
    if (wanted) {
      pointer.x = x
      pointer.y = y
      pointer.z = z
      pointer.size = size
      if (!pointer.wanted) pointer.phase = 0
    }
    pointer.wanted = wanted
  }

  update(dt: number) {
    let shown = 0
    this.#list.forEach((pointer, i) => {
      const grown = pointer.spring.step(pointer.wanted ? 1 : 0, dt)
      const size = Math.max(0, grown) * pointer.size
      if (size < 0.02 && !pointer.wanted) {
        pointer.spring.rest(0)
        this.#matrix.makeScale(0, 0, 0).setPosition(pointer.x, pointer.y, pointer.z)
        this.mesh.setMatrixAt(i, this.#matrix)
        return
      }
      shown++
      pointer.phase += dt * PACE
      pointer.turn += dt * (SPIN + Math.abs(pointer.spring.speed) * 0.8)
      const leap = this.still ? 0.5 : Math.abs(Math.sin(pointer.phase))
      const flat = Math.max(0, 1 - leap / FLOOR) ** 2
      this.#at.set(pointer.x, pointer.y + (0.12 + leap * LEAP) * size, pointer.z)
      this.#turn.setFromAxisAngle(this.#up, pointer.turn)
      this.#scale.set(size * (1 + flat * 0.17), size * (1 - flat * 0.26), size * (1 + flat * 0.17))
      this.mesh.setMatrixAt(i, this.#matrix.compose(this.#at, this.#turn, this.#scale))
    })
    this.mesh.visible = shown > 0
    if (shown) this.mesh.instanceMatrix.needsUpdate = true
  }
}
