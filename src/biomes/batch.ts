import * as THREE from 'three/webgpu'
import { NEAR, PLOT, plotsOver, type Skyline } from '../terrain/skyline.ts'
import type { Fused, Shape } from './fuse'

export interface Seat {
  shape: number
  matrix?: THREE.Matrix4
  tint?: number
  reach?: number
  flat?: boolean
}

interface View {
  indirect: THREE.DataTexture
  starts: Int32Array
  counts: Int32Array
  runs: Int32Array
  drawn: number
  groups: number
  edition: number
  skyline: number
  lens: Float32Array
}

const joint = new THREE.Matrix4()
const spot = new THREE.Vector3()
const planes = new Float32Array(24)
const lens = new Float32Array(14)
const STRIDE = 1.6
const TURN = 0.0004
const LEAN = 0.034
const LIFT = 0.9
const EAVE = 0.6
const WIDE = 14
const MANY = 81
const STILL = new THREE.Matrix4()

export class Batch extends (THREE.BatchedMesh as any) {
  static readonly eye = new THREE.Vector3()
  static thrift = 1
  static haze = Infinity
  static camera: THREE.Camera | null = null
  static skyline: Skyline | null = null
  static joined = true
  declare name: string
  declare geometry: THREE.BufferGeometry
  declare material: THREE.Material
  declare castShadow: boolean
  declare receiveShadow: boolean
  declare frustumCulled: boolean
  declare matrixAutoUpdate: boolean
  declare renderOrder: number
  declare visible: boolean
  declare onBeforeRender: (renderer: unknown, scene: unknown, camera: THREE.Camera) => void
  declare removeFromParent: () => void
  readonly shapes: Shape[]
  readonly seats: Seat[]
  readonly matrices: Float32Array
  readonly #shape: Uint16Array
  readonly #sphere: Float32Array
  readonly #reach: Float32Array
  readonly #flat: Uint8Array
  readonly #hidden: Uint8Array
  readonly #moved: Uint8Array
  readonly #told: Int32Array
  readonly #first: Uint32Array
  readonly #plots: Uint16Array
  readonly #tops: Float32Array
  readonly #order: Uint32Array
  readonly #views = new Map<THREE.Camera, View>()
  #open: number
  #edition = 0

  constructor(name: string, { geometry, shapes }: Omit<Fused, 'spans'>, seats: Seat[], material: THREE.Material) {
    super(Math.max(1, seats.length), 0, 0, material)
    this.name = name
    this.geometry = geometry
    this._geometryInitialized = true
    this.perObjectFrustumCulled = true
    this.sortObjects = false
    this.frustumCulled = true
    this.matrixAutoUpdate = false
    this.castShadow = true
    this.receiveShadow = true
    this.shapes = shapes
    this.seats = seats
    this.matrices = this._matricesTexture.image.data
    const { length } = seats
    this.#shape = new Uint16Array(length)
    this.#sphere = new Float32Array(length * 4)
    this.#reach = new Float32Array(length)
    this.#flat = new Uint8Array(length)
    this.#hidden = new Uint8Array(length)
    this.#moved = new Uint8Array(length).fill(1)
    this.#told = new Int32Array(length)
    this.#open = length
    this.#order = Uint32Array.from(seats, (_, i) => i).sort((a, b) => seats[a].shape - seats[b].shape || a - b)
    this._initColorsTexture()
    const colors = this._colorsTexture.image.data as Float32Array
    seats.forEach(({ tint = 1 }, i) => colors.fill(tint, i * 4, i * 4 + 3))
    this._colorsTexture.needsUpdate = true
    seats.forEach(({ shape, matrix, reach = 0, flat = false }, i) => {
      this.#shape[i] = shape
      this.#reach[i] = reach
      this.#flat[i] = flat ? 1 : 0
      if (matrix) this.#settle(i, matrix)
    })
    this._matricesTexture.needsUpdate = true
    const { first, plots, tops } = this.#survey()
    this.#first = first
    this.#plots = plots
    this.#tops = tops
    this.onBeforeRender = (_renderer: unknown, _scene: unknown, camera: THREE.Camera) => this.#aim(camera)
  }

