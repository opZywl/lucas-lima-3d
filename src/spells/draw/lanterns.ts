import { BufferAttribute, InstancedBufferGeometry, Mesh, Sphere, Vector3, Vector4 } from 'three/webgpu'
import * as tsl from 'three/tsl'
import { painted } from '../../core/paint.ts'
import type { Sight } from '../../core/sight.ts'
import { sharedArray, uTime } from '../../core/uniforms.ts'
import { clamp } from '../../happenings/ease.ts'
import { moving } from '../../weather/air.ts'
import type { Lamp } from '../aloft/lamps.ts'
import type { Shelf } from './books.ts'
import { tint } from './tones.ts'

const { abs, attribute, cos, instanceIndex, int, mix, normalLocal, positionGeometry, select, sin, smoothstep, varyingProperty, vec3, vec4 } = tsl as any

const ROW = 4
const WAS = 2
const LEAN = 0.16
const MOST = 0.42
const PIVOT = 1.1
const PAPERS = ['#ffffff', '#ffe1d2', '#fff3b8', '#ffd0e2'].map(tint)

export class Lanterns {
  readonly mesh: Mesh<InstancedBufferGeometry>
  #rows: Vector4[]
  #before: Vector4[]
  #count = 0

  constructor(moulds: Shelf, most: number) {
    this.#rows = Array.from({ length: most * ROW }, () => new Vector4(0, -900, 0, 1))
    this.#before = Array.from({ length: most * 2 }, () => new Vector4(0, -900, 0, 0))
    const { place, normal, ink, index } = moulds.get('lantern')!
    const geometry = new InstancedBufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(place, 3))
    geometry.setAttribute('normal', new BufferAttribute(normal, 3))
    geometry.setAttribute('color', new BufferAttribute(ink, 4, true))
    geometry.setIndex(new BufferAttribute(index, 1))
    geometry.instanceCount = most
    geometry.boundingSphere = new Sphere(new Vector3(), 1e5)
    this.mesh = new Mesh(geometry, this.#material())
    this.mesh.name = 'lanterns'
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
  }

  get triangles() {
    return (this.mesh.geometry.index!.count / 3) * this.mesh.geometry.instanceCount
  }

  begin() {
    this.#count = 0
  }

  add({ at, go, size, turn, glow }: Lamp, slot: number, veil: number, sight: Sight) {
    const spot = this.#before[slot * 2]
    const lean = this.#before[slot * 2 + 1]
    const { x, y, z, w } = spot
    const { x: sideways, y: along } = lean
    spot.set(at.x, at.y, at.z, size * veil)
    lean.set(clamp(-go.x * LEAN, -MOST, MOST), clamp(-go.z * LEAN, -MOST, MOST), turn, glow)
    if (!sight.sees(at.x, at.y, at.z, 1.6)) return
    const row = this.#count++ * ROW
    const paper = slot % PAPERS.length
    this.#rows[row].copy(spot)
    this.#rows[row + 1].copy(lean)
    if (w) {
      this.#rows[row + WAS].set(x, y, z, w)
      this.#rows[row + WAS + 1].set(sideways, along, paper, 0)
    } else {
      this.#rows[row + WAS].copy(spot)
      this.#rows[row + WAS + 1].set(lean.x, lean.y, paper, 0)
    }
  }

  end() {
    this.mesh.geometry.instanceCount = this.#count
    this.mesh.visible = this.#count > 0
  }

  #material() {
    const rows = sharedArray(this.#rows) as any
    const dye = varyingProperty('vec4', 'v_lantern_dye')
    const shine = varyingProperty('float', 'v_lantern_shine')
    const place = (first: number, last: boolean) => {
      const at = int(instanceIndex).mul(ROW).toVar()
      const seat = rows.element(at.add(first)).toVar()
      const lean = rows.element(at.add(first + 1)).toVar()
      const mood = rows.element(at.add(1)).toVar()
      const p = vec3(positionGeometry).toVar()
      const s = sin(mood.z).toVar()
      const c = cos(mood.z).toVar()
      const spun = (v: any) => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)))
      const hung = p.y.oneMinus().add(PIVOT - 1).toVar()
      const loose = p.y.add(0.02).min(0).mul(sin((uTime as any).mul(2.6).add(mood.z)).mul(0.3))
      const spot = spun(p).add(vec3(lean.x.mul(hung).add(loose), 0, lean.y.mul(hung))).toVar()
      if (last) {
        const ink = attribute('color', 'vec4')
        const paper = smoothstep(0.045, 0.14, p.y).mul(smoothstep(0.9, 0.8, p.y)).toVar()
        const belly = abs(p.y.sub(0.36)).mul(-1.3).add(1.2)
        normalLocal.assign(spun(vec3(attribute('normal', 'vec3'))).normalize())
        const kind = rows.element(at.add(WAS + 1)).z
        const sheet = PAPERS.slice(1).reduce((all, tone, i) => select(kind.greaterThan(i + 0.5), vec3(...tone), all), vec3(...PAPERS[0]))
        dye.assign(vec4(ink.rgb.mul(mix(vec3(1), sheet, paper)), ink.a))
        shine.assign(paper.mul(belly).mul(mood.w).add(0.08))
      }
      return spot.mul(seat.w).add(seat.xyz)
    }
    const material = painted({ rough: 0.8 })
    material.name = 'lanterns'
    material.positionNode = moving(
      () => place(0, true),
      () => place(WAS, false)
    )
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
