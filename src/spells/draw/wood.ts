import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, OctahedronGeometry, Sphere, Vector3, Vector4 } from 'three/webgpu'
import * as tsl from 'three/tsl'
import { painted } from '../../core/paint.ts'
import type { Sight } from '../../core/sight.ts'
import { sharedArray, uTime } from '../../core/uniforms.ts'
import { smooth } from '../../happenings/ease.ts'
import type { loadMoulds } from '../../shores/gear.ts'
import { moving } from '../../weather/air.ts'
import { rainbow } from './tones.ts'

const { Fn, If, attribute, cameraPosition, cos, dot, exp, float, fract, int, interleavedGradientNoise, length, mix, normalLocal, normalView, positionGeometry, positionView, positionViewDirection, screenCoordinate, select, sin, smoothstep, varyingProperty, vec2, vec3, vec4 } = tsl as any

const WOOD = 0
const TIP = 1
const VEIN = 2
const LETTER = 3
const MOTE = 4
const NAME_AT = 0.6
const NAME_FAR = 13
const TURNS = 2.4
const THIN = 2.6
const THICK = 7.5
const SIGHT = 260
const PER_METRE = 36
const SPROUT = 18
const SHADE = 110

export type Part =
  | 'float' | 'clone' | 'hue' | 'jump' | 'feather' | 'turbo' | 'storm_volt' | 'storm_fire' | 'storm_ice' | 'storm_orb'
  | 'name_float' | 'name_clone' | 'name_hue' | 'name_jump' | 'name_feather' | 'name_turbo' | 'name_storm'

type Shelf = Awaited<ReturnType<typeof loadMoulds>>
export type Mould = Shelf extends Map<string, infer M> ? M : never

export interface Plan {
  part?: Part
  name?: Part
  yaw?: number
  tall: number
  motes: number
  wide: number
  beside?: number
  rainbow?: boolean
  pale?: boolean
}

export class Stem {
  shown = true
  readonly root = new Vector4(0, -900, 0, 1)
  readonly pose = new Vector4()
  readonly tone = new Vector4(1, 1, 1, 1)
  readonly run = new Vector4(-1, 1, 1, 0)
  readonly was = new Vector4(0, -900, 0, 1)
  readonly bent = new Vector4()
  readonly tall: number
  readonly first: number
  readonly count: number

  constructor(tall: number, first: number, count: number) {
    this.tall = tall
    this.first = first
    this.count = count
    this.pose.w = this.bent.w = tall
  }

  keep() {
    this.was.copy(this.root)
    this.bent.copy(this.pose)
  }
}

const isVein = ({ ink }: Mould, i: number) => ink[i * 4] < 2000 && ink[i * 4 + 1] > 60000 && ink[i * 4 + 2] < 2000

const golden = (n: number) => (n * 0.6180339887) % 1

class Heap {
  readonly place: number[] = []
  readonly normal: number[] = []
  readonly ink: number[] = []
  readonly stem: number[] = []
  readonly index: number[] = []

  mould(mould: Mould, row: number, yaw: number) {
    const base = this.place.length / 3
    const s = Math.sin(yaw)
    const c = Math.cos(yaw)
    for (let i = 0; i < mould.place.length / 3; i++) {
      const [x, y, z] = mould.place.subarray(i * 3, i * 3 + 3)
      const [u, v, w] = mould.normal.subarray(i * 3, i * 3 + 3)
      this.place.push(x * c + z * s, y, z * c - x * s)
      this.normal.push(u * c + w * s, v, w * c - u * s)
      this.ink.push(...mould.ink.subarray(i * 4, i * 4 + 4))
      this.stem.push(row, mould.tint[i] ? TIP : isVein(mould, i) ? VEIN : WOOD)
    }
    for (const corner of mould.index) this.index.push(corner + base)
  }