  #settle(seat: number, matrix: THREE.Matrix4) {
    const { matrix: own, center, radius, foot } = this.shapes[this.#shape[seat]]
    const scale = matrix.getMaxScaleOnAxis()
    joint.multiplyMatrices(matrix, own).toArray(this.matrices, seat * 16)
    this.matrices[seat * 16 + 3] = this.#reach[seat]
    this.matrices[seat * 16 + 7] = foot * scale
    spot.copy(center).applyMatrix4(matrix).toArray(this.#sphere, seat * 4)
    this.#sphere[seat * 4 + 3] = radius * scale
  }

  #survey() {
    const { seats, shapes } = this
    const first = new Uint32Array(seats.length + 1)
    const plots: number[] = []
    const tops: number[] = []
    const own: { plot: number; top: number }[] = []
    seats.forEach(({ matrix }, seat) => {
      own.length = 0
      const { roof, arm } = shapes[this.#shape[seat]]
      if (matrix && roof && matrix.equals(STILL)) {
        const { x, z, side, tops: heights } = roof
        plotsOver(x, z, x + (side - 0.5) * PLOT, z + (side - 0.5) * PLOT, (plot, column, row) => {
          const top = heights[row * side + column]
          if (top > -Infinity) own.push({ plot, top: top + LIFT })
        })
      } else if (matrix) {
        const m = matrix.elements
        const reach = (k: number) => Math.abs(m[k]) * arm.x + Math.abs(m[k + 4]) * arm.y + Math.abs(m[k + 8]) * arm.z
        const [x, y, z] = this.#sphere.subarray(seat * 4, seat * 4 + 3)
        const [wide, tall, deep] = [reach(0) + EAVE, reach(1) + LIFT, reach(2) + EAVE]
        plotsOver(x - wide, z - deep, x + wide, z + deep, (plot) => own.push({ plot, top: y + tall }))
      }
      if (own.length && own.length <= MANY) {
        this.#moved[seat] = 0
        own.sort((a, b) => b.top - a.top)
        for (const { plot, top } of own) {
          plots.push(plot)
          tops.push(top)
        }
      }
      first[seat + 1] = plots.length
    })
    return { first, plots: Uint16Array.from(plots), tops: Float32Array.from(tops) }
  }

  #buried(seat: number, skyline: Skyline) {
    const { edition } = skyline
    const told = this.#told
    if (Math.abs(told[seat]) !== edition) told[seat] = this.#ask(seat, skyline) ? -edition : edition
    return told[seat] < 0
  }

