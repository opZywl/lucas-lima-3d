import * as THREE from 'three/webgpu'
import type { Biome } from '../../biomes/biome'
import { rawOf } from '../../biomes/fuse'
import type { Rest } from '../../core/rest'
import { SPECS } from '../../core/materials'
import { BRIGHT, Field, MATTERS, type Ask, type Matter, type Seat } from './field'

const MATTER: Record<string, Matter> = { wood: 'wood', stone: 'stone', asphalt: 'stone', metal: 'metal' }
const HEAVY = 24000
const BITE = 9000
const PALE = new Set(['planks_white', 'paint_white', 'matte_white', 'plaster_white', 'plaster_warm', 'cloth_white', 'canvas', 'planks_yellow', 'paint_yellow', 'snow_fresh', 'snow_packed'])

const box = new THREE.Box3()
const whole = new THREE.Box3()
const inverse = new THREE.Matrix4()
const place = new THREE.Matrix4()
const world = new Float32Array(9)
const shades = new Float32Array(12)

interface Reach {
  geometry: THREE.BufferGeometry
  matrix: THREE.Matrix4
  start?: number
  count?: number
  matter: number | ((vertex: number) => number)
}

const BAKED = 256

function scan({ geometry, matrix, start = 0, count: many, matter }: Reach, fields: Field[]) {
  const position = rawOf(geometry.attributes.position as THREE.BufferAttribute)
  const paint = geometry.attributes.color ? rawOf(geometry.attributes.color as THREE.BufferAttribute) : null
  const fourth = geometry.attributes.color?.itemSize === 4
  const index = geometry.index?.array
  const end = start + (many ?? (index ? index.length : geometry.attributes.position.count))
  const { array, stride, offset, unit } = position
  place.copy(matrix).multiply(inverse.makeScale(unit, unit, unit))
  inverse.copy(place).invert()
  const m = place.elements
  const bounds = fields.map((field) => {
    box.min.fromArray(field.low)
    box.max.fromArray(field.high)
    return box.applyMatrix4(inverse).clone()
  })
  whole.makeEmpty()
  for (const each of bounds) whole.union(each)
  const { min, max } = whole
  for (let i = start; i + 2 < end; i += 3) {
    const a = (index ? index[i] : i) * stride + offset
    const b = (index ? index[i + 1] : i + 1) * stride + offset
    const c = (index ? index[i + 2] : i + 2) * stride + offset
    const ax = array[a]
    const bx = array[b]
    const cx = array[c]
    if ((ax < min.x && bx < min.x && cx < min.x) || (ax > max.x && bx > max.x && cx > max.x)) continue
    const az = array[a + 2]
    const bz = array[b + 2]
    const cz = array[c + 2]
    if ((az < min.z && bz < min.z && cz < min.z) || (az > max.z && bz > max.z && cz > max.z)) continue
    const ay = array[a + 1]
    const by = array[b + 1]
    const cy = array[c + 1]
    if ((ay < min.y && by < min.y && cy < min.y) || (ay > max.y && by > max.y && cy > max.y)) continue
    let ready = false
    for (let k = 0; k < fields.length; k++) {
      const { min: low, max: high } = bounds[k]
      if ((ax < low.x && bx < low.x && cx < low.x) || (ax > high.x && bx > high.x && cx > high.x)) continue
      if ((az < low.z && bz < low.z && cz < low.z) || (az > high.z && bz > high.z && cz > high.z)) continue
      if ((ay < low.y && by < low.y && cy < low.y) || (ay > high.y && by > high.y && cy > high.y)) continue
      if (!ready) {
        ready = true
        for (let j = 0; j < 3; j++) {
          const x = j === 0 ? ax : j === 1 ? bx : cx
          const y = j === 0 ? ay : j === 1 ? by : cy
          const z = j === 0 ? az : j === 1 ? bz : cz
          world[j * 3] = m[0] * x + m[4] * y + m[8] * z + m[12]
          world[j * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]
          world[j * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]
          if (!paint) continue
          const from = (index ? index[i + j] : i + j) * paint.stride + paint.offset
          for (let k = 0; k < 3; k++) shades[j * 4 + k] = paint.array[from + k] * paint.unit
          shades[j * 4 + 3] = fourth ? paint.array[from + 3] * paint.unit : 1
        }
      }
      const code = typeof matter === 'number' ? matter : matter(index ? index[i] : i)
      fields[k].add(world, paint ? shades : null, code & 255, code >= BAKED)
    }
  }
}

const matterOf = (name: string) => MATTERS.indexOf(MATTER[SPECS[name]?.surface ?? ''] ?? 'plain') + (PALE.has(name) ? BRIGHT : 0)
const solid = (name: string) => SPECS[name]?.kind !== 'glass'

function near(bounds: THREE.Sphere, fields: Field[]) {
  return fields.filter((field) => {
    box.min.fromArray(field.low)
    box.max.fromArray(field.high)
    return box.intersectsSphere(bounds)
  })
}

export async function survey(biome: Biome, names: string[], asks: Ask[], rest: Rest): Promise<Seat[]> {
  const fields = asks.map((ask) => new Field(ask))
  if (!fields.length) return []
  const kinds = names.map(matterOf)
  const clear = new Set(names.flatMap((name, row) => (solid(name) ? [] : [row])))
  const sphere = new THREE.Sphere()
  const pose = new THREE.Matrix4()
  for (const batch of biome.batches) {
    if ((batch.material as THREE.Material).transparent) continue
    const { geometry, shapes, seats, matrices } = batch
    const codes = (geometry.attributes.matter as THREE.BufferAttribute).array
    const matter = (vertex: number) => {
      const at = vertex * 4
      const row = codes[at] + codes[at + 1] * 256
      return clear.has(row) ? 0 : kinds[row] + (codes[at + 2] ? BAKED : 0)
    }
    for (let i = 0; i < seats.length; i++) {
      const { start, count } = shapes[seats[i].shape]
      const touched = near(batch.sphereAt(i, sphere), fields)
      const last = touched.length && !(seats[i].reach && count > HEAVY * 3) ? start + count : start
      for (let from = start; from < last; from += BITE) {
        scan({ geometry, matrix: pose.fromArray(matrices, i * 16), start: from, count: Math.min(BITE, last - from), matter }, touched)
        const pause = rest()
        if (pause) await pause
      }
      if (i % 64) continue
      const pause = rest()
      if (pause) await pause
    }
  }
  const seated: Seat[] = []
  for (const field of fields) {
    seated.push(field.settle())
    const pause = rest()
    if (pause) await pause
  }
  return seated
}

export function surveyPieces(pieces: { geometry: THREE.BufferGeometry; name: string }[], asks: Ask[]): Seat[] {
  const fields = asks.map((ask) => new Field(ask))
  const matrix = new THREE.Matrix4()
  for (const { geometry, name } of pieces) if (solid(name)) scan({ geometry, matrix, matter: matterOf(name) }, fields)
  return fields.map((field) => field.settle())
}
