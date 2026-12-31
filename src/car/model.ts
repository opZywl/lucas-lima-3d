import * as THREE from 'three/webgpu'
import type { BiomeId } from '../types.ts'
import { BANNER, CORNERS, FLAG, WHIP, ZONE, boneOf, lampOf } from './bones.ts'
import { LOADS } from './load.ts'
import { CLOTH, ROD } from './sway.ts'

type PartLine = [name: string, ink: number, bone: string]

interface Sheet {
  parts: PartLine[]
  inks: string[]
  places: { spare: number[]; spareSize: number[]; [name: string]: unknown }
}

interface Chunk {
  name: string
  ink: number
  bone: string
  position: Float32Array
  normal: Float32Array
  shade: Uint8Array
  index: Uint32Array
}

type Corners = Uint16Array | Uint32Array

export interface Level {
  body: THREE.BufferGeometry
  glass: THREE.BufferGeometry
  bare: number
  loads: Map<BiomeId, Corners>
}

export interface Model {
  inks: string[]
  near: Level
  far: Level
  pick(name: string): Chunk | undefined
}

type Blend = (x: number, y: number, z: number, out: { from: number; to: number; share: number }) => void

interface Laying {
  bone?: number
  move?: THREE.Matrix4
  blend?: Blend
}

const HALF = new THREE.Matrix4().makeRotationY(Math.PI)
const HOME = new THREE.Sphere(new THREE.Vector3(0, 1.15, 0), 3.7)
const INNER = new Set(['dash', 'lens_dial', 'knobs', 'steering', 'column', 'seats', 'seat_trim', 'bench', 'bench_lid', 'rear_mirror', 'charm', 'charm_mark', 'torso', 'strings', 'hood_cloth', 'face', 'eyes', 'glints', 'brows', 'smile', 'phones', 'phones_cap', 'sleeve', 'forearm', 'hand'])

const vector = new THREE.Vector3()
const turn = new THREE.Matrix3()

const zoneOf = ({ name, bone }: Chunk) => {
  if (bone === 'flag' || bone === 'banner' || name === 'coil') return ZONE.cloth
  if (bone === 'wheel') return ZONE.wheel
  if (name.startsWith('cargo_')) return ZONE.load
  return INNER.has(name) ? ZONE.inside : ZONE.shell
}

const lampAt = (name: string, x: number) => {
  if (name === 'lens_head') return lampOf(x < 0 ? 'head_l' : 'head_r')
  if (name === 'lens_bar') return lampOf('bar')
  if (name === 'lens_tail') return lampOf('tail')
  if (name === 'lens_stop') return lampOf('stop')
  if (name === 'lens_reverse') return lampOf('reverse')
  if (name === 'lens_dial') return lampOf('dial')
  if (name.startsWith('lens_blink')) return lampOf(x < 0 ? 'blink_l' : 'blink_r')
  if (name === 'cargo_natal_balls' || name === 'cargo_natal_star' || name === 'cargo_mistico_star') return lampOf('twinkle')
  if (name === 'cargo_natal_nose') return lampOf('nose')
  if (name === 'cargo_serra_flame') return lampOf('flame')
  return 0
}

const split = (mesh: THREE.Mesh, { parts }: Sheet) => {
  const { attributes, index } = mesh.geometry
  const { position, normal, _mark: mark } = attributes
  const total = position.count
  const local = new Uint32Array(total)
  const sizes = new Uint32Array(parts.length)
  for (let i = 0; i < total; i++) local[i] = sizes[mark.getX(i)]++
  const corners = new Uint32Array(parts.length)
  for (let i = 0; i < index!.count; i++) corners[mark.getX(index!.getX(i))]++
  const chunks = new Map<string, Chunk>()
  const list: (Chunk | undefined)[] = parts.map(([name, ink, bone], id) => {
    if (!sizes[id]) return undefined
    const chunk = { name, ink, bone, position: new Float32Array(sizes[id] * 3), normal: new Float32Array(sizes[id] * 3), shade: new Uint8Array(sizes[id]), index: new Uint32Array(corners[id]) }
    chunks.set(name, chunk)
    return chunk
  })
  turn.getNormalMatrix(mesh.matrixWorld)
  for (let i = 0; i < total; i++) {
    const chunk = list[mark.getX(i)]!
    const at = local[i]
    vector.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).toArray(chunk.position, at * 3)
    vector.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize().toArray(chunk.normal, at * 3)
    chunk.shade[at] = mark.getY(i)
  }
  const filled = new Uint32Array(parts.length)
  for (let i = 0; i < index!.count; i++) {
    const v = index!.getX(i)
    const id = mark.getX(v)
    list[id]!.index[filled[id]++] = local[v]
  }
  return chunks
}

