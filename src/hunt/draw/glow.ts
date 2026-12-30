import { AdditiveBlending, BufferAttribute, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, Sphere, Vector3 } from 'three/webgpu'
import { Fn, attribute, cameraPosition, cross, cos, float, max, positionGeometry, sin, smoothstep, varying, varyingProperty, vec3, vec4 } from 'three/tsl'
import { uLamp, uNight, uTime } from '../../core/uniforms.ts'
import { clamp } from '../maths.ts'

export const BEAM = 0
export const HALO = 1
export const POOL = 2

const ROUND = 18
const VEIL = 0.96
const THIN = 1 / 64
const RINGS = 5
const FAR = 640
const FADE = 130

function shape() {
  const points: number[] = []
  const index: number[] = []
  const ring = (kind: number, rows: number) => {
    const base = points.length / 3
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= ROUND; j++) points.push(j / ROUND, i / rows, kind)
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < ROUND; j++) {
        const a = base + i * (ROUND + 1) + j
        const b = a + ROUND + 1
        index.push(a, a + 1, b, a + 1, b + 1, b)
      }
    }
  }
  ring(BEAM, RINGS)
  ring(HALO, 1)
  ring(POOL, 2)
  return { points: new Float32Array(points), index }
}

interface Watcher {
  sees(x: number, y: number, z: number, reach: number): boolean
}

export class Glow {
  readonly mesh: Mesh
  readonly most: number
  count = 0
  #geometry = new InstancedBufferGeometry()
  #sets: InstancedBufferAttribute[]
  readonly #eye = { x: 0, y: 1e4, z: 0 }
  #sight: Watcher | null = null

  constructor(most = 48) {
    this.most = most
    const { points, index } = shape()
    const geometry = this.#geometry
    geometry.setAttribute('position', new BufferAttribute(points, 3))
    geometry.setIndex(index)
    this.#sets = ['glowAt', 'glowTo', 'glowTone'].map((name) => {
      const set = new InstancedBufferAttribute(new Float32Array(most * 4), 4)
      set.setUsage(DynamicDrawUsage)
      geometry.setAttribute(name, set)
      return set
    })
    geometry.boundingSphere = new Sphere(new Vector3(), 1e5)
    geometry.instanceCount = 1
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, toneMapped: true })
    material.forceSinglePass = true
    material.name = 'hunters glow'
    const at: any = attribute('glowAt', 'vec4')
    const to: any = attribute('glowTo', 'vec4')
    const dye: any = attribute('glowTone', 'vec4')
    const corner: any = positionGeometry
    const angle = corner.x.mul(Math.PI * 2)
    const along: any = varying(corner.y, 'v_glow_along')
    const kind: any = varying(corner.z, 'v_glow_kind')
    const facing: any = varyingProperty('float', 'v_glow_facing')
    material.positionNode = Fn(() => {
      const mine = corner.z.sub(dye.w).abs().lessThan(0.5)
      const way = vec3(to.xyz).toVar()
      const eye = vec3(cameraPosition).sub(at.xyz).normalize().toVar()
      const beam = corner.z.lessThan(0.5)
      const halo = corner.z.lessThan(1.5)
      const axis = beam.select(way, halo.select(eye, vec3(0, 1, 0))).normalize().toVar()
      const side = cross(axis, axis.y.abs().greaterThan(0.95).select(vec3(1, 0, 0), vec3(0, 1, 0))).normalize().toVar()
      const up = cross(side, axis).toVar()
      const out = side.mul(cos(angle)).add(up.mul(sin(angle))).toVar()
      const length = to.w
      const wide = at.w
      const spot = at.xyz.add(beam.select(axis.mul(length.mul(corner.y)).add(out.mul(wide.mul(corner.y.mul(0.97).add(0.03)))), out.mul(wide.mul(corner.y)))).toVar()
      const view = vec3(cameraPosition).sub(spot).normalize()
      facing.assign(beam.select(out.dot(view).abs(), float(1)))
      return mine.select(spot, at.xyz)
    })() as any
    material.colorNode = Fn(() => {
      const isBeam = kind.lessThan(0.5)
      const isHalo = kind.lessThan(1.5)
      const body = isBeam.select(
        along.oneMinus().max(0).pow(1.7).mul(smoothstep(0.08, 0.95, facing)).mul(0.24),
        isHalo.select(along.oneMinus().max(0).pow(2.4).mul(0.85), (smoothstep(1, 0.15, along) as any).max(0).pow(1.6).mul(0.42))
      )
      const flicker = sin((uTime as any).mul(9.4).add(attribute('glowAt', 'vec4').x as any)).mul(0.05).add(0.97)
      return vec4(dye.xyz.mul(body).mul(flicker).mul(max(uNight as any, uLamp as any).mul(0.86).add(0.14)).div(THIN), THIN)
    })() as any
    this.mesh = new Mesh(geometry, material)
    this.mesh.name = 'hunters glow'
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
    this.mesh.renderOrder = 5
  }

  get eye() {
    return this.#eye
  }

  begin(eye: { readonly x: number; readonly y: number; readonly z: number } = this.#eye, sight: Watcher | null = null) {
    this.count = 0
    this.#sight = sight
    this.#eye.x = eye.x
    this.#eye.y = eye.y
    this.#eye.z = eye.z
  }

  #inside(x: number, y: number, z: number, wide: number, dx: number, dy: number, dz: number, long: number) {
    const size = Math.hypot(dx, dy, dz) || 1
    const ex = this.#eye.x - x
    const ey = this.#eye.y - y
    const ez = this.#eye.z - z
    const t = (ex * dx + ey * dy + ez * dz) / size
    if (t <= 0 || t >= long) return 1
    const off = Math.sqrt(Math.max(0, ex * ex + ey * ey + ez * ez - t * t))
    return 1 - VEIL * clamp(1.5 - off / Math.max(0.4, (wide * t) / long)) * clamp((long - t) / (long * 0.25))
  }

  add(kind: number, x: number, y: number, z: number, wide: number, r: number, g: number, b: number, dx = 0, dy = 0, dz = 0, long = 0) {
    if (this.count >= this.most) return
    const away = Math.hypot(this.#eye.x - x, this.#eye.z - z)
    if (away > FAR || this.#sight?.sees(x, y, z, (kind === BEAM ? long : wide) * 1.2 + 3) === false) return
    const o = this.count++ * 4
    const near = kind === BEAM ? this.#inside(x, y, z, wide, dx, dy, dz, long) : kind === POOL ? 0.16 + 0.84 * clamp((away - wide * 0.9) / (wide * 1.7)) : 1
    const soft = near * clamp((FAR - away) / FADE)
    const [at, to, tone] = this.#sets
    at.array[o] = x
    at.array[o + 1] = y
    at.array[o + 2] = z
    at.array[o + 3] = wide
    to.array[o] = dx
    to.array[o + 1] = dy
    to.array[o + 2] = dz
    to.array[o + 3] = long
    tone.array[o] = r * soft
    tone.array[o + 1] = g * soft
    tone.array[o + 2] = b * soft
    tone.array[o + 3] = kind
  }

  end() {
    this.#geometry.instanceCount = this.count
    this.mesh.visible = this.count > 0
    if (!this.count) return
    for (const set of this.#sets) {
      set.clearUpdateRanges()
      set.addUpdateRange(0, this.count * 4)
      set.needsUpdate = true
    }
  }

  dispose() {
    this.mesh.removeFromParent()
    this.#geometry.dispose()
    ;(this.mesh.material as MeshBasicNodeMaterial).dispose()
  }
}
