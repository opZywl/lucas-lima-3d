import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, DataTexture, DoubleSide, FloatType, Mesh, NearestFilter, RGBAFormat, Sphere, Vector3, type Texture } from 'three/webgpu'
import { Fn, attribute, bool, cos, cross, float, frontFacing, int, ivec2, normalLocal, positionGeometry, sin, texture, textureLoad, varying, varyingProperty, vec2, vec3 } from 'three/tsl'
import { painted } from '../../core/paint.ts'
import { COLS, FAN, LONG, NECK, ROWS } from './drape.ts'
import { edges, hidden, lamplight, starry, type Cloaking } from './veil.ts'

const TALL = 1.86
const FINE = [[40, 18], [18, 8]] as const
const WIDE = COLS + 2
const HIGH = ROWS + 2
const RIDGE = 0.011

function sheet() {
  const points: number[] = []
  const knit: number[] = []
  const index: number[] = []
  const cuts: [number, number][] = []
  for (const [across, down] of FINE) {
    const first = points.length / 3
    const start = index.length
    for (let j = 0; j <= down; j++)
      for (let i = 0; i <= across; i++) {
        const u = (i / across) * (COLS - 1)
        const v = (j / down) * (ROWS - 1)
        const r = NECK + (LONG * v) / (ROWS - 1)
        const a = (u / (COLS - 1) - 0.5) * FAN
        points.push(u, v, 0)
        knit.push(0.5 + Math.sin(a) * r * 0.357, 0.97 - (Math.cos(a) * r - 0.48) * 0.645)
      }
    for (let j = 0; j < down; j++)
      for (let i = 0; i < across; i++) {
        const a = first + j * (across + 1) + i
        const b = a + across + 1
        index.push(a, a + 1, b, a + 1, b + 1, b)
      }
    cuts.push([start, index.length - start])
  }
  return { points: new Float32Array(points), knit: new Float32Array(knit), index, cuts }
}

export class Cape {
  readonly mesh: Mesh
  readonly data = new Float32Array(WIDE * HIGH * 4)
  readonly #texture: DataTexture
  readonly #cuts: [number, number][]
  #level = -1

  constructor(cloak: Texture, cloaking: Cloaking) {
    const net = (this.#texture = new DataTexture(this.data, WIDE, HIGH, RGBAFormat, FloatType))
    net.minFilter = net.magFilter = NearestFilter
    net.wrapS = net.wrapT = ClampToEdgeWrapping
    net.generateMipmaps = false
    net.needsUpdate = true
    const { points, knit, index, cuts } = sheet()
    this.#cuts = cuts
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(points, 3))
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(points.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
    geometry.setAttribute('knit', new BufferAttribute(knit, 2))
    geometry.setIndex(index)
    geometry.boundingSphere = new Sphere(new Vector3(0, 0.8, 0), 1.9)
    const material: any = painted({ rough: 0.92 })
    material.name = 'gloam cape'
    material.side = DoubleSide
    const spot: any = varyingProperty('vec3', 'v_cape_spot')
    const patch: any = varying(attribute('knit', 'vec2') as any, 'v_cape_knit')
    material.positionNode = Fn(() => {
      const at: any = (positionGeometry as any).xy
      const cell: any = at.min(vec2(COLS - 1.001, ROWS - 1.001)).floor().toVar()
      const f: any = at.sub(cell).toVar()
      const weights = (t: any) => {
        const s: any = t.oneMinus()
        return [s.mul(s).mul(s).div(6), t.mul(t).mul(t.mul(3).sub(6)).add(4).div(6), t.mul(t.mul(t.mul(-3).add(3)).add(3)).add(1).div(6), t.mul(t).mul(t).div(6)].map((x: any) => x.toVar())
      }
      const slopes = (t: any) => {
        const s: any = t.oneMinus()
        return [s.mul(s).mul(-0.5), t.mul(t.mul(1.5).sub(2)), t.mul(t.mul(-1.5).add(1)).add(0.5), t.mul(t).mul(0.5)].map((x: any) => x.toVar())
      }
      const [wu, wv, du, dv] = [weights(f.x), weights(f.y), slopes(f.x), slopes(f.y)]
      const place: any = vec3(0).toVar()
      const along: any = vec3(0).toVar()
      const down: any = vec3(0).toVar()
      const x0: any = int(cell.x).toVar()
      const y0: any = int(cell.y).toVar()
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 4; i++) {
          const p: any = (textureLoad as any)(net, ivec2(x0.add(i), y0.add(j))).xyz.toVar()
          place.addAssign(p.mul(wu[i].mul(wv[j])))
          along.addAssign(p.mul(du[i].mul(wv[j])))
          down.addAssign(p.mul(wu[i].mul(dv[j])))
        }
      const normal: any = (cross as any)(down, along).normalize().toVar()
      const deep: any = at.y.div(ROWS - 1).toVar()
      const beat: any = at.x.mul(2.63).add((sin as any)(at.x.mul(0.9)).mul(0.8)).add(at.y.mul(0.13)).toVar()
      const size: any = deep.mul(deep.oneMinus().mul(0.4).add(1)).mul(RIDGE)
      const lean: any = (cos as any)(beat).mul(size).mul(2.63).div(along.length().max(0.02))
      normalLocal.assign(normal.sub(along.normalize().mul(lean)).normalize())
      const out: any = place.add(normal.mul((sin as any)(beat).mul(size))).toVar()
      spot.assign(out)
      return out
    })() as any
    const state = hidden(cloaking, spot.y.div(TALL).clamp(0, 1), spot)
    const outside: any = (frontFacing as any).toVar()
    const cloth: any = (texture(cloak, patch) as any).rgb
    material.maskNode = state.mask
    material.maskShadowNode = bool(true)
    material.colorNode = cloth.mul(state.seen.and(outside).select(float(1), float(0)))
    material.emissiveNode = Fn(() => {
      const { seam, ghost } = edges(state)
      const live: any = outside.select(lamplight(cloaking, cloth), starry(cloaking)).add(seam)
      return live.mul(state.seen.select(float(1), float(0))).add(ghost)
    })() as any
    const mesh = (this.mesh = new Mesh(geometry, material))
    mesh.name = 'gloam cape'
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.matrixAutoUpdate = false
    mesh.frustumCulled = false
    this.level(0)
  }

  level(n: number) {
    if (n === this.#level) return
    this.#level = n
    this.mesh.geometry.setDrawRange(...this.#cuts[n])
  }

  wear(x: number, y: number, z: number) {
    this.#texture.needsUpdate = true
    this.mesh.matrix.makeTranslation(x, y, z)
    this.mesh.matrixWorldNeedsUpdate = true
  }

  dispose() {
    this.#texture.dispose()
    this.mesh.geometry.dispose()
    ;(this.mesh.material as any).dispose()
  }
}