export class Mason {
  corners = 0
  #vertices = 0
  #laid: { chunk: Chunk; laying: Laying }[] = []

  lay(chunk: Chunk | undefined, laying: Laying = {}) {
    if (!chunk) return this
    this.#laid.push({ chunk, laying })
    this.#vertices += chunk.shade.length
    this.corners += chunk.index.length
    return this
  }

  build() {
    const vertices = this.#vertices
    const { corners } = this
    const position = new Float32Array(vertices * 3)
    const normal = new Float32Array(vertices * 3)
    const mark = new Uint8Array(vertices * 4)
    const bones = new Uint8Array(vertices * 4)
    const weights = new Uint8Array(vertices * 4)
    const index = vertices > 65535 ? new Uint32Array(corners) : new Uint16Array(corners)
    const pair = { from: 0, to: 0, share: 0 }
    let v = 0
    let c = 0
    for (const { chunk, laying } of this.#laid) {
      const { name, ink, shade } = chunk
      const { move, blend } = laying
      const bone = laying.bone ?? (blend ? 0 : boneOf(chunk.bone))
      const zone = zoneOf(chunk)
      if (move) turn.getNormalMatrix(move)
      for (let i = 0; i < shade.length; i++, v++) {
        const lamp = lampAt(name, chunk.position[i * 3])
        vector.fromArray(chunk.position, i * 3)
        if (move) vector.applyMatrix4(move)
        vector.toArray(position, v * 3)
        if (blend) blend(vector.x, vector.y, vector.z, pair)
        else {
          pair.from = pair.to = bone
          pair.share = 0
        }
        vector.fromArray(chunk.normal, i * 3)
        if (move) vector.applyMatrix3(turn).normalize()
        vector.toArray(normal, v * 3)
        mark.set([ink, shade[i], lamp, zone], v * 4)
        bones.set([pair.from, pair.to, 0, 0], v * 4)
        const share = Math.round(pair.share * 255)
        weights.set([255 - share, share, 0, 0], v * 4)
      }
      const from = v - shade.length
      for (let i = 0; i < chunk.index.length; i++) index[c + i] = chunk.index[i] + from
      c += chunk.index.length
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setIndex(new THREE.BufferAttribute(index, 1))
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
    geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3))
    geometry.setAttribute('mark', new THREE.BufferAttribute(mark, 4, true))
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4))
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4, true))
    geometry.boundingSphere = HOME.clone()
    geometry.boundingBox = new THREE.Box3(new THREE.Vector3(-1.2, 0, -2.3), new THREE.Vector3(1.2, 3.1, 2.3))
    return geometry
  }
}

const chain = (name: string, count: number, along: (x: number, y: number, z: number) => number): Blend => {
  const first = boneOf(`${name}_0`)
  return (x, y, z, out) => {
    const t = THREE.MathUtils.clamp(along(x, y, z), 0, count - 1)
    const from = Math.min(Math.floor(t), count - 2)
    out.from = first + from
    out.to = first + from + 1
    out.share = t - from
  }
}

const BLENDS: Record<string, Blend> = {
  whip: chain('whip', WHIP, (_x, y) => (y - ROD.y) / ROD.long),
  flag: chain('flag', FLAG, (_x, _y, z) => (z - CLOTH.flag.root[2]) / CLOTH.flag.long),
  banner: chain('banner', BANNER, (_x, _y, z) => (z - CLOTH.banner.root[2]) / CLOTH.banner.long)
}

