import { ClampToEdgeWrapping, DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three/webgpu'

export const BONES = 32
export const TONES = 10
export const TONES_AT = BONES * 3
export const PLACE_AT = TONES_AT + TONES
export const SPIN_AT = PLACE_AT + 1
export const LOOKS_AT = PLACE_AT + 2
export const COLUMNS = PLACE_AT + 3

export class Board {
  readonly rows: number
  readonly data: Float32Array<ArrayBuffer>
  readonly texture: DataTexture
  #free: number[]

  constructor(rows: number) {
    this.rows = rows
    this.data = new Float32Array(rows * COLUMNS * 4)
    const texture = new DataTexture(this.data, COLUMNS, rows, RGBAFormat, FloatType)
    texture.minFilter = texture.magFilter = NearestFilter
    texture.wrapS = texture.wrapT = ClampToEdgeWrapping
    texture.generateMipmaps = false
    texture.needsUpdate = true
    this.texture = texture
    this.#free = Array.from({ length: rows }, (_, i) => rows - 1 - i)
  }

  take(tones: Float32Array) {
    const row = this.#free.pop() ?? -1
    if (row >= 0) this.data.set(tones, this.start(row) + TONES_AT * 4)
    return row
  }

  release(row: number) {
    if (row >= 0) this.#free.push(row)
  }

  start(row: number) {
    return row * COLUMNS * 4
  }

  flush() {
    this.texture.needsUpdate = true
  }

  dispose() {
    this.texture.dispose()
  }
}
