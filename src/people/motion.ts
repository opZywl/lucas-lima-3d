import { ClampToEdgeWrapping, DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three/webgpu'
import type { Assets } from '../core/assets.ts'
import type { RigId } from './types.ts'

export interface Clip {
  name: string
  row: number
  frames: number
  fps: number
  loop: boolean
  speed: number
  seconds: number
  seat: number
  phase: number
}

export interface Rig {
  id: RigId
  texture: DataTexture
  clips: Map<string, Clip>
  height: number
  head: [number, number, number]
}

interface ClipEntry {
  name: string
  set: 'm' | 'f'
  fps: number
  frames: number
  loop: boolean
  speed: number
  at: number
}

interface Meta {
  bones: string[]
  parents: number[]
  clips: ClipEntry[]
  rigs: Record<RigId, { place: number[]; turn: number[]; head: [number, number, number] }>
}

export const ROWS = 1024
const FREE = new Set(['run', 'cheer', 'dance', 'skate', 'startle', 'signal'])
const FLOATING = new Set(['lie', 'sitGround'])
const STEPS = new Set(['walk', 'stroll', 'brisk', 'run'])
const MARKS = 6

export const strideOf = (bones: number) => bones * 3 + 1

export class Motion {
  bones: string[]
  readonly rigs = new Map<RigId, Rig>()
  #meta: Meta
  #words: Uint16Array

  static async create(assets: Assets) {
    const [meta, raw] = await Promise.all([assets.json<Meta>('people/clips.json'), assets.binary('people/clips.bin')])
    return new Motion(meta, new Uint16Array(raw))
  }

  constructor(meta: Meta, words: Uint16Array) {
    this.#meta = meta
    this.#words = words
    this.bones = meta.bones
  }

  rig(id: RigId): Rig {
    const known = this.rigs.get(id)
    if (known) return known
    const made = this.#bake(id)
    this.rigs.set(id, made)
    return made
  }

  #bake(id: RigId): Rig {
    const { bones, parents, rigs } = this.#meta
    const count = bones.length
    const { place, turn } = rigs[id]
    const set = id === 'man' || id === 'boy' ? 'm' : 'f'
    const entries = this.#meta.clips.filter((c) => c.set === set)
    const total = entries.reduce((sum, c) => sum + c.frames, 0)
    const stride = strideOf(count)
    const columns = Math.ceil(total / ROWS)
    const width = stride * columns
    const data = new Float32Array(width * ROWS * 4)
    const hip = place[1]
    const neck = bones.indexOf('neck')
    const feet = ['L', 'R'].map((side) => ({ foot: bones.indexOf(`foot${side}`), toe: bones.indexOf(`toe${side}`) }))
    const q = new Float64Array(count * 4)
    const p = new Float64Array(count * 3)
    const clips = new Map<string, Clip>()
    let row = 0

    for (const entry of entries) {
      const lows = new Float32Array(entry.frames)
      const marks = new Float32Array(entry.frames * MARKS * 3)
      let word = entry.at / 2
      let hips = 0
      let phase = 0
      let widest = -Infinity
      for (let f = 0; f < entry.frames; f++) {
        const line = row + f
        const base = ((line % ROWS) * width + Math.floor(line / ROWS) * stride) * 4
        p[0] = (((this.#words[word] << 16) >> 16) / 16000) * hip
        p[1] = (((this.#words[word + 1] << 16) >> 16) / 16000) * hip
        p[2] = (((this.#words[word + 2] << 16) >> 16) / 16000) * hip
        hips += p[1]
        word += 3
        for (let b = 0; b < count; b++) {
          const a0 = this.#words[word]
          const a1 = this.#words[word + 1]
          const a2 = this.#words[word + 2]
          word += 3
          const big = (a0 >> 15) | ((a1 >> 15) << 1)
          const c0 = ((a0 & 32767) / 32767 - 0.5) * Math.SQRT2
          const c1 = ((a1 & 32767) / 32767 - 0.5) * Math.SQRT2
          const c2 = ((a2 & 32767) / 32767 - 0.5) * Math.SQRT2
          const o = b * 4
          q[o + ((big + 1) & 3)] = c0
          q[o + ((big + 2) & 3)] = c1
          q[o + ((big + 3) & 3)] = c2
          q[o + big] = Math.sqrt(Math.max(0, 1 - c0 * c0 - c1 * c1 - c2 * c2))
          const bx = -turn[o]
          const by = -turn[o + 1]
          const bz = -turn[o + 2]
          const bw = turn[o + 3]
          const ax = q[o]
          const ay = q[o + 1]
          const az = q[o + 2]
          const aw = q[o + 3]
          const x = ax * bw + aw * bx + ay * bz - az * by
          const y = ay * bw + aw * by + az * bx - ax * bz
          const z = az * bw + aw * bz + ax * by - ay * bx
          const w = aw * bw - ax * bx - ay * by - az * bz
          q[o] = x
          q[o + 1] = y
          q[o + 2] = z
          q[o + 3] = w
          const parent = parents[b]
          if (parent >= 0) {
            const u = parent * 4
            const dx = place[b * 3] - place[parent * 3]
            const dy = place[b * 3 + 1] - place[parent * 3 + 1]
            const dz = place[b * 3 + 2] - place[parent * 3 + 2]
            const tx = 2 * (q[u + 1] * dz - q[u + 2] * dy)
            const ty = 2 * (q[u + 2] * dx - q[u] * dz)
            const tz = 2 * (q[u] * dy - q[u + 1] * dx)
            p[b * 3] = p[parent * 3] + dx + q[u + 3] * tx + q[u + 1] * tz - q[u + 2] * ty
            p[b * 3 + 1] = p[parent * 3 + 1] + dy + q[u + 3] * ty + q[u + 2] * tx - q[u] * tz
            p[b * 3 + 2] = p[parent * 3 + 2] + dz + q[u + 3] * tz + q[u] * ty - q[u + 1] * tx
          }
          const t = base + b * 12
          data[t] = 1 - 2 * (y * y + z * z)
          data[t + 1] = 2 * (x * y - z * w)
          data[t + 2] = 2 * (x * z + y * w)
          data[t + 4] = 2 * (x * y + z * w)
          data[t + 5] = 1 - 2 * (x * x + z * z)
          data[t + 6] = 2 * (y * z - x * w)
          data[t + 8] = 2 * (x * z - y * w)
          data[t + 9] = 2 * (y * z + x * w)
          data[t + 10] = 1 - 2 * (x * x + y * y)
          for (let k = 0; k < 3; k++) {
            const r = t + k * 4
            data[r + 3] = p[b * 3 + k] - (data[r] * place[b * 3] + data[r + 1] * place[b * 3 + 1] + data[r + 2] * place[b * 3 + 2])
          }
        }
        const pivot = base + count * 12
        data[pivot] = p[neck * 3]
        data[pivot + 1] = p[neck * 3 + 1]
        data[pivot + 2] = p[neck * 3 + 2]
        let mark = f * MARKS * 3
        for (const { foot, toe } of feet) {
          const side = Math.sign(place[toe * 3])
          this.#mark(data, base, foot, place[foot * 3], place[foot * 3 + 2] + 0.045, marks, mark)
          this.#mark(data, base, foot, place[toe * 3], place[toe * 3 + 2], marks, mark + 3)
          this.#mark(data, base, toe, place[toe * 3] + side * 0.02, place[toe * 3 + 2] - 0.07, marks, mark + 6)
          mark += 9
        }
        lows[f] = Infinity
        for (let m = 0; m < MARKS; m++) lows[f] = Math.min(lows[f], marks[(f * MARKS + m) * 3 + 1])
        const split = p[feet[1].foot * 3 + 2] - p[feet[0].foot * 3 + 2]
        if (split > widest) {
          widest = split
          phase = f / entry.frames
        }
      }
      const lift = this.#ground(entry.name, lows)
      const guess = entry.speed * (hip / (set === 'm' ? rigs.man : rigs.woman).place[1])
      const { speed, shift } = this.#anchor(entry, marks, lift, guess)
      for (let f = 0; f < entry.frames; f++) {
        const line = row + f
        const base = ((line % ROWS) * width + Math.floor(line / ROWS) * stride) * 4
        for (let b = 0; b < count; b++) {
          data[base + b * 12 + 3] += shift[f * 2]
          data[base + b * 12 + 7] += lift[f]
          data[base + b * 12 + 11] += shift[f * 2 + 1]
        }
        data[base + count * 12] += shift[f * 2]
        data[base + count * 12 + 1] += lift[f]
        data[base + count * 12 + 2] += shift[f * 2 + 1]
      }
      clips.set(entry.name, { name: entry.name, row, frames: entry.frames, fps: entry.fps, loop: entry.loop, speed, seconds: (entry.loop ? entry.frames : entry.frames - 1) / entry.fps, seat: hips / entry.frames - 0.1 * (hip / 0.9), phase })
      row += entry.frames
    }

    const texture = new DataTexture(data, width, ROWS, RGBAFormat, FloatType)
    texture.minFilter = texture.magFilter = NearestFilter
    texture.wrapS = texture.wrapT = ClampToEdgeWrapping
    texture.generateMipmaps = false
    texture.needsUpdate = true
    return { id, texture, clips, height: place[bones.indexOf('head') * 3 + 1] + 0.23 * (hip / 0.9), head: rigs[id].head }
  }

  #mark(data: Float32Array, base: number, bone: number, x: number, z: number, out: Float32Array, at: number) {
    for (let k = 0; k < 3; k++) {
      const r = base + bone * 12 + k * 4
      out[at + k] = data[r] * x + data[r + 2] * z + data[r + 3]
    }
  }

  #anchor(entry: ClipEntry, marks: Float32Array, lift: Float32Array, guess: number) {
    const n = entry.frames
    const shift = new Float32Array(n * 2)
    if (!STEPS.has(entry.name)) return { speed: guess, shift }
    let pace = guess
    const step = new Float32Array(n * 2)
    for (let pass = 0; pass < 3; pass++) {
      const held = new Uint8Array(n)
      let sum = 0
      let hits = 0
      for (let f = 0; f < n; f++) {
        const next = (f + 1) % n
        let best = pace * 0.5
        for (let m = 0; m < MARKS; m++) {
          const a = (f * MARKS + m) * 3
          const b = (next * MARKS + m) * 3
          const height = Math.max(marks[a + 1] + lift[f], marks[b + 1] + lift[next])
          const dx = (marks[b] - marks[a]) * entry.fps
          const dz = (marks[b + 2] - marks[a + 2]) * entry.fps
          const cost = Math.abs(dz - pace) + Math.abs(dx) + Math.max(0, height) * 8
          if (height > 0.045 || cost > best) continue
          best = cost
          held[f] = 1
          step[f * 2] = dx
          step[f * 2 + 1] = dz
        }
        if (!held[f]) continue
        sum += step[f * 2 + 1]
        hits++
      }
      if (hits) pace = sum / hits
      for (let f = 0; f < n; f++) if (!held[f]) {
        step[f * 2] = 0
        step[f * 2 + 1] = pace
      }
    }
    for (let f = 0; f < n; f++) {
      step[f * 2] = Math.min(0.12, Math.max(-0.12, step[f * 2] / pace)) * pace
      step[f * 2 + 1] = Math.min(1.22, Math.max(0.78, step[f * 2 + 1] / pace)) * pace
    }
    for (let pass = 0; pass < 4; pass++) {
      const old = step.slice()
      for (let i = 0; i < n * 2; i++) step[i] = (old[(i + n * 2 - 2) % (n * 2)] + 2 * old[i] + old[(i + 2) % (n * 2)]) / 4
    }
    let mx = 0
    let mz = 0
    for (let f = 0; f < n; f++) {
      mx += step[f * 2] / n
      mz += step[f * 2 + 1] / n
    }
    let x = 0
    let z = 0
    let cx = 0
    let cz = 0
    for (let f = 0; f < n; f++) {
      shift[f * 2] = x
      shift[f * 2 + 1] = z
      cx += x / n
      cz += z / n
      x += (mx - step[f * 2]) / entry.fps
      z += (mz - step[f * 2 + 1]) / entry.fps
    }
    for (let f = 0; f < n; f++) {
      shift[f * 2] -= cx
      shift[f * 2 + 1] -= cz
    }
    return { speed: mz, shift }
  }

  #ground(name: string, lows: Float32Array) {
    const lift = new Float32Array(lows.length)
    if (FLOATING.has(name)) return lift
    if (FREE.has(name)) return lift.fill(-Math.min(...lows))
    const reach = 2
    for (let f = 0; f < lows.length; f++) {
      let sum = 0
      for (let k = -reach; k <= reach; k++) sum += lows[(f + k + lows.length) % lows.length]
      lift[f] = -sum / (reach * 2 + 1)
    }
    return lift
  }

  dispose() {
    for (const rig of this.rigs.values()) rig.texture.dispose()
    this.rigs.clear()
  }
}
