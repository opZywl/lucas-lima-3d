import type { Assets } from '../../core/assets.ts'
import { rest } from '../../core/rest.ts'
import type { Beast, Run, Zoo, ZooMeta } from '../../life/draw/zoo.ts'
import { CHUNK, WIDE, weave } from '../../people/draw/tailor.ts'
import type { Kin } from './coats.ts'

type Shelf = Pick<Assets, 'json' | 'binary'>
type Meta = ZooMeta<Kin>

const FLOCK = 'life/sky'
const DRAGONS = 'sky/zoo'
const WORDS = 4
const BATCH = 16384
const room = (count: number) => Math.ceil(count / WIDE) * WIDE * WORDS

export async function inflate(bytes: ArrayBuffer): Promise<Uint8Array> {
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
    if (i % BATCH === BATCH - 1) await rest()
  }
  return from + count * wide
}

async function unpack(raw: Uint8Array, { vertices, triangles }: Meta, threads: Uint32Array, seams: Uint32Array, vertex: number, triangle: number) {
  const base = vertex * WORDS
  const word = (at: number, shift: number) => (i: number, value: number) => {
    threads[base + i * WORDS + at] |= value << shift
  }
  let at = 0
  for (const [slot, shift] of [[0, 0], [0, 16], [1, 0]]) at = await unfold(raw, at, vertices, 2, word(slot, shift))
  for (const [slot, shift] of [[2, 0], [2, 8], [1, 16], [1, 24], [2, 16], [2, 24], [3, 0], [3, 8], [3, 16], [3, 24]]) at = await unfold(raw, at, vertices, 1, word(slot, shift))
  await unfold(raw, at, triangles * 3, 3, (i, value) => {
    seams[(triangle + Math.floor(i / 3)) * WORDS + (i % 3)] = value + vertex
  })
}

const shifted = (beast: Beast, by: number): Beast => ({
  ...beast,
  parts: Object.fromEntries(Object.entries(beast.parts).map(([part, runs]) => [part, runs.map(([first, count]) => [first + by, count])])) as unknown as Record<'body' | 'plain' | 'crown', [Run, Run]>
})

export async function openFlock(assets: Shelf): Promise<Zoo<Kin>> {
  const [birds, plain, dragons, folded] = await Promise.all([assets.json<Meta>(`${FLOCK}.json`), assets.binary(`${FLOCK}.bin`), assets.json<Meta>(`${DRAGONS}.json`), assets.binary(`${DRAGONS}.bin`)])
  await rest()
  const threads = new Uint32Array(room(birds.vertices + dragons.vertices))
  const seams = new Uint32Array(room(birds.triangles + dragons.triangles))
  threads.set(new Uint32Array(plain, 0, birds.vertices * WORDS))
  const corners = new Uint16Array(plain, birds.vertices * 16, birds.triangles * 3)
  for (let i = 0, o = 0; i < corners.length; o++) {
    seams[o++] = corners[i++]
    seams[o++] = corners[i++]
    seams[o++] = corners[i++]
    if (i % 12288 === 0) await rest()
  }
  await unpack(await inflate(folded), dragons, threads, seams, birds.vertices, birds.triangles)
  const by = birds.triangles / CHUNK
  const species = { ...birds.species }
  for (const [kin, beast] of Object.entries(dragons.species) as [Kin, Beast][]) species[kin] = shifted(beast, by)
  return { meta: { ...birds, vertices: birds.vertices + dragons.vertices, triangles: birds.triangles + dragons.triangles, species }, threads: weave(threads), seams: weave(seams) }
}
