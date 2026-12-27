import { ClampToEdgeWrapping, DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three/webgpu'

export const LINE = 256
export const HEAD = 4
export const TONES = 12

export class Heap {
  readonly data: Float32Array<ArrayBuffer>
  readonly texture: DataTexture
  readonly texels: number
  #free: { at: number; size: number }[]

  constructor(rows: number) {
    this.texels = rows * LINE
    this.data = new Float32Array(this.texels * 4)
    const texture = new DataTexture(this.data, LINE, rows, RGBAFormat, FloatType)
    texture.minFilter = texture.magFilter = NearestFilter
    texture.wrapS = texture.wrapT = ClampToEdgeWrapping
    texture.generateMipmaps = false
    texture.needsUpdate = true
    this.texture = texture
    this.#free = [{ at: 0, size: this.texels }]
  }

  take(size: number) {
    const free = this.#free
    for (let i = 0; i < free.length; i++) {
      const hole = free[i]
      if (hole.size < size) continue
      const at = hole.at
      hole.at += size
      hole.size -= size
      if (!hole.size) free.splice(i, 1)
      return at
    }
    return -1
  }

  give(at: number, size: number) {
    if (at < 0) return
    const free = this.#free
    let i = 0
    while (i < free.length && free[i].at < at) i++
    free.splice(i, 0, { at, size })
    const next = free[i + 1]
    if (next && at + size === next.at) {
      free[i].size += next.size
      free.splice(i + 1, 1)
    }
    const last = free[i - 1]
    if (last && last.at + last.size === at) {
      last.size += free[i].size
      free.splice(i, 1)
    }
  }

  get room() {
    let most = 0
    for (const hole of this.#free) most += hole.size
    return most
  }

  flush() {
    this.texture.needsUpdate = true
  }

  dispose() {
    this.texture.dispose()
  }
}
