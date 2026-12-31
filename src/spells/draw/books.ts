import { BufferAttribute, InstancedBufferGeometry, Mesh, Quaternion, Sphere, Vector3, Vector4 } from 'three/webgpu'
import * as tsl from 'three/tsl'
import type { Assets } from '../../core/assets.ts'
import { painted } from '../../core/paint.ts'
import type { Sight } from '../../core/sight.ts'
import { sharedArray } from '../../core/uniforms.ts'
import { loadMoulds } from '../../shores/gear.ts'
import { moving } from '../../weather/air.ts'

const { Fn, abs, attribute, cos, cross, instanceIndex, int, mix, normalLocal, positionGeometry, select, sin, varyingProperty, vec3, vec4 } = tsl as any

export const COVER = 0.6
export const HINGE = 0.1
export const SHUT = Math.PI / 2
export const THICK = 0.3
export const CLOTHS = ['#e8485a', '#2aa6b8', '#ffb43c', '#7a5ad8', '#3dbf86', '#ff7fa8', '#3f78d0']
const ROW = 7
const COVERS = 1
const SPINE = 2
const LEAF = 4
const PARTS = { book_spine: 0, book_l: -1, book_r: 1, leaf_l: -1, leaf_r: 1, lantern: 0 } as const

export type BookPart = keyof typeof PARTS
export type Shelf = Awaited<ReturnType<typeof loadMoulds<BookPart>>>

export const shelf = (assets: Assets) => loadMoulds<BookPart>(assets, 'spells/books.bin')

export const stature = (open: number) => HINGE + COVER * Math.sin(open)

const FRONT = new Vector3(0, 0, 1)
const UP = new Vector3(0, 1, 0)
const part = new Quaternion()

export class Book {
  shown = false
  readonly place = new Vector4(0, -900, 0, 1)
  readonly turn = new Vector4(0, 0, 0, 1)
  readonly pose = new Vector4(0.2, 0.2, 0, 0)
  readonly look = new Vector4(1, 1, 1, 0)
  readonly was = [new Vector4(0, -900, 0, 1), new Vector4(0, 0, 0, 1), new Vector4(0.2, 0.2, 0, 0)] as const
  readonly #spin = new Quaternion()

  keep() {
    this.was[0].copy(this.place)
    this.was[1].copy(this.turn)
    this.was[2].copy(this.pose)
  }

  dye(r: number, g: number, b: number) {
    this.look.set(r, g, b, this.look.w)
  }

  face(goal: Quaternion, share: number) {
    this.#spin.slerp(goal, share)
    this.turn.set(this.#spin.x, this.#spin.y, this.#spin.z, this.#spin.w)
  }
}

export const gallop = (yaw: number, pitch: number, out: Quaternion) => out.setFromAxisAngle(UP, yaw - Math.PI / 2).multiply(part.setFromAxisAngle(FRONT, Math.PI + pitch))

export const lying = (yaw: number, out: Quaternion) => out.setFromAxisAngle(UP, yaw).multiply(part.setFromAxisAngle(FRONT, Math.PI / 2))

const SIDE = new Vector3(1, 0, 0)

export const soar = (yaw: number, climb: number, bank: number, out: Quaternion) =>
  out
    .setFromAxisAngle(UP, yaw + Math.PI)
    .multiply(part.setFromAxisAngle(SIDE, climb))
    .multiply(part.setFromAxisAngle(FRONT, bank))

export class Books {
  readonly mesh: Mesh<InstancedBufferGeometry>
  readonly all: Book[]
  #rows: Vector4[]

