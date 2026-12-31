import { closed } from '../../closed.ts'
import { HEART } from '../crown.ts'
import type { Realm } from '../realm.ts'

const REACH = 74
const TALL = 124
const FAR = 1e4

export class Ward {
  readonly #realm: Realm

  constructor(realm: Realm) {
    this.#realm = realm
  }

  get kept() {
    return this.#realm.crown !== null
  }

  #inside(x: number, y: number, z: number, radius: number) {
    const reach = REACH + radius
    const dx = x - HEART.x
    const dz = z - HEART.z
    return y < TALL && dx * dx + dz * dz < reach * reach && this.kept
  }

  floor(x: number, z: number) {
    return this.#realm.field.floor(x, z)
  }

  hits(x: number, y: number, z: number, radius: number, above = radius) {
    return closed(x, z, radius) || this.#inside(x, y - above, z, radius) || this.#realm.field.hits(x, y, z, radius, above)
  }

  cover(x: number, z: number, radius: number) {
    return closed(x, z, radius) || this.#inside(x, 0, z, radius) ? FAR : this.#realm.field.cover(x, z, radius)
  }

  lowest(x: number, z: number, radius: number, room: number, from = 0) {
    if (closed(x, z, radius)) return FAR
    const y = this.#realm.field.lowest(x, z, radius, room, from)
    return this.#inside(x, y - room, z, radius) ? TALL + room : y
  }
}
