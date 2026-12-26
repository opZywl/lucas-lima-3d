import { BufferAttribute, Vector3, type BufferGeometry } from 'three/webgpu'
import { ZONE } from './bones.ts'

const HEART = new Vector3(0, 1.05, 0)

export class Dents {
  count = 0
  #position: BufferAttribute
  #normal: BufferAttribute
  #points: Float32Array
  #ways: Float32Array
  #shell: Uint32Array
  #at = new Vector3()
  #way = new Vector3()

  constructor(geometry: BufferGeometry) {
    this.#position = geometry.getAttribute('position') as BufferAttribute
    this.#normal = geometry.getAttribute('normal') as BufferAttribute
    this.#points = (this.#position.array as Float32Array).slice()
    this.#ways = (this.#normal.array as Float32Array).slice()
    const mark = geometry.getAttribute('mark').array as Uint8Array
    const shell: number[] = []
    for (let i = 0; i < mark.length / 4; i++) if (mark[i * 4 + 3] === ZONE.shell && this.#points[i * 3 + 1] < 2.05) shell.push(i)
    this.#shell = Uint32Array.from(shell)
  }

  hit(local: Vector3, force: number) {
    if (this.count >= 7) return
    this.count++
    const at = this.#at.set(Math.max(-0.88, Math.min(0.88, local.x)), Math.max(0.75, Math.min(1.75, local.y)), Math.max(-1.62, Math.min(1.58, local.z)))
    const way = this.#way.set(HEART.x, HEART.y, at.z * 0.45).sub(at).normalize()
    const wide = 0.4 + force * 0.32
    const deep = 0.075 + force * 0.1
    const points = this.#position.array as Float32Array
    const ways = this.#normal.array as Float32Array
    const reach = wide * wide
    for (const v of this.#shell) {
      const i = v * 3
      const x = points[i] - at.x
      const y = points[i + 1] - at.y
      const z = points[i + 2] - at.z
      const near = 1 - (x * x + y * y + z * z) / reach
      if (near <= 0) continue
      const push = deep * near * near
      points[i] += way.x * push
      points[i + 1] += way.y * push
      points[i + 2] += way.z * push
      const slope = (deep * 5.5 * near) / reach
      let nx = ways[i] - x * slope
      let ny = ways[i + 1] - y * slope
      let nz = ways[i + 2] - z * slope
      const size = Math.hypot(nx, ny, nz) || 1
      ways[i] = nx / size
      ways[i + 1] = ny / size
      ways[i + 2] = nz / size
    }
    this.#position.needsUpdate = this.#normal.needsUpdate = true
  }

  heal() {
    if (!this.count) return false
    this.count = 0
    ;(this.#position.array as Float32Array).set(this.#points)
    ;(this.#normal.array as Float32Array).set(this.#ways)
    this.#position.needsUpdate = this.#normal.needsUpdate = true
    return true
  }
}
