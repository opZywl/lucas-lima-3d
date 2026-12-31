import { AddEquation, BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicNodeMaterial, OneFactor, OneMinusSrcAlphaFactor, Sphere, Vector3 } from 'three/webgpu'
import { Fn, attribute, exp, float, length, mix, sin, smoothstep, uniform, varying, vec2, vec3, vec4 } from 'three/tsl'
import type { Ground } from '../shove.ts'

const MOST = 48
const LIFE = 15
const WIDE = 0.115
const LONG = 0.2
const POOL = 2.2
const GRID = 10
const LIFT = 0.03
const FIRST = MOST * 4
const COUNT = FIRST + (GRID + 1) ** 2
const RANGES = 24

export class Prints {
  readonly mesh: Mesh
  readonly now = uniform(0)
  readonly power = uniform(0)
  last = -99
  #time = 0
  #next = 0
  readonly #ground: Ground
  readonly #seat: BufferAttribute
  readonly #mark: BufferAttribute

  constructor(ground: Ground) {
    this.#ground = ground
    const seat = (this.#seat = new BufferAttribute(new Float32Array(COUNT * 3), 3))
    const mark = (this.#mark = new BufferAttribute(new Float32Array(COUNT * 4), 4))
    seat.setUsage(DynamicDrawUsage)
    mark.setUsage(DynamicDrawUsage)
    const index: number[] = []
    for (let i = 0; i < MOST; i++) {
      for (let k = 0; k < 4; k++) mark.setXYZW(i * 4 + k, k === 1 || k === 2 ? 1 : -1, k > 1 ? 1 : -1, -99, 1)
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
    }
    for (let j = 0; j <= GRID; j++)
      for (let i = 0; i <= GRID; i++) {
        mark.setXYZW(FIRST + j * (GRID + 1) + i, (i / GRID) * 2 - 1, (j / GRID) * 2 - 1, 0, 0)
        if (i === GRID || j === GRID) continue
        const a = FIRST + j * (GRID + 1) + i
        index.push(a, a + 1, a + GRID + 2, a, a + GRID + 2, a + GRID + 1)
      }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', seat)
    geometry.setAttribute('mark', mark)
    geometry.setIndex(index)
    geometry.boundingSphere = new Sphere(new Vector3(), 1e5)
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -10 })
    material.name = 'gloam prints'
    material.forceSinglePass = true
    material.blending = CustomBlending
    material.blendEquation = AddEquation
    material.blendSrc = material.blendSrcAlpha = OneFactor
    material.blendDst = material.blendDstAlpha = OneMinusSrcAlphaFactor
    const spot: any = varying(attribute('mark', 'vec4') as any, 'v_keeper_mark')
    material.colorNode = Fn(() => {
      const age: any = (this.now as any).sub(spot.z).max(0).toVar()
      const pool: any = spot.w.abs().lessThan(0.5).toVar()
      const far: any = (length as any)(spot.xy).clamp(0, 1).toVar()
      const warm: any = far.oneMinus().mul(far.oneMinus()).mul((smoothstep as any)(0, 0.16, far).mul(0.5).add(0.5))
      const at: any = spot.xy.mul(vec2(WIDE, LONG)).mul((exp as any)(age.mul(-14)).mul(0.7).add(1)).toVar()
      const sole: any = (length as any)(at.sub(vec2(spot.w.mul(-0.007), 0.055)).div(vec2(0.068, 0.105)))
      const heel: any = (length as any)(at.sub(vec2(0, -0.112)).div(vec2(0.05, 0.052)))
      const shape: any = (smoothstep as any)(1, 0.8, sole).max((smoothstep as any)(1, 0.74, heel)).toVar()
      const tread: any = (smoothstep as any)(-0.1, 0.5, (sin as any)(at.y.mul(190).add(at.x.mul(spot.w).mul(40)))).mul(0.45).add(0.55)
      const fade: any = (smoothstep as any)(LIFE, LIFE * 0.5, age).toVar()
      const young: any = (exp as any)(age.mul(-0.9)).toVar()
      const mint: any = mix(vec3(0.1, 0.62, 0.42), vec3(0.55, 1, 0.78), young).mul(young.mul(1.3).add(0.2)).mul(tread)
      const step: any = vec4(mint.mul(shape), shape.mul(0.55)).mul(fade)
      return pool.select(vec4(vec3(1, 0.56, 0.2).mul(warm).mul(this.power as any).mul(0.34), float(0)), step)
    })() as any
    const mesh = (this.mesh = new Mesh(geometry, material))
    mesh.name = 'gloam prints'
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
    mesh.renderOrder = 3
  }

  #touch(set: BufferAttribute, first: number, count: number) {
    if (set.updateRanges.length > RANGES) {
      set.clearUpdateRanges()
      set.addUpdateRange(0, set.array.length)
    } else set.addUpdateRange(first * set.itemSize, count * set.itemSize)
    set.needsUpdate = true
  }

  get busy() {
    return this.#time - this.last < LIFE
  }

  stamp(x: number, z: number, yaw: number, side: number) {
    const slot = (this.#next++ % MOST) * 4
    const seat = this.#seat
    const mark = this.#mark
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    for (let k = 0; k < 4; k++) {
      const lx = (k === 1 || k === 2 ? 1 : -1) * WIDE
      const lz = (k > 1 ? -1 : 1) * LONG
      const px = x + lx * c + lz * s
      const pz = z - lx * s + lz * c
      seat.setXYZ(slot + k, px, this.#ground(px, pz) + LIFT, pz)
      mark.setZ(slot + k, this.#time)
      mark.setW(slot + k, side)
    }
    this.last = this.#time
    this.#touch(seat, slot, 4)
    this.#touch(mark, slot, 4)
  }

  step(dt: number) {
    this.#time += dt
    this.now.value = this.#time
  }

  pool(x: number, z: number, power: number) {
    this.power.value = power
    if (power < 0.01) return
    const seat = this.#seat
    const ground = this.#ground
    for (let j = 0; j <= GRID; j++)
      for (let i = 0; i <= GRID; i++) {
        const px = x + ((i / GRID) * 2 - 1) * POOL
        const pz = z + ((j / GRID) * 2 - 1) * POOL
        seat.setXYZ(FIRST + j * (GRID + 1) + i, px, ground(px, pz) + LIFT, pz)
      }
    this.#touch(seat, FIRST, (GRID + 1) ** 2)
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    ;(this.mesh.material as MeshBasicNodeMaterial).dispose()
  }
}