const spareMove = ({ spare, spareSize }: Sheet['places']) =>
  new THREE.Matrix4()
    .makeTranslation(spare[0], spare[1], spare[2])
    .multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2))
    .multiply(new THREE.Matrix4().makeScale(spareSize[0], spareSize[1], spareSize[2]))

const assemble = (crates: Map<string, Map<string, Chunk>>, level: string, sheet: Sheet): Level => {
  const body = new Mason()
  for (const chunk of crates.get(`${level}_body`)!.values()) {
    const { bone } = chunk
    if (BLENDS[bone]) body.lay(chunk, { blend: BLENDS[bone] })
    else if (['sleeve', 'forearm', 'hand'].includes(bone)) for (const side of ['l', 'r']) body.lay(chunk, { bone: boneOf(`${bone}_${side}`) })
    else body.lay(chunk)
  }
  for (const chunk of crates.get(`${level}_wheel`)!.values()) {
    const { bone, name } = chunk
    if (bone === 'axle') for (const end of ['f', 'r']) body.lay(chunk, { bone: boneOf(`axle_${end}`) })
    else CORNERS.forEach((corner, i) => body.lay(chunk, { bone: boneOf(`${bone}_${corner}`), move: bone === 'wheel' && i % 2 === 0 ? HALF : undefined }))
    if (name === 'tyre' || name === 'tread') body.lay({ ...chunk, bone: 'spare' }, { bone: boneOf('spare'), move: spareMove(sheet.places) })
  }
  const glass = new Mason()
  for (const chunk of crates.get(`${level}_glass`)!.values()) glass.lay(chunk)
  const bare = body.corners
  const ends = LOADS.map((id) => {
    for (const chunk of crates.get(`${level}_${id}`)?.values() ?? []) body.lay(chunk, BLENDS[chunk.bone] ? { blend: BLENDS[chunk.bone] } : {})
    return body.corners
  })
  const made = body.build()
  const every = made.index!.array as Corners
  const loads = new Map<BiomeId, Corners>(LOADS.map((id, i) => [id, every.slice(i ? ends[i - 1] : bare, ends[i])]))
  const room = bare + Math.max(...[...loads.values()].map((load) => load.length))
  const index = every.slice(0, room + (room % 2))
  made.setIndex(new THREE.BufferAttribute(index, 1))
  made.setDrawRange(0, bare)
  return { body: made, glass: glass.build(), bare, loads }
}

export const stock = ({ body, bare, loads }: Level, id: BiomeId | null) => {
  const load = id && loads.get(id)
  if (load) {
    const { index } = body
    ;(index!.array as Corners).set(load, bare)
    index!.needsUpdate = true
  }
  body.setDrawRange(0, bare + (load ? load.length : 0))
}

export const laden = ({ body, bare, loads }: Level, id: BiomeId) => {
  const load = loads.get(id)!
  const { array } = body.index!
  const index = new (array.constructor as Uint32ArrayConstructor)(bare + load.length)
  index.set(array.subarray(0, bare))
  index.set(load, bare)
  const made = new THREE.BufferGeometry()
  for (const [name, attribute] of Object.entries(body.attributes)) made.setAttribute(name, attribute)
  made.setIndex(new THREE.BufferAttribute(index, 1))
  made.boundingSphere = body.boundingSphere
  return made
}

export const readModel = (scene: THREE.Object3D): Model => {
  const sheet = scene.userData as Sheet
  const crates = new Map<string, Map<string, Chunk>>()
  scene.updateMatrixWorld(true)
  scene.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (mesh.isMesh) crates.set(mesh.name, split(mesh, sheet))
  })
  const pick = (name: string) => {
    for (const [crate, chunks] of crates) if (crate.startsWith('near') && chunks.has(name)) return chunks.get(name)
    return undefined
  }
  return { inks: sheet.inks, near: assemble(crates, 'near', sheet), far: assemble(crates, 'far', sheet), pick }
}
