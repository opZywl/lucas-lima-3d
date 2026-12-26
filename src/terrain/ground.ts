import { Vector3 } from 'three/webgpu'
import type { Layout } from '../core/layout'
import { readPlanes, type Pixels } from '../core/pixels'
import { assetUrl } from '../core/assets'
import type { Ground as GroundApi, Surface } from '../types'
import { riverLevel } from '../water/flow'

const LAYER_SURFACE: Surface[] = ['grass', 'dirt', 'stone', 'snow', 'sand', 'wetsand', 'dirt', 'stone']
const DRY = -Infinity
const SINK = 0.14
const VERGE = 0.8
const LAWN = 2

async function inflate(path: string): Promise<Uint8Array> {
  const response = await fetch(assetUrl(path))
  if (!response.ok || !response.body) throw new Error(`${response.status} ${path}`)
  const raw = new Uint8Array(await response.arrayBuffer())
  if (raw[0] !== 0x1f || raw[1] !== 0x8b) return raw
  const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

export function decodeHeights(bytes: Uint8Array, samples: number, min: number, max: number): Float32Array {
  const count = samples * samples
  const codes = new Uint16Array(count)
  for (let i = 0; i < count; i++) codes[i] = bytes[i] | (bytes[i + count] << 8)
  const heights = new Float32Array(count)
  const scale = (max - min) / 65535
  for (let z = 0; z < samples; z++) {
    const row = z * samples
    if (z) codes[row] = (codes[row] + codes[row - samples]) & 0xffff
    for (let x = 1; x < samples; x++) codes[row + x] = (codes[row + x] + codes[row + x - 1]) & 0xffff
    for (let x = 0; x < samples; x++) heights[row + x] = min + codes[row + x] * scale
  }
  return heights
}

export class Ground implements GroundApi {
  readonly heights: Float32Array
  readonly visual: Float32Array
  readonly samples: number
  readonly size: number
  readonly layout: Layout
  readonly layers: Pixels[]
  #water: Float32Array
  #cells = 512
  #roads: Uint8Array
  #river: (x: number, z: number) => number

  static async create(layout: Layout): Promise<Ground> {
    const [bytes, floors, ...layers] = await Promise.all([
      inflate('terrain/height.bin'),
      inflate('terrain/floors.bin'),
      readPlanes('terrain/soil_a.webp', 1, 3),
      readPlanes('terrain/soil_b.webp', 1, 3),
      readPlanes('terrain/soil_c.webp', 1, 3)
    ])
    return new Ground(layout, decodeHeights(bytes, layout.samples, layout.height.min, layout.height.max), layers, floors)
  }

  constructor(layout: Layout, heights: Float32Array, layers: Pixels[], floors: Uint8Array | null = null) {
    this.layout = layout
    this.samples = layout.samples
    this.size = layout.size
    this.heights = heights
    this.visual = heights.slice()
    this.layers = layers
    this.#water = new Float32Array(this.#cells ** 2).fill(DRY)
    this.#roads = new Uint8Array(this.#cells ** 2)
    this.#river = riverLevel(layout)
    this.#sink(floors)
    this.#trim()
    this.#freeze()
    this.#flood()
    this.#pave()
  }

  #along(road: Layout['roads'][string], reach: number, shift: number, visit: (x: number, z: number, gap: number) => void) {
    const n = this.samples
    const half = this.size / 2 - shift
    const first = (v: number) => Math.max(0, Math.floor(v + half - reach))
    const last = (v: number) => Math.min(n - 1 - Math.ceil(shift), Math.floor(v + half + reach))
    for (let k = 1; k < road.points.length; k++) {
      const [ax, ay, az] = road.points[k - 1]
      const [bx, , bz] = road.points[k]
      const ex = bx - ax
      const ez = bz - az
      const length = ex * ex + ez * ez || 1
      for (let z = first(Math.min(az, bz)); z <= last(Math.max(az, bz)); z++) {
        for (let x = first(Math.min(ax, bx)); x <= last(Math.max(ax, bx)); x++) {
          if (Math.abs(this.heights[z * n + x] - ay) > 1.2) continue
          const px = x - half - ax
          const pz = z - half - az
          const t = Math.min(1, Math.max(0, (px * ex + pz * ez) / length))
          const gap = Math.hypot(px - ex * t, pz - ez * t)
          if (gap < reach) visit(x, z, gap)
        }
      }
    }
  }

  #trim() {
    const lawn = this.layers[LAWN]
    if (lawn?.width !== this.size) return
    for (const road of Object.values(this.layout.roads)) {
      if (road.surface !== 'asphalt') continue
      this.#along(road, road.width / 2 + VERGE, 0.5, (x, z) => {
        lawn.data[(z * lawn.width + x) * 4 + LAWN] = 0
      })
    }
  }

  #sink(floors: Uint8Array | null) {
    const n = this.samples
    const half = this.size / 2
    const depth = new Float32Array(n * n)
    const press = (x: number, z: number, amount: number) => {
      const at = z * n + x
      if (amount > depth[at]) depth[at] = amount
    }
    for (const road of Object.values(this.layout.roads)) {
      if (road.surface !== 'asphalt') continue
      const reach = road.width / 2
      this.#along(road, reach, 0, (x, z, gap) => press(x, z, Math.min(1, (reach - gap) / 0.7) * SINK))
    }
    const plaza = this.layout.pads.find((pad) => pad.name === 'lucas')
    if (plaza) {
      const reach = plaza.radius - 3
      for (let z = Math.floor(plaza.z + half - reach); z <= plaza.z + half + reach; z++) {
        for (let x = Math.floor(plaza.x + half - reach); x <= plaza.x + half + reach; x++) {
          const distance = Math.hypot(x - half - plaza.x, z - half - plaza.z)
          if (distance < reach) press(x, z, SINK * 1.6)
        }
      }
    }
    if (floors) for (let i = 0; i < depth.length; i++) if (floors[i >> 3] & (1 << (i & 7))) depth[i] = Math.max(depth[i], SINK)
    for (let i = 0; i < depth.length; i++) this.visual[i] -= depth[i]
  }

  #freeze() {
    const { x, z, rx, rz, level } = this.layout.lake
    const half = this.size / 2
    for (let j = Math.floor(z - rz + half); j <= z + rz + half; j++) {
      for (let i = Math.floor(x - rx + half); i <= x + rx + half; i++) {
        const reach = Math.hypot((i - half - x) / rx, (j - half - z) / rz)
        const at = j * this.samples + i
        if (reach < 1.02) this.heights[at] = Math.max(this.heights[at], level)
      }
    }
  }

  #stamp(x: number, z: number, radius: number, write: (index: number) => void) {
    const cell = this.size / this.#cells
    const half = this.size / 2
    const x0 = Math.max(0, Math.floor((x - radius + half) / cell))
    const x1 = Math.min(this.#cells - 1, Math.ceil((x + radius + half) / cell))
    const z0 = Math.max(0, Math.floor((z - radius + half) / cell))
    const z1 = Math.min(this.#cells - 1, Math.ceil((z + radius + half) / cell))
    for (let j = z0; j <= z1; j++) {
      for (let i = x0; i <= x1; i++) {
        const dx = (i + 0.5) * cell - half - x
        const dz = (j + 0.5) * cell - half - z
        if (dx * dx + dz * dz <= radius * radius) write(j * this.#cells + i)
      }
    }
  }

  #flood() {
    for (const [x, y, z, width] of this.layout.river) {
      if (y <= 0.05) continue
      this.#stamp(x, z, width + 1.6, (at) => {
        this.#water[at] = Math.max(this.#water[at], y)
      })
    }
  }

  #pave() {
    for (const road of Object.values(this.layout.roads)) {
      const code = road.surface === 'asphalt' ? 1 : 2
      for (const [x, , z] of road.points) {
        this.#stamp(x, z, road.width / 2 + 0.2, (at) => {
          if (this.#roads[at] !== 1) this.#roads[at] = code
        })
      }
    }
  }

  #cell(x: number, z: number) {
    const cell = this.size / this.#cells
    const i = Math.floor((x + this.size / 2) / cell)
    const j = Math.floor((z + this.size / 2) / cell)
    return i < 0 || j < 0 || i >= this.#cells || j >= this.#cells ? -1 : j * this.#cells + i
  }

  height(x: number, z: number) {
    const n = this.samples
    const px = x + this.size / 2
    const pz = z + this.size / 2
    if (px < 0 || pz < 0 || px >= n - 1 || pz >= n - 1) return this.layout.height.min
    const ix = Math.floor(px)
    const iz = Math.floor(pz)
    const fx = px - ix
    const fz = pz - iz
    const at = iz * n + ix
    const h = this.heights
    return (h[at] * (1 - fx) + h[at + 1] * fx) * (1 - fz) + (h[at + n] * (1 - fx) + h[at + n + 1] * fx) * fz
  }

  normal(x: number, z: number, out = new Vector3()) {
    const dx = this.height(x + 0.6, z) - this.height(x - 0.6, z)
    const dz = this.height(x, z + 0.6) - this.height(x, z - 0.6)
    return out.set(-dx, 1.2, -dz).normalize()
  }

  water(x: number, z: number) {
    const at = this.#cell(x, z)
    if (at < 0) return this.layout.sea
    if (this.#water[at] > DRY) return this.#river(x, z)
    return this.height(x, z) < this.layout.sea + 0.35 ? this.layout.sea : DRY
  }

  surface(x: number, z: number): Surface {
    const { lake } = this.layout
    if (Math.hypot((x - lake.x) / lake.rx, (z - lake.z) / lake.rz) < 0.96) return 'ice'
    const at = this.#cell(x, z)
    if (at >= 0 && this.#roads[at] === 1) return this.snow(x, z) > 0.6 ? 'snow' : 'asphalt'
    if (at >= 0 && this.#roads[at] === 2) return 'dirt'
    const image = this.layers[0]
    const i = Math.min(image.width - 1, Math.max(0, Math.floor((x / this.size + 0.5) * image.width)))
    const j = Math.min(image.height - 1, Math.max(0, Math.floor((z / this.size + 0.5) * image.height)))
    const pixel = (j * image.width + i) * 4
    let best = 0
    let weight = -1
    for (let layer = 0; layer < 8; layer++) {
      const value = this.layers[Math.floor(layer / 3)].data[pixel + (layer % 3)]
      if (value > weight) {
        weight = value
        best = layer
      }
    }
    return LAYER_SURFACE[best]
  }

  snow(x: number, z: number) {
    const image = this.layers[1]
    const i = Math.min(image.width - 1, Math.max(0, Math.floor((x / this.size + 0.5) * image.width)))
    const j = Math.min(image.height - 1, Math.max(0, Math.floor((z / this.size + 0.5) * image.height)))
    return image.data[(j * image.width + i) * 4] / 255
  }

  grass(x: number, z: number) {
    const image = this.layers[2]
    const i = Math.min(image.width - 1, Math.max(0, Math.floor((x / this.size + 0.5) * image.width)))
    const j = Math.min(image.height - 1, Math.max(0, Math.floor((z / this.size + 0.5) * image.height)))
    return image.data[(j * image.width + i) * 4 + 2] / 255
  }
}
