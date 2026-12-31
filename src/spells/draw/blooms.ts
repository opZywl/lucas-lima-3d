import { BufferAttribute, InstancedBufferGeometry, Mesh, Sphere, Vector3, Vector4 } from 'three/webgpu'
import * as tsl from 'three/tsl'
import type { Assets } from '../../core/assets.ts'
import { painted } from '../../core/paint.ts'
import type { Sight } from '../../core/sight.ts'
import { sharedArray, uCar, uTime } from '../../core/uniforms.ts'
import { loadMoulds } from '../../shores/gear.ts'
import { moving } from '../../weather/air.ts'
import type { Flower } from '../dome/garden.ts'
import { tint } from './tones.ts'

const { Fn, attribute, cos, instanceIndex, int, normalLocal, positionGeometry, select, sin, smoothstep, varyingProperty, vec2, vec3, vec4 } = tsl as any

const ROW = 3
const FAR = 130
const BLOOMS = ['daisy', 'tulip'] as const
const PETALS = ['#ff8fc0', '#ffb08a', '#ffd24a', '#c9a6ff', '#fff0d2'].map(tint)

type Bloom = (typeof BLOOMS)[number]
export type Bed = Awaited<ReturnType<typeof loadMoulds<Bloom>>>

export const bed = (assets: Assets) => loadMoulds<Bloom>(assets, 'spells/bloom.bin')

export class Blooms {
  readonly mesh: Mesh<InstancedBufferGeometry>
  readonly #rows: Vector4[]
  readonly #sizes: Float32Array

  constructor(moulds: Bed, most: number) {
    this.#rows = Array.from({ length: most * ROW }, () => new Vector4(0, -900, 0, 0))
    this.#sizes = new Float32Array(most)
    const geometry = this.#bind(moulds)
    geometry.instanceCount = most
    geometry.boundingSphere = new Sphere(new Vector3(), 1e5)
    this.mesh = new Mesh(geometry, this.#material())
    this.mesh.name = 'blooms'
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
    this.mesh.castShadow = true
    this.mesh.receiveShadow = true
  }

  #bind(moulds: Bed) {
    const place: number[] = []
    const normal: number[] = []
    const ink: number[] = []
    const kind: number[] = []
    const index: number[] = []
    BLOOMS.forEach((name, k) => {
      const mould = moulds.get(name)!
      const base = place.length / 3
      place.push(...mould.place)
      normal.push(...mould.normal)
      ink.push(...mould.ink)
      for (const tinted of mould.tint) kind.push(k, tinted)
      for (const corner of mould.index) index.push(corner + base)
    })
    const geometry = new InstancedBufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(place), 3))
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
    geometry.setAttribute('color', new BufferAttribute(new Uint16Array(ink), 4, true))
    geometry.setAttribute('kind', new BufferAttribute(new Float32Array(kind), 2))
    geometry.setIndex(index)
    return geometry
  }

  update(flowers: readonly Flower[], eye: Vector3, sight: Sight) {
    let n = 0
    flowers.forEach(({ at, yaw, kind, dye, grown }, i) => {
      const before = this.#sizes[i]
      this.#sizes[i] = grown
      if ((grown <= 0 && before <= 0) || (at.x - eye.x) ** 2 + (at.z - eye.z) ** 2 > FAR * FAR || !sight.sees(at.x, at.y, at.z, 4)) return
      const row = n++ * ROW
      const [r, g, b] = PETALS[dye]
      this.#rows[row].set(at.x, at.y, at.z, grown)
      this.#rows[row + 1].set(yaw, kind, before, 0)
      this.#rows[row + 2].set(r, g, b, 0)
    })
    this.mesh.geometry.instanceCount = n
    this.mesh.visible = n > 0
  }

  #material() {
    const rows = sharedArray(this.#rows) as any
    const kind = attribute('kind', 'vec2')
    const dye = varyingProperty('vec4', 'v_bloom_dye')
    const shine = varyingProperty('float', 'v_bloom_shine')
    const place = (last: boolean) => {
      const at = int(instanceIndex).mul(ROW).toVar()
      const seat = rows.element(at).toVar()
      const look = rows.element(at.add(1)).toVar()
      const p = vec3(positionGeometry).toVar()
      const s = sin(look.x).toVar()
      const c = cos(look.x).toVar()
      const spun = (v: any) => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)))
      const size = select(kind.x.sub(look.y).abs().lessThan(0.5), last ? seat.w : look.z, 0)
      const gap = seat.xz.sub((uCar as any).xz).toVar()
      const far = gap.length().max(0.01).toVar()
      const shy = smoothstep(2.8, 0.9, far).mul(0.55)
      const sway = vec2(sin((uTime as any).mul(1.9).add(look.x.mul(5))), cos((uTime as any).mul(1.5).add(look.x.mul(3)))).mul(0.06)
      const lean = gap.div(far).mul(shy).add(sway).mul(p.y.max(0).mul(p.y))
      if (last) {
        const ink = attribute('color', 'vec4')
        normalLocal.assign(spun(vec3(attribute('normal', 'vec3'))).normalize())
        dye.assign(vec4(select(kind.y.greaterThan(0.5), rows.element(at.add(2)).rgb, ink.rgb), ink.a))
        shine.assign(select(kind.y.greaterThan(0.5), 0.3, 0.08))
      }
      return spun(p).add(vec3(lean.x, 0, lean.y)).mul(size).add(seat.xyz)
    }
    const material = painted({ rough: 0.7 })
    material.name = 'blooms'
    material.positionNode = moving(
      () => place(true),
      () => place(false)
    )
    ;(material as any).castShadowPositionNode = Fn(() => place(true))()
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
