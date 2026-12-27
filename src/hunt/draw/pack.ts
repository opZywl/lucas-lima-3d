import type { DataTexture } from 'three/webgpu'
import type { Assets } from '../../core/assets.ts'
import { rest } from '../../core/rest.ts'
import { CHUNK, WIDE, weave } from '../../people/draw/tailor.ts'

export { CHUNK, WIDE }
export type Run = readonly [first: number, count: number]
export type Bone = readonly [name: string, parent: number, x: number, y: number, z: number]
export type Mark = readonly [x: number, y: number, z: number, yaw: number]

export interface Solid {
  readonly at?: readonly number[]
  readonly half?: readonly number[]
  readonly turn?: readonly number[]
  readonly points?: readonly number[]
  readonly surface: string
}

export interface Model {
  readonly bones: readonly Bone[]
  readonly parts: Readonly<Record<string, readonly Run[]>>
  readonly marks: Readonly<Record<string, Mark>>
  readonly solids: readonly Solid[]
  readonly box: readonly number[]
}

export interface PackMeta {
  readonly unit: number
  readonly belly: number
  readonly vertices: number
  readonly triangles: number
  readonly kinds: Readonly<Record<string, Model>>
}

export interface Pack {
  readonly meta: PackMeta
  readonly threads: Uint32Array
  readonly seams: Uint32Array
  readonly woven: { threads: DataTexture; seams: DataTexture }
}

type Shelf = Pick<Assets, 'json' | 'binary'>

const WORDS = 4
const BATCH = 8192
const PLANES: readonly (readonly [word: number, shift: number, wide: number])[] = [
  [0, 0, 2],
  [0, 16, 2],
  [1, 0, 2],
  [2, 0, 1],
  [2, 8, 1],
  [2, 16, 1],
  [2, 24, 1],
  [1, 16, 1],
  [1, 24, 1],
  [3, 0, 1],
  [3, 8, 1],
  [3, 16, 1],
  [3, 24, 1]
]
const room = (count: number) => Math.ceil(count / WIDE) * WIDE * WORDS

async function inflate(bytes: ArrayBuffer): Promise<Uint8Array> {
  const raw = new Uint8Array(bytes)
  if (raw[0] !== 0x1f || raw[1] !== 0x8b) return raw
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

async function unfold(raw: Uint8Array, from: number, count: number, wide: number, take: (i: number, value: number) => void) {
  const mask = 2 ** (8 * wide) - 1
  let value = 0
  for (let i = 0; i < count; i++) {
    let zig = 0
    for (let k = 0; k < wide; k++) zig |= raw[from + k * count + i] << (8 * k)
    value = (value + (zig & 1 ? -(zig >>> 1) - 1 : zig >>> 1)) & mask
    take(i, value)
    if (i % BATCH === BATCH - 1) {
      const pause = rest()
      if (pause) await pause
    }
  }
  return from + count * wide
}

export async function openPack(assets: Shelf, name = 'hunt/fleet'): Promise<Pack> {
  const [meta, folded] = await Promise.all([assets.json<PackMeta>(`${name}.json`), assets.binary(`${name}.bin`)])
  const raw = await inflate(folded)
  const threads = new Uint32Array(room(meta.vertices))
  const seams = new Uint32Array(room(meta.triangles))
  let at = 0
  for (const [word, shift, wide] of PLANES) {
    at = await unfold(raw, at, meta.vertices, wide, (i, value) => {
      threads[i * WORDS + word] |= value << shift
    })
  }
  await unfold(raw, at, meta.triangles * 3, 3, (i, value) => {
    seams[Math.floor(i / 3) * WORDS + (i % 3)] = value
  })
  return { meta, threads, seams, woven: { threads: weave(threads), seams: weave(seams) } }
}
