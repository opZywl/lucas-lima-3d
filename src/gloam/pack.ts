import type { Assets } from '../core/assets.ts'
import { rest } from '../core/rest.ts'
import { inflate } from '../wings/draw/packs.ts'

export type BoneRow = [name: string, parent: number, x: number, y: number, z: number]
export type Actor = 'dog' | 'wolf' | 'keeper'

export interface Cast {
  levels: [vertices: number, triangles: number][]
  unit: number
  bones: BoneRow[]
  box: number[]
  frames: Record<string, number[]>
  tips: Record<string, number[]>
}

export interface Hide {
  position: Float32Array<ArrayBuffer>
  normal: Float32Array<ArrayBuffer>
  color: Float32Array<ArrayBuffer>
  tie: Float32Array<ArrayBuffer>
  lit: Float32Array<ArrayBuffer>
  index: Uint16Array<ArrayBuffer>
  cuts: [first: number, count: number][]
}

export type Troupe = Partial<Record<Actor, { cast: Cast; hide: Hide }>>
export type Shelf = Pick<Assets, 'json' | 'binary'>

const linear = Float32Array.from({ length: 256 }, (_, i) => (i <= 10 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4))

function plane(raw: Uint8Array, from: number, count: number, wide: 1 | 2, out: Int32Array) {
  const mask = wide === 1 ? 255 : 65535
  let value = 0
  for (let i = 0; i < count; i++) {
    const zig = wide === 1 ? raw[from + i] : raw[from + i] | (raw[from + count + i] << 8)
    value = (value + (zig & 1 ? -(zig >>> 1) - 1 : zig >>> 1)) & mask
    out[i] = value
  }
  return from + count * wide
}

export async function openTroupe(assets: Shelf): Promise<Troupe> {
  const [{ beasts }, folded] = await Promise.all([assets.json<{ beasts: Record<string, Cast> }>('gloam/gloam.json'), assets.binary('gloam/gloam.bin')])
  await rest()
  const raw = await inflate(folded)
  const out: Troupe = {}
  let at = 0
  for (const [name, cast] of Object.entries(beasts)) {
    const vertices = cast.levels.reduce((sum, [count]) => sum + count, 0)
    const corners = cast.levels.reduce((sum, [, count]) => sum + count * 3, 0)
    const hide: Hide = { position: new Float32Array(vertices * 3), normal: new Float32Array(vertices * 3), color: new Float32Array(vertices * 4), tie: new Float32Array(vertices * 4), lit: new Float32Array(vertices * 2), index: new Uint16Array(corners), cuts: [] }
    const line = new Int32Array(Math.max(...cast.levels.map(([a, b]) => Math.max(a, b * 3))))
    let first = 0
    let corner = 0
    for (const [count, triangles] of cast.levels) {
      const spread = (wide: 1 | 2, take: (i: number, value: number) => void) => {
        at = plane(raw, at, count, wide, line)
        for (let i = 0; i < count; i++) take(first + i, line[i])
      }
      for (let k = 0; k < 3; k++) spread(2, (i, v) => (hide.position[i * 3 + k] = (v - 32768) / cast.unit))
      spread(1, (i, v) => (hide.normal[i * 3] = v / 127.5 - 1))
      spread(1, (i, v) => (hide.normal[i * 3 + 2] = v / 127.5 - 1))
      for (let k = 0; k < 2; k++) spread(1, (i, v) => (hide.tie[i * 4 + k] = v))
      spread(1, (i, v) => (hide.tie[i * 4 + 2] = v / 255))
      for (let k = 0; k < 3; k++) spread(1, (i, v) => (hide.color[i * 4 + k] = linear[v]))
      spread(1, (i, v) => (hide.color[i * 4 + 3] = v / 255))
      spread(1, (i, v) => (hide.lit[i * 2] = v / 128))
      spread(1, (i, v) => {
        hide.lit[i * 2 + 1] = (v >> 3) / 31
        hide.tie[i * 4 + 3] = v & 7
      })
      at = plane(raw, at, triangles * 3, 2, line)
      for (let i = 0; i < triangles * 3; i++) hide.index[corner + i] = line[i] + first
      hide.cuts.push([corner, triangles * 3])
      first += count
      corner += triangles * 3
      await rest()
    }
    const { normal } = hide
    for (let i = 0; i < vertices * 3; i += 3) {
      const x = normal[i]
      const z = normal[i + 2]
      const y = 1 - Math.abs(x) - Math.abs(z)
      const fold = Math.max(0, -y)
      const fx = x - Math.sign(x) * fold
      const fz = z - Math.sign(z) * fold
      const size = Math.hypot(fx, y, fz) || 1
      normal[i] = fx / size
      normal[i + 1] = y / size
      normal[i + 2] = fz / size
    }
    out[name as Actor] = { cast, hide }
    await rest()
  }
  return out
}
