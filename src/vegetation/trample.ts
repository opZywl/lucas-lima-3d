import * as THREE from 'three/webgpu'
import { texture } from 'three/tsl'
import type { CarState } from '../types'

const SPAN = 64
const LINGER = 26

export class Trample {
  readonly map: THREE.DataTexture
  readonly #data: Uint8Array
  readonly #side: number
  readonly #cell: number
  #column = Number.NaN
  #row = Number.NaN
  #clock = 0
  #busy = false

  constructor(side = 256) {
    this.#side = side
    this.#cell = SPAN / side
    this.#data = new Uint8Array(side * side)
    this.map = new THREE.DataTexture(this.#data, side, side, THREE.RedFormat, THREE.UnsignedByteType)
    this.map.wrapS = this.map.wrapT = THREE.RepeatWrapping
    this.map.minFilter = this.map.magFilter = THREE.LinearFilter
    this.map.needsUpdate = true
  }

  at(xz: any) {
    return (texture as any)(this.map, xz.div(SPAN)).level(0).r
  }

  update(car: CarState, dt: number) {
    const side = this.#side
    const column = Math.floor(car.position.x / this.#cell)
    const row = Math.floor(car.position.z / this.#cell)
    let changed = false
    if (this.#busy) changed = this.#forget(column, row)
    this.#column = column
    this.#row = row
    for (const wheel of car.wheels) {
      if (!wheel.contact || wheel.contactPoint.distanceToSquared(car.position) > 16) continue
      this.#press(wheel.contactPoint.x, wheel.contactPoint.z, 0.34, Math.min(1, 0.55 + wheel.slip * 0.4 + car.speed * 0.03))
      changed = this.#busy = true
    }
    this.#clock += dt
    if (this.#busy && this.#clock > 0.4) {
      const loss = Math.max(1, Math.round((255 * this.#clock) / LINGER))
      this.#clock = 0
      let left = 0
      const data = this.#data
      for (let i = 0; i < side * side; i++) if (data[i]) left |= data[i] = Math.max(0, data[i] - loss)
      this.#busy = left > 0
      changed = true
    }
    if (changed) this.map.needsUpdate = true
  }

  #forget(column: number, row: number) {
    const side = this.#side
    const dx = column - this.#column
    const dz = row - this.#row
    if (!dx && !dz) return false
    if (!(Math.abs(dx) < side / 2 && Math.abs(dz) < side / 2)) {
      this.#data.fill(0)
      return true
    }
    const wrap = (value: number) => ((value % side) + side) % side
    for (let i = 1; i <= Math.abs(dx); i++) {
      const x = wrap(this.#column + Math.sign(dx) * i + side / 2)
      for (let z = 0; z < side; z++) this.#data[z * side + x] = 0
    }
    for (let i = 1; i <= Math.abs(dz); i++) {
      const z = wrap(this.#row + Math.sign(dz) * i + side / 2)
      this.#data.fill(0, z * side, (z + 1) * side)
    }
    return true
  }

  #press(x: number, z: number, radius: number, amount: number) {
    const side = this.#side
    const cell = this.#cell
    const reach = Math.ceil(radius / cell)
    const column = Math.floor(x / cell)
    const row = Math.floor(z / cell)
    for (let dz = -reach; dz <= reach; dz++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const away = Math.hypot((column + dx + 0.5) * cell - x, (row + dz + 0.5) * cell - z)
        if (away > radius) continue
        const at = (((row + dz) % side) + side) % side * side + ((((column + dx) % side) + side) % side)
        const value = Math.round(255 * amount * Math.min(1, (radius - away) / (radius * 0.4) + 0.35))
        if (value > this.#data[at]) this.#data[at] = value
      }
    }
  }

  dispose() {
    this.map.dispose()
  }
}
