import { BufferAttribute, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, Sphere, Vector3 } from 'three/webgpu'
import { Fn, attribute, cos, float, mix, positionGeometry, sin, smoothstep, varying, varyingProperty, vec2, vec3 } from 'three/tsl'
import { uShadeHigh } from '../../core/paint.ts'
import { uSunColor, uTime } from '../../core/uniforms.ts'
import { swellAt } from '../../water/swell.ts'

const CELLS = 2
const LEVEL = 0
const REACH = 300

export class Foam {
  readonly mesh: Mesh
  readonly most: number
  time = 0
  readonly eye = { x: 0, z: 0 }
  #geometry = new InstancedBufferGeometry()
  #sets: InstancedBufferAttribute[]
  #next = 0
  #from = -1
  #to = -1
  #last = -1e3

  constructor(most: number, depthAt: (xz: any) => any) {
    this.most = most
    const points: number[] = []
    const index: number[] = []
    for (let i = 0; i <= CELLS; i++) for (let j = 0; j <= CELLS; j++) points.push((j / CELLS) * 2 - 1, 0, (i / CELLS) * 2 - 1)
    for (let i = 0; i < CELLS; i++) {
      for (let j = 0; j < CELLS; j++) {
        const a = i * (CELLS + 1) + j
        index.push(a, a + CELLS + 1, a + 1, a + 1, a + CELLS + 1, a + CELLS + 2)
      }
    }
    const geometry = this.#geometry
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(points), 3))
    geometry.setIndex(index)
    this.#sets = ['foamAt', 'foamBy'].map((name) => {
      const set = new InstancedBufferAttribute(new Float32Array(most * 4).fill(name === 'foamAt' ? 0 : -1e3), 4)
      set.setUsage(DynamicDrawUsage)
      geometry.setAttribute(name, set)
      return set
    })
    geometry.boundingSphere = new Sphere(new Vector3(), 1e5)
    geometry.instanceCount = most
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: DoubleSide })
    material.forceSinglePass = true
    material.name = 'hunters foam'
    material.polygonOffset = true
    material.polygonOffsetFactor = -1
    material.polygonOffsetUnits = -2
    const at: any = attribute('foamAt', 'vec4')
    const by: any = attribute('foamBy', 'vec4')
    const corner: any = positionGeometry
    const spot: any = varying(corner.xz, 'v_foam_spot')
    const life: any = varyingProperty('vec3', 'v_foam_life')
    material.positionNode = Fn(() => {
      const age = (uTime as any).sub(by.x).div(by.y).toVar()
      const alive = age.greaterThanEqual(0).and(age.lessThan(1))
      const grown = mix(float(0.35), float(1), age.oneMinus().max(0).pow(2.2).oneMinus()).mul(at.z).toVar()
      const c = cos(at.w)
      const s = sin(at.w)
      const local = vec2(corner.x.mul(by.z), corner.z).mul(grown).toVar()
      const xz = at.xy.add(vec2(local.x.mul(c).add(local.y.mul(s)), local.y.mul(c).sub(local.x.mul(s)))).toVar()
      life.assign(vec3(age, by.w, at.x.add(at.y)))
      return alive.select(vec3(xz.x, swellAt(xz, float(LEVEL), depthAt(xz)).add(LEVEL + 0.07), xz.y), vec3(at.x, -500, at.y))
    })() as any
    material.colorNode = mix((uSunColor as any).mul(0.2), vec3(1), 0.12).add((uShadeHigh as any).mul(0.95)).clamp(0, 1) as any
    material.opacityNode = Fn(() => {
      const away = spot.length().toVar()
      const seed = life.z.mul(1.7).toVar()
      const wide = sin(spot.x.mul(4.1).add(seed)).mul(sin(spot.y.mul(3.7).sub(seed.mul(1.3)))).toVar()
      const fine = sin(spot.x.mul(11.3).sub(seed.mul(2.1)).add(wide.mul(2))).mul(sin(spot.y.mul(10.1).add(seed.mul(0.7)).add(wide.mul(1.6)))).toVar()
      const edge = away.add(wide.mul(0.13)).add(fine.mul(0.05)).toVar()
      const rim = smoothstep(0.98, 0.88, edge)
      const hole = life.x.mul(1.1).sub(0.2)
      const ring = smoothstep(hole.sub(0.05), hole.add(0.07), edge)
      const crumb = fine.mul(0.32).add(wide.mul(0.3)).add(0.62).add(edge.oneMinus().mul(0.3))
      const churn = smoothstep(life.x.mul(1.25).sub(0.12), life.x.mul(1.25).add(0.03), crumb)
      return rim.mul(life.y.lessThan(0).select(ring, churn)).mul(life.y.abs()).mul(smoothstep(1, 0.6, life.x))
    })() as any
    this.mesh = new Mesh(geometry, material)
    this.mesh.name = 'hunters foam'
    this.mesh.frustumCulled = false
    this.mesh.matrixAutoUpdate = false
    this.mesh.renderOrder = -17
  }

  add(x: number, z: number, size: number, life: number, alpha = 0.7, long = 1, yaw = 0, wait = 0) {
    if (Math.hypot(x - this.eye.x, z - this.eye.z) > REACH) return
    const i = this.#next
    this.#next = (i + 1) % this.most
    const o = i * 4
    const [at, by] = this.#sets
    at.array[o] = x
    at.array[o + 1] = z
    at.array[o + 2] = size
    at.array[o + 3] = yaw
    by.array[o] = this.time + wait
    by.array[o + 1] = life
    by.array[o + 2] = long
    by.array[o + 3] = alpha
    if (this.#from < 0) this.#from = i
    this.#to = i
    this.#last = Math.max(this.#last, this.time + wait + life)
  }

  flush() {
    this.mesh.visible = this.time < this.#last
    if (this.#from < 0) return
    for (const set of this.#sets) {
      if (this.#to >= this.#from) set.addUpdateRange(this.#from * 4, (this.#to - this.#from + 1) * 4)
      else {
        set.addUpdateRange(this.#from * 4, (this.most - this.#from) * 4)
        set.addUpdateRange(0, (this.#to + 1) * 4)
      }
      set.needsUpdate = true
    }
    this.#from = -1
  }

  dispose() {
    this.mesh.removeFromParent()
    this.#geometry.dispose()
    ;(this.mesh.material as MeshBasicNodeMaterial).dispose()
  }
}
