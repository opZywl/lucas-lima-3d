import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, DataTexture, DynamicDrawUsage, FloatType, Frustum, Matrix4, Mesh, NearestFilter, RGBAFormat, Sphere, Vector3, type Camera, type Color, type Material } from 'three/webgpu'
import { Fn, attribute, float, int, ivec2, mix, normalLocal, positionGeometry, textureLoad, varying, vec3, vec4 } from 'three/tsl'
import type { Assets } from '../core/assets'
import { painted } from '../core/paint'

export type PartName =
  | 'balloon' | 'winch' | 'cog' | 'flame' | 'cable' | 'hub' | 'arm' | 'dock' | 'pad' | 'ramp' | 'whip' | 'sign' | 'arrow' | 'marker' | 'pin'
  | 'arch' | 'kicker' | 'hoop' | 'sparks' | 'ball' | 'tumbler' | 'roller' | 'donut' | 'bouncer' | 'beast' | 'lids' | 'tail' | 'cap' | 'bubble' | 'dash'

interface Mould {
  place: Float32Array
  normal: Float32Array
  ink: Uint16Array
  tint: Uint8Array
  index: Uint16Array
  reach: number
}

const SOURCE = 'shores/gear.bin'
const COLUMNS = 4
const BARS = 3

const LEAF = [0, -0.5, -0.34, -0.3, -0.5, 0, -0.34, 0.3, 0, 0.5, 0.34, 0.3, 0.5, 0, 0.34, -0.3]

const leaf = (): Mould => {
  const count = LEAF.length / 2
  const mould: Mould = { place: new Float32Array(count * 3), normal: new Float32Array(count * 3), ink: new Uint16Array(count * 4).fill(65535), tint: new Uint8Array(count), index: new Uint16Array((count - 2) * 3), reach: 0.6 }
  for (let i = 0; i < count; i++) {
    mould.place[i * 3] = LEAF[i * 2]
    mould.place[i * 3 + 2] = LEAF[i * 2 + 1]
    mould.normal[i * 3 + 1] = 1
  }
  for (let i = 0; i < count - 2; i++) mould.index.set([0, i + 1, i + 2], i * 3)
  return mould
}

const unzip = async (data: ArrayBuffer) => {
  const bytes = new Uint8Array(data)
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return data
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}

export async function loadMoulds<T extends string = PartName>(assets: Assets, source = SOURCE) {
  const data = await unzip(await assets.binary(source))
  const bytes = new Uint8Array(data)
  const size = new DataView(data).getUint32(0, true)
  const { parts, inks } = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + size))) as { parts: [T, number, number, number][]; inks: [number, number, number][] }
  let at = 4 + size
  const vertices = parts.reduce((sum, [, count]) => sum + count, 0)
  const corners = parts.reduce((sum, [, , count]) => sum + count, 0)
  const wide = (count: number) => {
    const out = new Int32Array(count)
    let last = 0
    for (let i = 0; i < count; i++) {
      const code = bytes[at + i] | (bytes[at + count + i] << 8)
      last += code & 1 ? -(code + 1) / 2 : code / 2
      out[i] = last
    }
    at += count * 2
    return out
  }
  const small = (count: number, sign: boolean) => {
    const out = sign ? new Int8Array(count) : new Uint8Array(count)
    let last = 0
    for (let i = 0; i < count; i++) out[i] = last = last + bytes[at + i]
    at += count
    return out
  }
  const [x, y, z] = [wide(vertices), wide(vertices), wide(vertices)]
  const [u, v] = [small(vertices, true), small(vertices, true)]
  const [ink, shade] = [small(vertices, false), small(vertices, false)]
  const index = wide(corners)
  const moulds = new Map<T, Mould>()
  let first = 0
  let corner = 0
  for (const [name, count, sides, reach] of parts) {
    const mould: Mould = { place: new Float32Array(count * 3), normal: new Float32Array(count * 3), ink: new Uint16Array(count * 4), tint: new Uint8Array(count), index: new Uint16Array(sides), reach: 0 }
    const unit = reach / 8191
    for (let i = 0; i < count; i++) {
      const k = first + i
      const px = (mould.place[i * 3] = x[k] * unit)
      const py = (mould.place[i * 3 + 1] = y[k] * unit)
      const pz = (mould.place[i * 3 + 2] = z[k] * unit)
      mould.reach = Math.max(mould.reach, Math.hypot(px, py, pz))
      let nx = u[k] / 127
      let ny = v[k] / 127
      const nz = 1 - Math.abs(nx) - Math.abs(ny)
      if (nz < 0) {
        const fold = nx
        nx = (1 - Math.abs(ny)) * (nx >= 0 ? 1 : -1)
        ny = (1 - Math.abs(fold)) * (ny >= 0 ? 1 : -1)
      }
      const long = Math.hypot(nx, ny, nz) || 1
      mould.normal[i * 3] = nx / long
      mould.normal[i * 3 + 1] = ny / long
      mould.normal[i * 3 + 2] = nz / long
      const [r, g, b] = inks[ink[k]]
      const tinted = r > 0.95 && g < 0.05 && b > 0.95
      mould.tint[i] = tinted ? 1 : 0
      mould.ink[i * 4] = r * 65535
      mould.ink[i * 4 + 1] = g * 65535
      mould.ink[i * 4 + 2] = b * 65535
      mould.ink[i * 4 + 3] = (shade[k] / 63) * 65535
    }
    for (let i = 0; i < sides; i++) mould.index[i] = index[corner + i]
    moulds.set(name, mould)
    first += count
    corner += sides
  }
  if (source === SOURCE) moulds.set('dash' as T, leaf())
  return moulds
}

