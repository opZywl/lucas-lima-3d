import { DataTexture, NearestFilter, RGBAIntegerFormat, UnsignedIntType } from 'three/webgpu'
import type { Folk, FolkLevel } from './folk.ts'

export const CHUNK = 32
export const WIDE = 512
export const REGION = { none: 0, torso: 1, sleeve: 2, glow: 3, head: 4 } as const
const INFLUENCES = [4, 3, 2]

export interface Cut {
  threads: Uint32Array
  seams: Uint32Array
  chunks: Uint32Array[]
  triangles: Uint32Array[]
}

const regionOf = (part: string, zone: string) => {
  if (zone === 'plain') return REGION.glow
  if (part === 'head') return REGION.head
  if (zone !== 'top') return REGION.none
  return part.startsWith('torso:') ? REGION.torso : part.startsWith('arm:') ? REGION.sleeve : REGION.none
}

const left4 = new Int16Array(4)
const order = new Uint8Array(4)

const tie = ({ joints, weights }: FolkLevel, i: number, keep: number, out: Uint32Array) => {
  const o = i * 4
  let total = 0
  for (let k = 0; k < 4; k++) left4[k] = weights[o + k]
  for (let n = 0; n < keep; n++) {
    let best = 0
    for (let k = 1; k < 4; k++) if (left4[k] > left4[best]) best = k
    order[n] = best
    total += Math.max(0, left4[best])
    left4[best] = -1
  }
  let ids = joints[o + order[0]]
  let shares = 0
  let left = 255
  for (let n = 1; n < keep; n++) {
    const w = Math.round((weights[o + order[n]] / (total || 1)) * 255)
    left -= w
    ids |= joints[o + order[n]] << (n * 8)
    shares |= w << (n * 8)
  }
  out[0] = ids >>> 0
  out[1] = (shares | left) >>> 0
}

type Rest = () => Promise<void> | null
const BATCH = 1024

export async function cutFolk(folk: Folk, rest: Rest = () => null): Promise<Cut> {
  const { parts, zones, triangles: counted } = folk.meta
  const vertices = folk.levels.reduce((sum, level) => sum + level.count, 0)
  const threads = new Uint32Array(Math.ceil((vertices * 2) / WIDE) * WIDE * 4)
  const boxes = folk.levels.reduce((sum, _, n) => sum + counted.reduce((all, list) => all + Math.ceil(list[n] / CHUNK), 0), 0)
  const seams = new Uint32Array(Math.ceil((boxes * CHUNK) / WIDE) * WIDE * 4)
  const regions = parts.map((part) => zones.map((zone) => regionOf(part, zone)))
  const chunks: Uint32Array[] = []
  const triangles: Uint32Array[] = []
  const pair = new Uint32Array(2)
  let first = 0
  let box = 0
  for (let n = 0; n < folk.levels.length; n++) {
    const data = folk.levels[n]
    const { packed, normal, color, uv, info, index } = data
    for (let i = 0; i < data.count; i++) {
      if (i % BATCH === 0) await rest()
      const o = (first + i) * 8
      const zone = info[i * 4 + 1]
      threads[o] = ((packed[i * 4] + 32768) | ((packed[i * 4 + 1] + 32768) << 16)) >>> 0
      threads[o + 1] = ((packed[i * 4 + 2] + 32768) | (zone << 16) | (regions[info[i * 4]][zone] << 24)) >>> 0
      threads[o + 2] = ((normal[i * 4] + 128) | ((normal[i * 4 + 1] + 128) << 8) | ((normal[i * 4 + 2] + 128) << 16) | (info[i * 4 + 2] << 24)) >>> 0
      threads[o + 3] = (color[i * 4] | (color[i * 4 + 1] << 8) | (color[i * 4 + 2] << 16) | (color[i * 4 + 3] << 24)) >>> 0
      tie(data, i, INFLUENCES[n], pair)
      threads[o + 4] = pair[0]
      threads[o + 5] = pair[1]
      threads[o + 6] = (uv[i * 2] | (uv[i * 2 + 1] << 16)) >>> 0
    }
    const counts = Uint32Array.from(counted, (list) => list[n])
    const at = new Uint32Array(parts.length * 2)
    const filled = new Uint32Array(parts.length)
    for (let part = 0; part < parts.length; part++) {
      at[part * 2] = box
      box += at[part * 2 + 1] = Math.ceil(counts[part] / CHUNK)
    }
    for (let t = 0; t < index.length; t += 3) {
      if (t % (BATCH * 3) === 0) await rest()
      const part = info[index[t] * 4]
      const o = (at[part * 2] * CHUNK + filled[part]++) * 4
      seams[o] = first + index[t]
      seams[o + 1] = first + index[t + 1]
      seams[o + 2] = first + index[t + 2]
    }
    chunks.push(at)
    triangles.push(counts)
    first += data.count
  }
  return { threads, seams, chunks, triangles }
}

export const weave = (data: Uint32Array) => {
  const texture = new DataTexture(data as any, WIDE, data.length / 4 / WIDE, RGBAIntegerFormat, UnsignedIntType)
  texture.minFilter = texture.magFilter = NearestFilter
  texture.generateMipmaps = false
  texture.needsUpdate = true
  return texture
}
