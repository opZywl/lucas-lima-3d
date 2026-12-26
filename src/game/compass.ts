import * as THREE from 'three/webgpu'
import { painted } from '../core/paint'
import { dartGeometry } from './arrow'
import type { Spot3 } from './gate'
import { nearTurn, Spring } from './spring'

const ABOVE = 3.35
const PACE = 5.2
const REACH = 0.3
const LEAN = 0.92

const UP = new THREE.Vector3(0, 1, 0)
const RIGHT = new THREE.Vector3(1, 0, 0)

export class Compass {
  readonly mesh: THREE.Mesh
  still = false
  readonly #size = new Spring(0, 170, 12)
  readonly #turn = new Spring(0, 70, 8.5)
  readonly #high = new Spring(0, 90, 11)
  readonly #seat = new THREE.Quaternion()
  readonly #part = new THREE.Quaternion()
  readonly #push = new THREE.Vector3()
  #clock = 0
  #known = false

  constructor() {
    const material = painted({ color: '#ff3f86', glow: '#ff2f6e', power: 0.35, rough: 0.7 })
    material.name = 'compass'
    this.mesh = new THREE.Mesh(dartGeometry(), material)
    this.mesh.name = 'compass'
    this.mesh.castShadow = true
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }

  cheer() {
    if (this.still) return
    this.#turn.kick(19)
    this.#size.kick(6)
  }

  update(dt: number, car: Spot3, to: Spot3 | null, eye: Spot3) {
    const { mesh } = this
    const size = Math.max(0, this.#size.step(to ? 1 : 0, dt))
    if (size < 0.02 && !to) {
      mesh.visible = false
      this.#known = false
      this.#size.rest(0)
      return
    }
    const aim = to ? nearTurn(Math.atan2(car.x - to.x, car.z - to.z), this.#turn.value) : this.#turn.value
    if (!this.#known) {
      this.#turn.rest(aim)
      this.#high.rest(car.y)
      this.#known = true
    }
    const yaw = this.#turn.step(aim, dt)
    const high = this.#high.step(car.y, dt)
    this.#clock += dt * PACE
    const push = this.still ? 0.5 : Math.max(0, Math.sin(this.#clock)) ** 2
    const seat = Math.atan2(eye.x - car.x, eye.z - car.z)
    mesh.visible = true
    this.#seat.setFromAxisAngle(UP, seat)
    this.#seat.multiply(this.#part.setFromAxisAngle(RIGHT, LEAN + Math.max(-0.2, Math.min(0.2, this.#high.speed * -0.02))))
    this.#seat.multiply(this.#part.setFromAxisAngle(UP, yaw - seat))
    mesh.quaternion.copy(this.#seat)
    this.#push.set(0, 0, -push * REACH).applyQuaternion(this.#seat)
    mesh.position.set(car.x, high + ABOVE, car.z).add(this.#push)
    mesh.scale.set(size * (1.04 - push * 0.1), size, size * (0.94 + push * 0.2))
  }
}
