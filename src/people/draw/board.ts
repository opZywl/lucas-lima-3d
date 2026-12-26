import { ClampToEdgeWrapping, DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three/webgpu'
import { BONES } from '../body/bones.ts'
import type { Person } from '../mind/person.ts'
import { ZONES } from './wardrobe.ts'

export const TONES_AT = BONES * 3
export const FACE_AT = TONES_AT + ZONES
export const PLACE_AT = FACE_AT + 3
export const COLUMNS = PLACE_AT + 2

export class Board {
  readonly data: Float32Array
  readonly texture: DataTexture
  readonly rows: number

  constructor(rows: number) {
    this.rows = rows
    this.data = new Float32Array(COLUMNS * rows * 4)
    const texture = new DataTexture(this.data, COLUMNS, rows, RGBAFormat, FloatType)
    texture.minFilter = texture.magFilter = NearestFilter
    texture.wrapS = texture.wrapT = ClampToEdgeWrapping
    texture.generateMipmaps = false
    texture.needsUpdate = true
    this.texture = texture
  }

  start(row: number) {
    return row * COLUMNS * 4
  }

  dress(row: number, tones: Float32Array, pattern: number, hat: boolean) {
    const { data } = this
    const at = this.start(row) + TONES_AT * 4
    for (let i = 0; i < ZONES; i++) {
      for (let k = 0; k < 3; k++) data[at + i * 4 + k] = tones[i * 3 + k]
      data[at + i * 4 + 3] = 1
    }
    const looks = this.start(row) + (PLACE_AT + 1) * 4
    data[looks] = pattern
    data[looks + 1] = hat ? 1 : 0
  }

  place({ actor, row, veil }: Person, shade: boolean) {
    const at = this.start(row) + PLACE_AT * 4
    const { data } = this
    const { heel } = actor.look
    data[at] = actor.x
    data[at + 1] = actor.y + heel
    data[at + 2] = actor.z
    data[at + 3] = shade && !actor.sunk ? 1 : 0
    data[at + 6] = actor.sunk && actor.sunk - heel
    data[at + 7] = veil
  }

  flush() {
    this.texture.needsUpdate = true
  }

  dispose() {
    this.texture.dispose()
  }
}
