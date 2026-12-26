import { DynamicDrawUsage, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, Quaternion, Vector3 } from 'three/webgpu'
import { Fn, attribute, dot, exp, float, length, mix, positionGeometry, positionPrevious, sin, smoothstep, step, varying, vec3, uniform } from 'three/tsl'
import type { Shape3 } from './rules/shells'
import type { Tone } from './tones'

const DRAG = 1.9
const SINK = 2.3

export interface Burst {
  reach: number
  life: number
  size: number
  colors: readonly Tone[]
  facing?: Quaternion
  loose?: number
}

export class Sparks {
  readonly mesh: Mesh
  readonly time = uniform(0)
  readonly gap = uniform(1 / 60)
  readonly room: number
  #parts: InstancedBufferAttribute[]
  #born: Float32Array
  #aim: Float32Array
  #look: Float32Array
  #next = 0
  #until = 0
  #way = new Vector3()

  constructor(room: number) {
    this.room = room
    const source = new IcosahedronGeometry(0.5, 0)
    const geometry = new InstancedBufferGeometry()
    geometry.setAttribute('position', source.attributes.position)
    this.#born = new Float32Array(room * 4).fill(-99)
    this.#aim = new Float32Array(room * 4)
    this.#look = new Float32Array(room * 4)
    this.#parts = [this.#born, this.#aim, this.#look].map((data) => {
      const part = new InstancedBufferAttribute(data, 4)
      part.setUsage(DynamicDrawUsage)
      return part
    })
    ;['born', 'aim', 'look'].forEach((name, i) => geometry.setAttribute(name, this.#parts[i]))
    geometry.instanceCount = room
    const material = new MeshBasicNodeMaterial({ fog: false })
    const born: any = attribute('born', 'vec4')
    const aim: any = attribute('aim', 'vec4')
    const look: any = attribute('look', 'vec4')
    const place = (ago: any) => {
      const age: any = (this.time as any).sub(born.w).sub(ago)
      const k = age.div(aim.w.max(0.01))
      const keep: any = exp(age.mul(-DRAG))
      const run: any = aim.xyz.mul(float(1).sub(keep).div(DRAG)).sub((vec3 as any)(0, age.mul(age).mul(SINK * 0.5), 0))
      const pace: any = aim.xyz.mul(keep).sub((vec3 as any)(0, age.mul(SINK), 0)).toVar()
      const quick: any = length(pace)
      const way = pace.div(quick.max(0.001))
      const live = step(0, age).mul(step(k, 1))
      const blink = mix(float(1), step(-0.1, sin(age.mul(26).add(born.x.mul(7)))), smoothstep(0.52, 0.62, k))
      const size = look.w.mul(smoothstep(0, 0.06, k)).mul(smoothstep(1, 0.5, k)).mul(blink).mul(live)
      const local: any = positionGeometry.mul(size)
      const long = local.add(way.mul(dot(local, way)).mul(quick.mul(0.12).min(2.2)))
      return mix((vec3 as any)(0, -900, 0), born.xyz.add(run).add(long), live)
    }
    material.positionNode = (Fn as any)((builder: any) => {
      const now = place(float(0)).toVar()
      if (builder.needsPreviousData?.()) positionPrevious.assign(place(this.gap))
      return now
    })()
    const share: any = varying((this.time as any).sub(born.w).div(aim.w.max(0.01)))
    const dye: any = varying(look.xyz)
    material.colorNode = dye.mul(mix(3.2, 1.7, smoothstep(0, 0.4, share)) as any)
    this.mesh = new Mesh(geometry, material)
    this.mesh.name = 'sparks'
    this.mesh.frustumCulled = false
  }

  get live() {
    return this.time.value < this.#until
  }

  burst(x: number, y: number, z: number, shape: Shape3, { reach, life, size, colors, facing, loose = 0.08 }: Burst) {
    const first = this.#next
    const now = this.time.value
    shape.forEach(([sx, sy, sz], n) => {
      const i = ((first + n) % this.room) * 4
      const way = this.#way.set(sx, sy, sz)
      if (facing) way.applyQuaternion(facing)
      const push = reach * DRAG * (1 + (Math.random() - 0.5) * loose)
      const last = life * (0.86 + Math.random() * 0.28)
      this.#born[i] = x
      this.#born[i + 1] = y
      this.#born[i + 2] = z
      this.#born[i + 3] = now
      this.#aim[i] = way.x * push
      this.#aim[i + 1] = way.y * push
      this.#aim[i + 2] = way.z * push
      this.#aim[i + 3] = last
      const [r, g, b] = colors[n % colors.length]
      this.#look[i] = r
      this.#look[i + 1] = g
      this.#look[i + 2] = b
      this.#look[i + 3] = size * (0.8 + Math.random() * 0.4)
    })
    const count = Math.min(shape.length, this.room)
    this.#next = (first + count) % this.room
    this.#until = Math.max(this.#until, now + life * 1.2)
    const tail = Math.min(count, this.room - first)
    for (const part of this.#parts) {
      part.addUpdateRange(first * 4, tail * 4)
      if (tail < count) part.addUpdateRange(0, (count - tail) * 4)
      part.needsUpdate = true
    }
  }

  step(dt: number) {
    this.gap.value = dt
    this.time.value += dt
    this.mesh.visible = this.live
  }

  clear() {
    this.#born.fill(-99)
    this.#until = 0
    for (const part of this.#parts) {
      part.clearUpdateRanges()
      part.needsUpdate = true
    }
  }
}
