import { Matrix4, type Camera } from 'three/webgpu'

export class Sight {
  #matrix = new Matrix4()
  #planes = new Float32Array(16)

  aim(camera: Camera) {
    const m = this.#matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements
    const planes = this.#planes
    for (let i = 0; i < 4; i++) {
      const row = i >> 1
      const sign = i & 1 ? -1 : 1
      const x = m[3] + sign * m[row]
      const y = m[7] + sign * m[4 + row]
      const z = m[11] + sign * m[8 + row]
      const w = m[15] + sign * m[12 + row]
      const size = Math.hypot(x, y, z) || 1
      planes[i * 4] = x / size
      planes[i * 4 + 1] = y / size
      planes[i * 4 + 2] = z / size
      planes[i * 4 + 3] = w / size
    }
  }

  sees(x: number, y: number, z: number, margin: number) {
    const p = this.#planes
    for (let i = 0; i < 16; i += 4) if (p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3] < -margin) return false
    return true
  }

  meets(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
    const p = this.#planes
    for (let i = 0; i < 16; i += 4) if (p[i] * (p[i] > 0 ? x1 : x0) + p[i + 1] * (p[i + 1] > 0 ? y1 : y0) + p[i + 2] * (p[i + 2] > 0 ? z1 : z0) + p[i + 3] < 0) return false
    return true
  }
}