  name(mould: Mould, row: number, beside: number) {
    const base = this.place.length / 3
    for (let i = 0; i < mould.place.length / 3; i++) {
      this.place.push(...mould.place.subarray(i * 3, i * 3 + 3))
      this.normal.push(beside, 0, 0)
      this.ink.push(65535, 65535, 65535, 65535)
      this.stem.push(row, LETTER)
    }
    for (const corner of mould.index) this.index.push(corner + base)
  }

  motes(row: number, count: number, wide: number, tall: number) {
    const source = new OctahedronGeometry(1)
    const corners = source.attributes.position.array
    for (let n = 0; n < count; n++) {
      const base = this.place.length / 3
      const size = (0.042 + 0.034 * golden(n * 3 + 1)) * (0.7 + tall * 0.09)
      for (let i = 0; i < corners.length / 3; i++) {
        this.place.push(corners[i * 3] * size, corners[i * 3 + 1] * size * 1.5, corners[i * 3 + 2] * size)
        this.normal.push(golden(n), wide * (0.82 + 0.36 * golden(n * 7 + 2)), 0.085 + 0.05 * golden(n * 5 + 3))
        this.ink.push(65535, 65535, 65535, 65535)
        this.stem.push(row, MOTE)
        this.index.push(base + i)
      }
    }
    source.dispose()
  }
}

const bowed = (p: any, pose: any) => {
  const { w: tall } = pose
  const u = p.y.div(tall).clamp(-0.3, 1.25).toVar()
  const tip = pose.xy.add(vec2(1e-5, 0)).toVar()
  const bow = length(tip).toVar()
  const way = tip.div(bow).toVar()
  const lean = bow.mul(u).mul(u).toVar()
  const [s, c] = [sin(lean).toVar(), cos(lean).toVar()]
  const turn = pose.z.mul(u).toVar()
  const [ts, tc] = [sin(turn).toVar(), cos(turn).toVar()]
  const spun = (x: any, z: any) => vec2(x.mul(tc).sub(z.mul(ts)), x.mul(ts).add(z.mul(tc))).toVar()
  const u3 = u.mul(u).mul(u).toVar()
  const two = bow.mul(bow).toVar()
  const along = tall.mul(bow.mul(u3).div(3).sub(two.mul(bow).mul(u3).mul(u3).mul(u).div(42)))
  const up = tall.mul(u.sub(two.mul(u3).mul(u).mul(u).div(10)).add(two.mul(two).mul(u3).mul(u3).mul(u3).div(216)))
  const lay = (fore: any, high: any, aside: any) => vec3(way.x.mul(fore).sub(way.y.mul(aside)), high, way.y.mul(fore).add(way.x.mul(aside)))
  const split = (q: any) => [q.dot(way).toVar(), q.y.mul(way.x).sub(q.x.mul(way.y))]
  return {
    u,
    spot: () => {
      const [fore, aside] = split(spun(p.x, p.z))
      return lay(along.add(fore.mul(c)), up.sub(fore.mul(s)), aside)
    },
    facing: (n: any) => {
      const [fore, aside] = split(spun(n.x, n.z))
      return lay(fore.mul(c).add(n.y.mul(s)), n.y.mul(c).sub(fore.mul(s)), aside)
    }
  }
}

export class Wood {
  readonly mesh: Mesh
  readonly stems: Stem[]
  triangles = 0
  #whole: Uint16Array | Uint32Array
  #index: BufferAttribute
  #drawn: boolean[]

