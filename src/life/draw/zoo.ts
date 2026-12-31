import type { DataTexture } from 'three/webgpu'
import type { Assets } from '../../core/assets.ts'
import { rest } from '../../core/rest.ts'
import { WIDE, weave } from '../../people/draw/tailor.ts'
import type { RigData, SpeciesId } from '../types.ts'

export const PARTS = ['body', 'plain', 'crown'] as const
export type Part = (typeof PARTS)[number]
export type Run = [first: number, count: number]

export interface Beast extends RigData {
  parts: Record<Part, [near: Run, far: Run]>
}

export interface ZooMeta<Id extends string = SpeciesId> {
  unit: number
  shut: number
  zones: string[]
  vertices: number
  triangles: number
  species: Record<Id, Beast>
}

export interface Zoo<Id extends string = SpeciesId> {
  meta: ZooMeta<Id>
  threads: DataTexture
  seams: DataTexture
}

const room = (count: number) => Math.ceil(count / WIDE) * WIDE * 4

export async function openZoo<Id extends string = SpeciesId>(assets: Assets, pack = 'zoo', shelf = 'life'): Promise<Zoo<Id>> {
  const [meta, bytes] = await Promise.all([assets.json<ZooMeta<Id>>(`${shelf}/${pack}.json`), assets.binary(`${shelf}/${pack}.bin`)])
  await rest()
  const threads = new Uint32Array(room(meta.vertices))
  threads.set(new Uint32Array(bytes, 0, meta.vertices * 4))
  const corners = new Uint16Array(bytes, meta.vertices * 16, meta.triangles * 3)
  const seams = new Uint32Array(room(meta.triangles))
  for (let i = 0, o = 0; i < corners.length; o++) {
    seams[o++] = corners[i++]
    seams[o++] = corners[i++]
    seams[o++] = corners[i++]
    if (i % 12288 === 0) await rest()
  }
  return { meta, threads: weave(threads), seams: weave(seams) }
}