interface Sheet {
  readonly data: Float32Array
  moved: boolean
}

export class Piece {
  shown = false
  readonly reach: number
  readonly row: number
  readonly first: number
  readonly count: number
  #stage: Sheet
  #at: number

  constructor(stage: Sheet, row: number, first: number, count: number, reach: number) {
    this.#stage = stage
    this.row = row
    this.first = first
    this.count = count
    this.reach = reach
    this.#at = row * COLUMNS * 4
    this.paint(1, 1, 1)
  }

  get x() {
    return this.#stage.data[this.#at + 3]
  }

  get y() {
    return this.#stage.data[this.#at + 7]
  }

  get z() {
    return this.#stage.data[this.#at + 11]
  }

  put({ elements: e }: Matrix4) {
    const { data } = this.#stage
    const at = this.#at
    data[at] = e[0]
    data[at + 1] = e[4]
    data[at + 2] = e[8]
    data[at + 3] = e[12]
    data[at + 4] = e[1]
    data[at + 5] = e[5]
    data[at + 6] = e[9]
    data[at + 7] = e[13]
    data[at + 8] = e[2]
    data[at + 9] = e[6]
    data[at + 10] = e[10]
    data[at + 11] = e[14]
    this.shown = true
    this.#stage.moved = true
  }

  paint(r: number, g: number, b: number) {
    const { data } = this.#stage
    const at = this.#at + BARS * 4
    data[at] = r
    data[at + 1] = g
    data[at + 2] = b
    this.#stage.moved = true
    return this
  }

  tint({ r, g, b }: Color) {
    return this.paint(r, g, b)
  }

  glow(value: number) {
    this.#stage.data[this.#at + BARS * 4 + 3] = value
    this.#stage.moved = true
    return this
  }

  hide() {
    this.shown = false
  }
}

export class Stage<T extends string = PartName> {
  readonly mesh: Mesh
  readonly data: Float32Array<ArrayBuffer>
  moved = true
  triangles = 0
  #pieces: Piece[] = []
  #free = new Map<T, Piece[]>()
  #whole: Uint16Array | Uint32Array
  #live: Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>
  #index: BufferAttribute
  #texture: DataTexture
  #drawn: Uint8Array
  #frustum = new Frustum()
  #view = new Matrix4()
  #ball = new Sphere()
  #eye = new Vector3()

