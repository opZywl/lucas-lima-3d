import { inflate } from '../wings/draw/packs.ts'
import type { BoneRow } from './bones.ts'

interface Head {
  span: number
  bones: BoneRow[]
  levels: { vertices: number; indices: number }[]
  fold?: number[][]
  quills?: number[][]
  signs?: string
}

export interface Level {
  vertices: number
  position: Int16Array
  normal: Int8Array
  skin: Uint8Array
  dye: Uint8Array
  coat: Uint8Array
  index: Uint16Array
}

export interface Pack {
  span: number
  bones: BoneRow[]
  levels: Level[]
  fold: number[][]
  quills: number[][]
  signs: string
}

export async function openPack(bytes: ArrayBuffer): Promise<Pack> {
  const raw = await inflate(bytes)
  const long = new DataView(raw.buffer, raw.byteOffset).getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + long))) as Head
  let at = 4 + long
  const take = (count: number) => {
    const part = raw.slice(at, at + count)
    at += count + ((4 - (count % 4)) % 4)
    return part.buffer
  }
  const levels = head.levels.map(({ vertices, indices }) => ({
    vertices,
    position: new Int16Array(take(vertices * 8)),
    normal: new Int8Array(take(vertices * 4)),
    skin: new Uint8Array(take(vertices * 4)),
    dye: new Uint8Array(take(vertices * 4)),
    coat: new Uint8Array(take(vertices * 4)),
    index: new Uint16Array(take(indices * 2))
  }))
  return { span: head.span, bones: head.bones, levels, fold: head.fold ?? [], quills: head.quills ?? [], signs: head.signs ?? '' }
}