  constructor(moulds: Map<Part, Mould>, plans: readonly Plan[]) {
    const heap = new Heap()
    this.stems = plans.map(({ part, name, yaw = 0, tall, motes, wide, beside = 0.7 }, row) => {
      const first = heap.index.length
      if (part) heap.mould(moulds.get(part)!, row, yaw + Math.PI)
      if (name) heap.name(moulds.get(name)!, row, beside)
      if (motes) heap.motes(row, motes, wide, tall)
      return new Stem(tall, first, heap.index.length - first)
    })
    const Wide = heap.place.length / 3 > 65535 ? Uint32Array : Uint16Array
    this.#whole = new Wide(heap.index)
    this.#index = new BufferAttribute(new Wide(heap.index), 1)
    this.#index.setUsage(DynamicDrawUsage)
    this.#drawn = plans.map(() => true)
    this.triangles = heap.index.length / 3
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(heap.place), 3))
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(heap.normal), 3))
    geometry.setAttribute('color', new BufferAttribute(new Uint16Array(heap.ink), 4, true))
    geometry.setAttribute('stem', new BufferAttribute(new Float32Array(heap.stem), 2))
    geometry.setIndex(this.#index)
    geometry.boundingSphere = new Sphere(new Vector3(), 1e5)
    this.mesh = new Mesh(geometry, this.#material(plans.findIndex(({ rainbow }) => rainbow), plans.findIndex(({ pale }) => pale)))
    this.mesh.name = 'wands'
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
    this.mesh.castShadow = this.mesh.receiveShadow = true
  }

  keep() {
    for (const stem of this.stems) stem.keep()
  }

  flush(eye: Vector3, sight: Sight) {
    let changed = false
    let close = false
    for (let i = 0; i < this.stems.length; i++) {
      const { root, tall, shown } = this.stems[i]
      const x = root.x - eye.x
      const y = root.y - eye.y
      const z = root.z - eye.z
      const far = Math.sqrt(x * x + y * y + z * z)
      const reach = Math.min(SIGHT, tall * PER_METRE)
      const slack = this.#drawn[i] ? 5 : 0
      const seen = shown && far < reach + slack && sight.sees(root.x, root.y + tall * 0.5, root.z, tall * 2 + 2 + slack)
      root.w *= smooth((reach - far) / SPROUT)
      if (seen !== this.#drawn[i]) changed = true
      this.#drawn[i] = seen
      close ||= seen && far < SHADE
    }
    if (changed) this.#gather()
    this.mesh.visible = this.triangles > 0
    this.mesh.castShadow = close
  }

  #gather() {
    let at = 0
    this.stems.forEach(({ first, count }, i) => {
      if (!this.#drawn[i]) return
      ;(this.#index.array as Uint16Array).set(this.#whole.subarray(first, first + count), at)
      at += count
    })
    this.triangles = at / 3
    this.mesh.geometry.setDrawRange(0, at)
    if (!at) return
    this.#index.clearUpdateRanges()
    this.#index.addUpdateRange(0, at)
    this.#index.needsUpdate = true
  }

  #material(bow: number, quill: number) {
    const { stems } = this
    const row = (key: 'root' | 'pose' | 'was' | 'bent' | 'tone' | 'run') => sharedArray(stems.map((stem) => stem[key])) as any
    const [root, pose, was, bent, tones, runs] = [row('root'), row('pose'), row('was'), row('bent'), row('tone'), row('run')]
    const stem = attribute('stem', 'vec2')
    const lot = attribute('normal', 'vec3')
    const ink = attribute('color', 'vec4')
    const dye = varyingProperty('vec4', 'v_wand_dye')
    const shine = varyingProperty('vec4', 'v_wand_shine')
    const place = (roots: any, poses: any, last: boolean, shadow: boolean) => {
      const at = int(stem.x.add(0.5)).toVar()
      const foot = roots.element(at).toVar()
      const lean = poses.element(at).toVar()
      const p = vec3(positionGeometry).toVar()
      const spot = vec3(foot.xyz).toVar()
      const kind = stem.y
      const wooden = () => {
        const { spot: out, facing } = bowed(p, lean)
        spot.addAssign(out().mul(foot.w))
        if (last) normalLocal.assign(facing(lot).normalize())
      }
      if (shadow) {
        If(kind.lessThan(2.5), wooden)
        return spot
      }
      const run = runs.element(at).toVar()
      If(kind.lessThan(2.5), wooden)
        .ElseIf(kind.lessThan(3.5), () => {
          const out = cameraPosition.xz.sub(foot.xz).toVar()
          const far = length(out).max(0.1).toVar()
          const to = out.div(far).toVar()
          const grow = far.div(NAME_FAR).clamp(0.9, 2.6).mul(run.y).toVar()
          const x = p.x.mul(grow).add(lot.x).toVar()
          spot.addAssign(vec3(to.y.mul(x).add(to.x.mul(0.3)), p.y.mul(grow).add(lean.w.mul(NAME_AT)).add(sin(uTime.mul(1.3).add(stem.x)).mul(0.05)), to.x.mul(x).negate().add(to.y.mul(0.3))))
          if (last) normalLocal.assign(vec3(to.x, 0, to.y))
        })
        .Else(() => {
          const t = fract(lot.x.add(run.w.mul(lot.z))).toVar()
          const turn = t.mul(TURNS * Math.PI * 2).add(lot.x.mul(40)).toVar()
          const wide = lot.y.mul(mix(1, 0.6, t)).mul(run.z.mul(0.35).add(0.65)).toVar()
          const { spot: out } = bowed(vec3(cos(turn).mul(wide), t.mul(lean.w).mul(1.06), sin(turn).mul(wide)).toVar(), lean)
          const size = sin(t.mul(Math.PI)).max(0).pow(0.6).mul(run.z).mul(length(cameraPosition.sub(foot.xyz)).div(18).clamp(1, 3))
          spot.addAssign(out().mul(foot.w).add(p.mul(size)))
          if (last) normalLocal.assign(vec3(0, 1, 0))
        })
      if (!last) return spot
      const looks = tones.element(at).toVar()
      const u = p.y.div(lean.w).toVar()
      const many = select(stem.x.sub(bow).abs().lessThan(0.5), rainbow(select(kind.lessThan(2.5), u, p.x.mul(0.4)).sub(uTime.mul(0.35))).mul(1.2), looks.rgb).toVar()
      const awake = looks.w.min(1).toVar()
      const slow = fract(uTime.mul(0.17).add(stem.x.mul(0.37))).mul(1.7).sub(0.35)
      const beat = exp(u.sub(slow).pow2().mul(-60)).mul(0.9).add(exp(u.sub(run.x).pow2().mul(-34)).mul(3.4)).add(0.34)
      dye.assign(ink)
      shine.assign(vec4(ink.rgb.mul(select(stem.x.sub(quill).abs().lessThan(0.5), 0.42, 0.14)), 0))
      If(kind.greaterThan(TIP - 0.5), () => {
        dye.assign(vec4(many.mul(select(kind.lessThan(TIP + 0.5), 1, 0.3)), 1))
        shine.assign(vec4(many.mul(select(kind.lessThan(TIP + 0.5), looks.w, select(kind.lessThan(VEIN + 0.5), beat.mul(awake), select(kind.lessThan(LETTER + 0.5), 1.5, 2.6)))), select(kind.lessThan(TIP + 0.5), looks.w, 0)))
      })
      return spot
    }
    const material = painted({ rough: 0.62 })
    material.name = 'wands'
    material.positionNode = moving(
      () => place(root, pose, true, false),
      () => place(was, bent, false, false)
    )
    ;(material as any).castShadowPositionNode = Fn(() => place(root, pose, false, true))()
    material.maskNode = interleavedGradientNoise(screenCoordinate.xy).lessThan(smoothstep(THIN, THICK, length(positionView)))
    material.colorNode = dye.rgb
    material.aoNode = dye.a
    material.emissiveNode = Fn(() => {
      const facing = dot(normalView, positionViewDirection).toVar()
      const ball = shine.rgb.mul(facing.max(0).mul(0.8).add(0.5)).add(vec3(1).mul(facing.max(0).pow(5)).mul(shine.w.mul(0.45)))
      return select(shine.w.greaterThan(0.001), ball, shine.rgb)
    })()
    return material
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    ;(this.mesh.material as { dispose(): void }).dispose()
  }
}