  constructor(moulds: Map<T, Mould>, cast: readonly (readonly [T, number])[], name = 'shores') {
    let vertices = 0
    let corners = 0
    let rows = 0
    for (const [name, count] of cast) {
      const mould = moulds.get(name)!
      vertices += (mould.place.length / 3) * count
      corners += mould.index.length * count
      rows += count
    }
    const Wide = vertices > 65535 ? Uint32Array : Uint16Array
    this.data = new Float32Array(rows * COLUMNS * 4)
    const place = new Float32Array(vertices * 3)
    const normal = new Float32Array(vertices * 3)
    const color = new Uint16Array(vertices * 4)
    const bone = new Float32Array(vertices * 2)
    this.#whole = new Wide(corners)
    this.#live = new Wide(corners)
    this.#drawn = new Uint8Array(rows)
    let v = 0
    let c = 0
    let row = 0
    for (const [name, count] of cast) {
      const mould = moulds.get(name)!
      const list: Piece[] = []
      const own = mould.place.length / 3
      for (let n = 0; n < count; n++, row++) {
        place.set(mould.place, v * 3)
        normal.set(mould.normal, v * 3)
        color.set(mould.ink, v * 4)
        for (let i = 0; i < own; i++) {
          bone[(v + i) * 2] = row
          bone[(v + i) * 2 + 1] = mould.tint[i]
        }
        for (let i = 0; i < mould.index.length; i++) this.#whole[c + i] = mould.index[i] + v
        const piece = new Piece(this, row, c, mould.index.length, mould.reach)
        list.push(piece)
        this.#pieces.push(piece)
        v += own
        c += mould.index.length
      }
      this.#free.set(name, list)
    }
    this.#live.set(this.#whole)
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(place, 3))
    geometry.setAttribute('normal', new BufferAttribute(normal, 3))
    geometry.setAttribute('color', new BufferAttribute(color, 4, true))
    geometry.setAttribute('bone', new BufferAttribute(bone, 2))
    this.#index = new BufferAttribute(this.#live, 1)
    this.#index.setUsage(DynamicDrawUsage)
    geometry.setIndex(this.#index)
    geometry.boundingSphere = new Sphere(new Vector3(), 1e5)
    this.#texture = new DataTexture(this.data, COLUMNS, rows, RGBAFormat, FloatType)
    this.#texture.minFilter = this.#texture.magFilter = NearestFilter
    this.#texture.wrapS = this.#texture.wrapT = ClampToEdgeWrapping
    this.#texture.generateMipmaps = false
    this.#texture.needsUpdate = true
    this.mesh = new Mesh(geometry, this.#material(name))
    this.mesh.name = name
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
    this.mesh.castShadow = this.mesh.receiveShadow = true
  }

  take(name: T) {
    const piece = this.#free.get(name)?.pop()
    if (!piece) throw new Error(`no more ${name}`)
    return piece
  }

  flush(camera: Camera, near: number) {
    const { mesh } = this
    let changed = false
    for (const piece of this.#pieces) if (this.#drawn[piece.row] !== (piece.shown ? 1 : 0)) changed = true
    if (changed) this.#gather()
    if (!this.triangles) {
      mesh.visible = false
      return
    }
    this.#frustum.setFromProjectionMatrix(this.#view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    this.#eye.setFromMatrixPosition(camera.matrixWorld)
    let seen = false
    let close = false
    for (const piece of this.#pieces) {
      if (!piece.shown) continue
      const ball = this.#ball
      ball.center.set(piece.x, piece.y, piece.z)
      ball.radius = piece.reach * 1.3
      if (ball.center.distanceToSquared(this.#eye) < near * near) close = true
      if (!seen && this.#frustum.intersectsSphere(ball)) seen = true
      if (seen && close) break
    }
    mesh.castShadow = close
    mesh.visible = seen || close
    if (!mesh.visible || !this.moved) return
    this.moved = false
    this.#texture.needsUpdate = true
  }

  all() {
    this.mesh.castShadow = this.mesh.visible = true
    this.mesh.geometry.setDrawRange(0, Infinity)
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    ;(this.mesh.material as Material).dispose()
    this.#texture.dispose()
  }

  #gather() {
    let at = 0
    for (const piece of this.#pieces) {
      this.#drawn[piece.row] = piece.shown ? 1 : 0
      if (!piece.shown) continue
      this.#live.set(this.#whole.subarray(piece.first, piece.first + piece.count), at)
      at += piece.count
    }
    this.triangles = at / 3
    this.mesh.geometry.setDrawRange(0, at)
    if (!at) return
    this.#index.clearUpdateRanges()
    this.#index.addUpdateRange(0, at)
    this.#index.needsUpdate = true
    this.moved = true
  }

  #material(name: string) {
    const material: any = painted({ rough: 0.58 })
    material.name = name
    const bone: any = attribute('bone', 'vec2')
    const ink: any = attribute('color', 'vec4')
    const read = (column: number): any => (textureLoad as any)(this.#texture, ivec2(int(column), int(bone.x.add(0.25))))
    const looks: any = varying(read(BARS))
    material.positionNode = Fn(() => {
      const from = vec4(positionGeometry as any, 1).toVar()
      const [a, b, c] = [0, 1, 2].map((i) => read(i).toVar())
      const n = vec3(normalLocal as any).toVar()
      normalLocal.assign(vec3(a.xyz.dot(n), b.xyz.dot(n), c.xyz.dot(n)).normalize())
      return vec3(a.dot(from), b.dot(from), c.dot(from))
    })()
    const tone: any = mix(ink.rgb, looks.xyz, bone.y)
    material.colorNode = tone
    material.aoNode = ink.a
    material.emissiveNode = tone.mul(looks.w.max(float(0)))
    return material as Material
  }
}
