import * as THREE from 'three/webgpu'
import type { ScreenData } from '../../biomes/data'
import { mash } from '../random'
import { sample, type Seat } from '../surface/field'
import { isTurned } from './painter'
import { STYLES, isPaint, type Panel, type Style } from './panels'

export interface Board {
  data: Partial<ScreenData>
  id: number
  width: number
  height: number
  span: number
  seed: number
  style: Style
  panel: Panel
  picture: string
  print: string
  seat: Seat | null
  middle: THREE.Vector3
  front: THREE.Vector3
  sheet: Sheet | null
  first: number
  count: number
  layer: number
  slot: number
  score: number
  chosen: boolean
  version: number
  shown: number
  far: number
  full: boolean
  near: number
  busy: boolean
  blend: number
  phase: number
  shift: Shift
  boost: number
  ease: number
}

export const Shift = { steady: 0, closing: 1, waiting: 2, opening: 3 } as const
export type Shift = (typeof Shift)[keyof typeof Shift]

export interface Sheet {
  mesh: THREE.Mesh
  live: THREE.BufferAttribute
  frame: THREE.BufferAttribute
  boards: Board[]
}

const LED = 0.007
const PRINT = 0.004
const AIR = 0.007
const ROUGH = 0.012
const probe = new Float32Array(5)

const curl = (seed: number, s: number, t: number) => {
  let lift = 0
  for (let corner = 0; corner < 4; corner++) {
    const force = mash(seed * 97, corner + 3)
    if (force < 0.34) continue
    const dx = corner % 2 ? 1 - s : s
    const dy = corner > 1 ? 1 - t : t
    const near = Math.max(0, 1 - (dx + dy) / (0.16 + force * 0.16))
    lift += near * near * (corner > 1 ? 1 : 0.6) * force
  }
  return lift
}

const STEP = 0.004
const COARSE = 0.32

function lines(seat: Seat, rows: boolean) {
  const { columns, rows: tall, lift } = seat
  const count = rows ? tall : columns
  const other = rows ? columns : tall
  const at = (line: number, k: number) => lift[rows ? line * columns + k : k * columns + line]
  const marks = new Set<number>([0, count - 1])
  const spread = Math.max(1, Math.floor((COARSE / ((rows ? seat.height : seat.width) / (count - 1))) | 0))
  for (let line = 0; line < count - 1; line++) {
    let change = 0
    for (let k = 0; k < other; k++) change += Math.abs(at(line + 1, k) - at(line, k))
    if (change / other > STEP) {
      marks.add(line)
      marks.add(line + 1)
    }
  }
  const kept = [...marks].sort((x, y) => x - y)
  for (let i = kept.length - 1; i > 0; i--) {
    const gap = kept[i] - kept[i - 1]
    const extra = Math.floor(gap / spread)
    for (let k = 1; k <= extra; k++) marks.add(Math.round(kept[i - 1] + (gap * k) / (extra + 1)))
  }
  return [...marks].sort((x, y) => x - y).map((line) => line / (count - 1))
}

const even = (count: number) => Array.from({ length: count + 1 }, (_, i) => i / count)

export class Easel {
  readonly #position: number[] = []
  readonly #normal: number[] = []
  readonly #uv: number[] = []
  readonly #tile: number[] = []
  readonly #shade: number[] = []
  readonly #index: number[] = []
  readonly #boards: Board[] = []

  add(board: Board) {
    const { style, seat, width, height, layer, seed } = board
    const { axes, origin, top, peak, relief } = seat!
    const { right, up, front } = axes
    const led = style === 'led'
    const paper = style === 'paper'
    const uneven = isPaint(style) && relief > ROUGH
    const across = led ? [0, 1] : uneven ? lines(seat!, false) : even(Math.min(24, Math.ceil(width / (paper ? 0.09 : 0.4))))
    const down = led ? [0, 1] : uneven ? lines(seat!, true).map((t) => 1 - t).reverse() : even(Math.min(20, Math.ceil(height / (paper ? 0.09 : 0.4))))
    const reach = paper ? Math.min(0.045, Math.min(width, height) * 0.05) : 0
    const rise = (x: number, y: number, s: number, t: number) => {
      if (led) return peak + LED
      if (!uneven) return (paper ? peak + AIR : top) + PRINT + reach * curl(seed, s, t)
      sample(seat!, x, y, probe)
      return probe[0] + PRINT
    }
    const kind = (isTurned(width / height) ? 1 : 0) + 2 * STYLES.indexOf(style)
    const first = this.#position.length / 3
    board.first = first
    for (const t of down) {
      for (const s of across) {
        const x = (s - 0.5) * width
        const y = (0.5 - t) * height
        const lift = rise(x, y, s, t)
        for (let k = 0; k < 3; k++) this.#position.push(origin[k] + right[k] * x + up[k] * y + front[k] * lift)
        const e = 0.02
        const flat = led || uneven
        const dx = flat ? 0 : (rise(x + e, y, s + e / width, t) - rise(x - e, y, s - e / width, t)) / (2 * e)
        const dy = flat ? 0 : (rise(x, y + e, s, t - e / height) - rise(x, y - e, s, t + e / height)) / (2 * e)
        const nx = front[0] - right[0] * dx - up[0] * dy
        const ny = front[1] - right[1] * dx - up[1] * dy
        const nz = front[2] - right[2] * dx - up[2] * dy
        const size = Math.hypot(nx, ny, nz)
        this.#normal.push(nx / size, ny / size, nz / size)
        this.#uv.push(s, t)
        this.#tile.push(layer, kind, width, height)
        sample(seat!, x, y, probe)
        this.#shade.push(probe[1], probe[2], probe[3], probe[4])
      }
    }
    const row = across.length
    for (let j = 0; j < down.length - 1; j++) {
      for (let i = 0; i < row - 1; i++) {
        const a = first + j * row + i
        const c = a + row
        this.#index.push(a, c, c + 1, a, c + 1, a + 1)
      }
    }
    board.count = this.#position.length / 3 - first
    this.#boards.push(board)
  }

  build(material: THREE.Material, name: string, printed: boolean): Sheet {
    const geometry = new THREE.BufferGeometry()
    const count = this.#position.length / 3
    const live = new THREE.BufferAttribute(new Float32Array(count * 4), 4)
    const frame = new THREE.BufferAttribute(new Float32Array(count * 4), 4)
    live.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.#position, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.#normal, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.#uv, 2))
    geometry.setAttribute('tile', new THREE.Float32BufferAttribute(this.#tile, 4))
    if (printed) geometry.setAttribute('shade', new THREE.Float32BufferAttribute(this.#shade, 4))
    geometry.setAttribute('live', live)
    geometry.setAttribute('frame', frame)
    geometry.setIndex(this.#index)
    geometry.computeBoundingSphere()
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = name
    mesh.receiveShadow = true
    mesh.matrixAutoUpdate = false
    mesh.renderOrder = printed ? 2 : 0
    const sheet = { mesh, live, frame, boards: this.#boards }
    for (const board of this.#boards) board.sheet = sheet
    return sheet
  }
}