  constructor(moulds: Shelf, count: number, shadow = false) {
    this.all = Array.from({ length: count }, () => new Book())
    this.#rows = Array.from({ length: count * ROW }, () => new Vector4(0, -900, 0, 1))
    const geometry = this.#bind(moulds)
    geometry.instanceCount = count
    geometry.boundingSphere = new Sphere(new Vector3(), 1e5)
    this.mesh = new Mesh(geometry, this.#material())
    this.mesh.name = 'books'
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
    this.mesh.castShadow = shadow
    this.mesh.receiveShadow = true
  }

  get triangles() {
    return (this.mesh.geometry.index!.count / 3) * this.mesh.geometry.instanceCount
  }

  #bind(moulds: Shelf) {
    const names = (Object.keys(PARTS) as BookPart[]).filter((name) => name !== 'lantern')
    const place: number[] = []
    const normal: number[] = []
    const ink: number[] = []
    const fold: number[] = []
    const index: number[] = []
    for (const name of names) {
      const mould = moulds.get(name)!
      const base = place.length / 3
      place.push(...mould.place)
      normal.push(...mould.normal)
      ink.push(...mould.ink)
      const kind = name.startsWith('leaf') ? LEAF : name === 'book_spine' ? SPINE : 0
      for (const tinted of mould.tint) fold.push(PARTS[name], kind + tinted * COVERS)
      for (const corner of mould.index) index.push(corner + base)
    }
    const geometry = new InstancedBufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(place), 3))
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
    geometry.setAttribute('color', new BufferAttribute(new Uint16Array(ink), 4, true))
    geometry.setAttribute('fold', new BufferAttribute(new Float32Array(fold), 2))
    geometry.setIndex(index)
    return geometry
  }

  flush(eye: Vector3, sight: Sight, far = 150) {
    let n = 0
    for (const book of this.all) {
      const { place, turn, pose, look, was } = book
      const size = place.w
      if (!book.shown || size < 0.01 || Math.hypot(place.x - eye.x, place.y - eye.y, place.z - eye.z) > far || !sight.sees(place.x, place.y, place.z, size + 3)) continue
      const at = n * ROW
      this.#rows[at].copy(place)
      this.#rows[at + 1].copy(turn)
      this.#rows[at + 2].copy(pose)
      this.#rows[at + 3].copy(look)
      for (let i = 0; i < 3; i++) this.#rows[at + 4 + i].copy(was[i])
      n++
    }
    this.mesh.geometry.instanceCount = n
    this.mesh.visible = n > 0
  }

  #material() {
    const rows = sharedArray(this.#rows) as any
    const fold = attribute('fold', 'vec2')
    const ink = attribute('color', 'vec4')
    const dye = varyingProperty('vec4', 'v_book_dye')
    const shine = varyingProperty('float', 'v_book_shine')
    const place = (first: number, last: boolean) => {
      const at = int(instanceIndex).mul(ROW).toVar()
      const row = (i: number) => rows.element(at.add(i))
      const seat = row(first).toVar()
      const turn = row(first + 1).toVar()
      const pose = row(first + 2).toVar()
      const p = vec3(positionGeometry).toVar()
      const side = fold.x
      const loose = fold.y.greaterThan(LEAF - 0.5)
      const reach = abs(p.x).div(COVER).toVar()
      const open = select(side.lessThan(0), pose.x, pose.y).toVar()
      const angle = open.sub(pose.z.mul(reach).mul(reach)).add(select(loose, pose.w.mul(reach.mul(0.8).add(0.3)), 0)).mul(side.abs()).toVar()
      const [s, c] = [sin(angle).mul(side).toVar(), cos(angle).toVar()]
      const bent = (v: any) => vec3(v.x.mul(c).sub(v.y.mul(s)), v.x.mul(s).add(v.y.mul(c)), v.z)
      const shut = sin(pose.x.add(pose.y).mul(0.5)).max(0).mul(side.abs().oneMinus()).toVar()
      const q = vec3(p.x.mul(shut.add(1)), p.y.sub(HINGE), p.z).toVar()
      const spot = bent(q).add(vec3(0, shut.mul(HINGE).add(HINGE), 0)).toVar()
      const spun = (v: any) => {
        const t = cross(turn.xyz, v).mul(2).toVar()
        return v.add(t.mul(turn.w)).add(cross(turn.xyz, t))
      }
      if (last) {
        normalLocal.assign(spun(bent(vec3(attribute('normal', 'vec3'))).toVar()).normalize())
        const look = row(3).toVar()
        const covered = fold.y.mod(2).greaterThan(0.5)
        const spine = fold.y.greaterThan(SPINE - 0.5).and(fold.y.lessThan(LEAF - 0.5))
        const cloth = look.rgb.mul(select(spine, 0.74, 1))
        dye.assign(vec4(select(covered, cloth, ink.rgb), ink.a))
        shine.assign(select(covered, 0.16, mix(0.1, 0.62, look.w)))
      }
      return spun(spot.mul(seat.w)).add(seat.xyz)
    }
    const material = painted({ rough: 0.66 })
    material.name = 'books'
    material.positionNode = moving(
      () => place(0, true),
      () => place(4, false)
    )
    ;(material as any).castShadowPositionNode = Fn(() => place(0, false))()
    material.colorNode = dye.rgb
    material.aoNode = dye.a
    material.emissiveNode = dye.rgb.mul(shine)
    return material
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    ;(this.mesh.material as { dispose(): void }).dispose()
  }
}
