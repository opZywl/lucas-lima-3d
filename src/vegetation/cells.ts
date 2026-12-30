import { Frustum, Matrix4, Vector3, type PerspectiveCamera } from 'three/webgpu'
import { STRIDE } from './batch'
import { SPECIES, type Species } from './species'

export const CELL = 64

export interface Chunk {
  species: number
  start: number
  count: number
}

export interface Cell {
  min: Vector3
  max: Vector3
  chunks: Chunk[]
  distance: number
}

export type ToneSource = (name: Species, x: number, z: number, dice: number, warmth: number) => number

export type SnowSource = Partial<Record<Species, Float32Array>> | ((x: number, z: number) => number)

export interface Planted {
  names: Species[]
  data: Float32Array[]
  cells: Cell[]
}

const hash = (x: number, z: number) => {
  const value = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453
  return value - Math.floor(value)
}

export function plant(placements: Partial<Record<string, ArrayLike<number>>>, snow?: SnowSource, tone: ToneSource = () => 0x88aa55): Planted {
  const names: Species[] = []
  const data: Float32Array[] = []
  const cells = new Map<number, Cell>()
  for (const [key, source] of Object.entries(placements)) {
    const name = key as Species
    const info = SPECIES[name]
    if (!info || !source || source.length < 6) continue
    const total = Math.floor(source.length / 6)
    const keys = new Int32Array(total)
    const order = new Uint32Array(total)
    for (let i = 0; i < total; i++) {
      keys[i] = (Math.floor(source[i * 6] / CELL) + 512) * 1024 + Math.floor(source[i * 6 + 2] / CELL) + 512
      order[i] = i
    }
    order.sort((a, b) => keys[a] - keys[b])
    const out = new Float32Array(total * STRIDE)
    const species = names.length
    let chunk: Chunk | null = null
    let last = -1
    let cell: Cell | null = null
    order.forEach((from, i) => {
      const at = from * 6
      const x = source[at]
      const y = source[at + 1]
      const z = source[at + 2]
      const scale = source[at + 4]
      const cover = !snow ? 0 : typeof snow === 'function' ? snow(x, z) : (snow[name]?.[from] ?? 0)
      const dice = hash(x, z)
      out.set([x, y, z, scale, source[at + 3], tone(name, x, z, dice, source[at + 5] || 1), Math.min(1, Math.max(0, cover)), dice], i * STRIDE)
      if (keys[from] !== last || !chunk || !cell) {
        last = keys[from]
        cell = cells.get(last) ?? { min: new Vector3(Infinity, Infinity, Infinity), max: new Vector3(-Infinity, -Infinity, -Infinity), chunks: [], distance: 0 }
        cells.set(last, cell)
        chunk = { species, start: i, count: 0 }
        cell.chunks.push(chunk)
      }
      chunk.count++
      const wide = Math.max(info.crownRadius, Math.abs(info.box[0][0]), Math.abs(info.box[1][0]), Math.abs(info.box[0][2]), Math.abs(info.box[1][2])) * scale
      cell.min.x = Math.min(cell.min.x, x - wide)
      cell.min.y = Math.min(cell.min.y, y - 1)
      cell.min.z = Math.min(cell.min.z, z - wide)
      cell.max.x = Math.max(cell.max.x, x + wide)
      cell.max.y = Math.max(cell.max.y, y + info.height * scale)
      cell.max.z = Math.max(cell.max.z, z + wide)
    })
    names.push(name)
    data.push(out)
  }
  return { names, data, cells: [...cells.values()] }
}

export class View {
  readonly eye = new Vector3()
  readonly planes = new Float32Array(16)
  readonly #last = new Vector3(Infinity, 0, 0)
  readonly #ahead = new Vector3()
  readonly #before = new Vector3()
  readonly #matrix = new Matrix4()
  readonly #frustum = new Frustum()
  #lens = 0

  moved(camera: PerspectiveCamera, step: number) {
    this.eye.setFromMatrixPosition(camera.matrixWorld)
    this.#ahead.set(0, 0, -1).transformDirection(camera.matrixWorld)
    const lens = camera.projectionMatrix.elements[0] * 7 + camera.projectionMatrix.elements[5]
    const still = this.eye.distanceToSquared(this.#last) < step * step && this.#ahead.distanceToSquared(this.#before) < 0.0004 && Math.abs(lens - this.#lens) < 0.01
    if (still) return false
    this.#last.copy(this.eye)
    this.#before.copy(this.#ahead)
    this.#lens = lens
    this.#matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    this.#frustum.setFromProjectionMatrix(this.#matrix, camera.coordinateSystem)
    for (let i = 0; i < 4; i++) {
      const { normal, constant } = this.#frustum.planes[i]
      this.planes[i * 4] = normal.x
      this.planes[i * 4 + 1] = normal.y
      this.planes[i * 4 + 2] = normal.z
      this.planes[i * 4 + 3] = constant
    }
    return true
  }

  box(cell: Cell, margin: number) {
    const { planes } = this
    const { min, max } = cell
    for (let i = 0; i < 16; i += 4) {
      const nx = planes[i]
      const ny = planes[i + 1]
      const nz = planes[i + 2]
      const far = nx * (nx > 0 ? max.x : min.x) + ny * (ny > 0 ? max.y : min.y) + nz * (nz > 0 ? max.z : min.z) + planes[i + 3]
      if (far < -margin) return false
    }
    return true
  }

  within(cell: Cell) {
    const { planes } = this
    const { min, max } = cell
    for (let i = 0; i < 16; i += 4) {
      const nx = planes[i]
      const ny = planes[i + 1]
      const nz = planes[i + 2]
      if (nx * (nx > 0 ? min.x : max.x) + ny * (ny > 0 ? min.y : max.y) + nz * (nz > 0 ? min.z : max.z) + planes[i + 3] < 0) return false
    }
    return true
  }

  ball(x: number, y: number, z: number, radius: number) {
    const { planes } = this
    for (let i = 0; i < 16; i += 4) if (planes[i] * x + planes[i + 1] * y + planes[i + 2] * z + planes[i + 3] < -radius) return false
    return true
  }
}
