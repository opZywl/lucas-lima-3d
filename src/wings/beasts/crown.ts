export interface Bladed {
  root(k: number): ArrayLike<number>
  readonly blades: ArrayLike<number>
}

const BLADE = 39
const EAST = 11.4
const HIGH = 68.4
const SOUTH = 35.3

export const HEART = { x: -606, z: -40 }

export class Crown {
  x = 0
  y = 0
  z = 0
  readonly yaw = -2.5
  #giant: Bladed

  constructor(giant: Bladed) {
    this.#giant = giant
    this.update()
  }

  update() {
    const root = this.#giant.root(BLADE)
    const turn = this.#giant.blades[BLADE]
    const size = Math.hypot(root[0], root[2]) || 1
    const ax = -root[2] / size
    const az = root[0] / size
    const c = Math.cos(turn)
    const s = Math.sin(turn)
    const along = (ax * EAST + az * SOUTH) * (1 - c)
    this.x = HEART.x + root[0] + EAST * c - az * HIGH * s + ax * along
    this.y = root[1] + HIGH * c + (az * EAST - ax * SOUTH) * s
    this.z = HEART.z + root[2] + SOUTH * c + ax * HIGH * s + az * along
  }

  floor(x: number, z: number) {
    const along = z - this.z - 2.5
    return this.y + 0.1 - 0.24 * Math.max(x - this.x, -2.2) - 0.0165 * along * along
  }
}