  #ask(seat: number, skyline: Skyline) {
    if (this.#moved[seat]) {
      const at = seat * 4
      const sphere = this.#sphere
      const wide = sphere[at + 3] + EAVE
      if (wide > WIDE) return false
      return skyline.hides(sphere[at] - wide, sphere[at + 2] - wide, sphere[at] + wide, sphere[at + 2] + wide, sphere[at + 1] + sphere[at + 3] + LIFT)
    }
    const last = this.#first[seat + 1]
    let at = this.#first[seat]
    let covered = at < last
    for (; at < last; at++) {
      const line = skyline.line(this.#plots[at], this.#tops[at])
      if (this.#tops[at] < line) continue
      covered = false
      if (line === line) break
    }
    return covered
  }

  write(first: number, source: Float32Array) {
    const { matrices, shapes } = this
    matrices.set(source, first * 16)
    const { center, radius } = shapes[this.#shape[first]]
    const reach = center.length() + radius
    const sphere = this.#sphere
    this.#moved.fill(1, first, first + source.length / 16)
    this.#told.fill(0, first, first + source.length / 16)
    for (let from = 0, to = first * 4; from < source.length; from += 16, to += 4) {
      matrices[to * 4 + 3] = this.#reach[to / 4]
      const x = source[from]
      const y = source[from + 1]
      const z = source[from + 2]
      sphere[to] = source[from + 12]
      sphere[to + 1] = source[from + 13]
      sphere[to + 2] = source[from + 14]
      sphere[to + 3] = reach * Math.sqrt(x * x + y * y + z * z)
    }
    this._matricesTexture.needsUpdate = true
    this.#edition++
  }

  show(first: number, count: number, value: boolean) {
    const mark = value ? 0 : 1
    for (let i = first; i < first + count; i++) {
      if (this.#hidden[i] === mark) continue
      this.#hidden[i] = mark
      this.#open += value ? 1 : -1
      this.#edition++
    }
    this.visible = this.#open > 0
  }

  sphereAt(seat: number, target: THREE.Sphere) {
    target.center.fromArray(this.#sphere, seat * 4)
    target.radius = this.#sphere[seat * 4 + 3]
    return target
  }

  intersectsFrustum(frustum: THREE.Frustum) {
    const { camera } = Batch
    return !camera || this.#look(camera, frustum).drawn > 0
  }

  _getIndirectTexture() {
    return this._indirectTexture
  }

  _updateDrawParameters() {
    this._visibilityChanged = false
  }

  #aim(camera: THREE.Camera) {
    const view = this.#views.get(camera) ?? this.#look(camera, null)
    this._indirectTexture = view.indirect
    this._mergedDrawStarts = this._multiDrawStarts = view.starts
    this._mergedDrawCounts = this._multiDrawCounts = view.counts
    this._mergedDrawInstanceCounts = view.runs
    this._mergedDrawCount = view.groups
    this._multiDrawCount = view.drawn
    this._multiDrawBytesPerElement = 4
  }

  #view(camera: THREE.Camera) {
    const known = this.#views.get(camera)
    if (known) return known
    const size = this.seats.length
    const view: View = {
      indirect: this._createIndirectTexture(),
      starts: new Int32Array(size),
      counts: new Int32Array(size),
      runs: new Int32Array(size),
      drawn: 0,
      groups: 0,
      edition: -1,
      skyline: 0,
      lens: new Float32Array(14)
    }
    this.#views.set(camera, view)
    return view
  }

  #settled(view: View, camera: THREE.Camera, stride: number, skyline: number) {
    const { elements } = camera.matrixWorld
    const { elements: shape } = camera.projectionMatrix
    const old = view.lens
    lens[0] = elements[12]
    lens[1] = elements[13]
    lens[2] = elements[14]
    lens[3] = elements[8]
    lens[4] = elements[9]
    lens[5] = elements[10]
    lens[6] = elements[4]
    lens[7] = elements[5]
    lens[8] = elements[6]
    lens[9] = shape[0]
    lens[10] = shape[5]
    lens[11] = Batch.eye.x
    lens[12] = Batch.eye.y
    lens[13] = Batch.eye.z
    const near = stride * stride
    if (
      view.edition === this.#edition &&
      view.skyline === skyline &&
      (lens[0] - old[0]) ** 2 + (lens[1] - old[1]) ** 2 + (lens[2] - old[2]) ** 2 < near &&
      (lens[11] - old[11]) ** 2 + (lens[12] - old[12]) ** 2 + (lens[13] - old[13]) ** 2 < near &&
      lens[3] * old[3] + lens[4] * old[4] + lens[5] * old[5] > 1 - TURN &&
      lens[6] * old[6] + lens[7] * old[7] + lens[8] * old[8] > 1 - TURN &&
      Math.abs(lens[9] / old[9] - 1) < 0.01 &&
      Math.abs(lens[10] / old[10] - 1) < 0.01
    )
      return true
    old.set(lens)
    view.edition = this.#edition
    view.skyline = skyline
    return false
  }

  #look(camera: THREE.Camera, frustum: THREE.Frustum | null) {
    const view = this.#view(camera)
    const shade = camera.userData.shade as { least: number } | undefined
    const span = shade ? (camera as THREE.OrthographicCamera).right : 0
    const stride = shade ? span * 0.05 : STRIDE
    const skyline = shade || !frustum ? null : Batch.skyline
    const { elements } = camera.matrixWorld
    const known = skyline ? skyline.stamp(elements[12], elements[13], elements[14]) : -1
    if (frustum && this.#settled(view, camera, stride, known)) return view
    if (!frustum) view.edition = -1
    for (let i = 0; i < 6 && frustum; i++) {
      const { normal, constant } = frustum.planes[i]
      normal.toArray(planes, i * 4)
      planes[i * 4 + 3] = constant + stride
    }
    const lean = shade ? 0 : LEAN
    const least = shade?.least ?? 0
    const { starts, counts, runs } = view
    const list = view.indirect.image.data as unknown as Uint32Array
    const culled = !!frustum
    const sphere = this.#sphere
    const { x: ex, y: ey, z: ez } = Batch.eye
    let drawn = 0
    let run = -1
    let last = -1
    let faint = false
    let changed = false
    for (const seat of this.#order) {
      const at = seat * 4
      const radius = sphere[at + 3]
      let away = 0
      if (culled) {
        if (this.#hidden[seat] || (shade && this.#flat[seat]) || radius < least) continue
        const x = sphere[at]
        const y = sphere[at + 1]
        const z = sphere[at + 2]
        away = Math.sqrt((x - ex) ** 2 + (y - ey) ** 2 + (z - ez) ** 2)
        const reach = this.#reach[seat]
        if (reach && away > reach + radius) continue
        const room = -radius - away * lean
        if (
          planes[0] * x + planes[1] * y + planes[2] * z + planes[3] < room ||
          planes[4] * x + planes[5] * y + planes[6] * z + planes[7] < room ||
          planes[8] * x + planes[9] * y + planes[10] * z + planes[11] < room ||
          planes[12] * x + planes[13] * y + planes[14] * z + planes[15] < room ||
          planes[16] * x + planes[17] * y + planes[18] * z + planes[19] < room ||
          planes[20] * x + planes[21] * y + planes[22] * z + planes[23] < room
        )
          continue
        if (skyline && away - radius > NEAR && this.#buried(seat, skyline) && known > 0) continue
      }
      const shape = this.#shape[seat]
      const { start, count, tail, far } = this.shapes[shape]
      const dim = !!far && away - radius > Batch.haze
      const many = dim ? far.count : count
      if (!many) continue
      if (tail && shape === last + 1 && dim === faint) {
        counts[run] += many
        last = shape
        continue
      }
      if (!Batch.joined || shape !== last || dim !== faint) {
        run++
        starts[run] = (dim ? far.start : start) * 4
        counts[run] = many
        runs[run] = 1
        last = shape
        faint = dim
      } else runs[run]++
      if (list[drawn] !== seat) {
        list[drawn] = seat
        changed = true
      }
      drawn++
    }
    if (changed) view.indirect.needsUpdate = true
    view.drawn = drawn
    view.groups = run + 1
    return view
  }
}
