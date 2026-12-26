import { Group, MeshBasicNodeMaterial, Quaternion, type Material, type Object3D } from 'three/webgpu'
import { varyingProperty, vec3 } from 'three/tsl'
import { painted } from '../core/paint'
import type { Ctx } from '../core/context'
import type { Tier } from '../types'
import { Crowd } from './crowd'
import { FLAT, shapeOf, type ShapeName } from './shapes'
import type { Tone } from './tones'

export type BitName = ShapeName | `${ShapeName}*`

export interface Toss {
  shape: BitName
  count: number
  x: number
  y: number
  z: number
  colors: readonly Tone[]
  spread?: number
  out?: number
  up?: number
  lift?: number
  vx?: number
  vy?: number
  vz?: number
  size?: number
  vary?: number
  life?: number
  gravity?: number
  drag?: number
  spin?: number
  bounce?: number
  end?: number
}

const ROOM: Record<Tier, number> = { low: 70, medium: 130, high: 200, ultra: 260 }
const POP = 0.1
const FADE = 0.55
const TAU = Math.PI * 2
const glows = (name: BitName): name is `${ShapeName}*` => name.endsWith('*')

const curve = (k: number, end: number) => {
  if (k < POP) {
    const t = k / POP
    return t * (2.1 - 1.1 * t)
  }
  if (k < FADE) return 1
  const t = (k - FADE) / (1 - FADE)
  return 1 + (end - 1) * t * t * (3 - 2 * t)
}

class Swarm {
  readonly crowd: Crowd
  readonly flat: boolean
  live = 0
  #top = 0
  #room: number
  #place: Float32Array
  #speed: Float32Array
  #axis: Float32Array
  #form: Float32Array
  #law: Float32Array
  #q = new Quaternion()

  constructor(name: string, shape: ShapeName, material: Material, room: number, shadow: boolean) {
    this.#room = room
    this.flat = FLAT.has(shape)
    this.crowd = new Crowd(`bits ${name}`, shapeOf(shape), material, room, { tinted: true, shadow })
    this.crowd.mesh.visible = false
    this.crowd.mesh.receiveShadow = false
    this.#place = new Float32Array(room * 3)
    this.#speed = new Float32Array(room * 3)
    this.#axis = new Float32Array(room * 3)
    this.#form = new Float32Array(room * 5)
    this.#law = new Float32Array(room * 4)
  }

  toss(o: Toss, count: number) {
    const { spread = 0.2, out = 3, up = 4, lift = 0, vx = 0, vy = 0, vz = 0, size = 0.3, vary = 0.4, life = 0.9, gravity = 9, drag = 1.2, spin = 6, bounce = 0, end = 0 } = o
    let slot = 0
    for (let n = 0; n < count; n++) {
      while (slot < this.#room && this.#form[slot * 5 + 1] > 0) slot++
      if (slot >= this.#room) return
      const i = slot++
      const turn = (n / count) * TAU + Math.random() * 0.9
      const wide = Math.sqrt(Math.random())
      const strong = 0.6 + Math.random() * 0.6
      const p = i * 3
      this.#place[p] = o.x + Math.cos(turn) * wide * spread
      this.#place[p + 1] = o.y + (Math.random() - 0.3) * spread + lift
      this.#place[p + 2] = o.z + Math.sin(turn) * wide * spread
      this.#speed[p] = Math.cos(turn) * out * strong + vx
      this.#speed[p + 1] = up * strong + vy
      this.#speed[p + 2] = Math.sin(turn) * out * strong + vz
      const a = Math.random() * TAU
      const h = Math.random() * 2 - 1
      const r = Math.sqrt(1 - h * h)
      this.#axis[p] = Math.cos(a) * r
      this.#axis[p + 1] = h
      this.#axis[p + 2] = Math.sin(a) * r
      const f = i * 5
      this.#form[f] = 0
      this.#form[f + 1] = life * (0.75 + Math.random() * 0.5)
      this.#form[f + 2] = size * (1 - vary + Math.random() * vary * 2)
      this.#form[f + 3] = Math.random() * TAU
      this.#form[f + 4] = (Math.random() < 0.5 ? -1 : 1) * spin * (0.5 + Math.random() * 0.8)
      const l = i * 4
      this.#law[l] = gravity
      this.#law[l + 1] = drag
      this.#law[l + 2] = bounce
      this.#law[l + 3] = end
      const [red, green, blue] = o.colors[Math.floor(Math.random() * o.colors.length)]
      this.crowd.tint(i, red, green, blue)
      this.live++
      if (i >= this.#top) this.#top = i + 1
    }
  }

  step(dt: number, ctx: Ctx) {
    const { mesh } = this.crowd
    if (!this.live) {
      if (mesh.visible) mesh.visible = false
      return
    }
    mesh.visible = true
    const { quaternion: eye } = ctx.camera
    let top = 0
    for (let i = 0; i < this.#top; i++) {
      const f = i * 5
      const life = this.#form[f + 1]
      if (life <= 0) continue
      const age = (this.#form[f] += dt)
      if (age >= life) {
        this.#form[f + 1] = 0
        this.crowd.hide(i)
        this.live--
        continue
      }
      top = i + 1
      const p = i * 3
      const l = i * 4
      const keep = Math.exp(-this.#law[l + 1] * dt)
      this.#speed[p] *= keep
      this.#speed[p + 1] = this.#speed[p + 1] * keep - this.#law[l] * dt
      this.#speed[p + 2] *= keep
      this.#place[p] += this.#speed[p] * dt
      this.#place[p + 1] += this.#speed[p + 1] * dt
      this.#place[p + 2] += this.#speed[p + 2] * dt
      const size = this.#form[f + 2] * curve(age / life, this.#law[l + 3])
      const bounce = this.#law[l + 2]
      if (bounce && this.#speed[p + 1] < 0) {
        const floor = ctx.ground.height(this.#place[p], this.#place[p + 2]) + size * 0.4
        if (this.#place[p + 1] < floor) {
          this.#place[p + 1] = floor
          this.#speed[p + 1] *= -bounce
          this.#speed[p] *= 0.7
          this.#speed[p + 2] *= 0.7
          this.#form[f + 4] *= 0.7
        }
      }
      const angle = (this.#form[f + 3] += this.#form[f + 4] * dt)
      const half = angle / 2
      const s = Math.sin(half)
      const c = Math.cos(half)
      const q = this.#q
      if (this.flat) q.set(eye.x * c + eye.y * s, eye.y * c - eye.x * s, eye.z * c + eye.w * s, eye.w * c - eye.z * s)
      else q.set(this.#axis[p] * s, this.#axis[p + 1] * s, this.#axis[p + 2] * s, c)
      this.crowd.pose(i, this.#place[p], this.#place[p + 1], this.#place[p + 2], q, size)
    }
    this.#top = top
    this.crowd.commit()
  }

  clear() {
    this.#form.fill(0)
    this.live = this.#top = 0
    this.crowd.clear()
  }
}

export class Bits {
  readonly group = new Group()
  share = 1
  #ctx: Ctx
  #swarms = new Map<BitName, Swarm>()
  #ready = new Set<BitName>()
  #solid: Material
  #glow: Material
  #enter: (object: Object3D) => Promise<void>

  constructor(ctx: Ctx, enter: (object: Object3D) => Promise<void>) {
    this.#ctx = ctx
    this.#enter = enter
    this.group.name = 'bits'
    const dye = (varyingProperty as any)('vec3', 'vInstanceColor')
    const solid = painted({ rough: 0.75 })
    solid.emissiveNode = dye.mul(0.32)
    const glow = new MeshBasicNodeMaterial({ fog: false })
    glow.colorNode = vec3(2.1)
    this.#solid = solid
    this.#glow = glow
  }

  async prepare(names: readonly BitName[]) {
    const room = ROOM[this.#ctx.quality.tier]
    await Promise.all(
      names.map(async (name) => {
        if (this.#swarms.has(name)) return
        const shape = (glows(name) ? name.slice(0, -1) : name) as ShapeName
        const swarm = new Swarm(name, shape, glows(name) ? this.#glow : this.#solid, room, false)
        this.#swarms.set(name, swarm)
        swarm.crowd.mesh.visible = true
        await this.#enter(swarm.crowd.mesh)
        swarm.crowd.mesh.visible = false
        this.#ready.add(name)
      })
    )
  }

  toss(options: Toss) {
    const swarm = this.#swarms.get(options.shape)
    if (!swarm || !this.#ready.has(options.shape)) return
    swarm.toss(options, Math.max(1, Math.round(options.count * this.share)))
  }

  step(dt: number) {
    for (const swarm of this.#swarms.values()) swarm.step(dt, this.#ctx)
  }

  clear() {
    for (const swarm of this.#swarms.values()) swarm.clear()
  }

  get live() {
    let sum = 0
    for (const swarm of this.#swarms.values()) sum += swarm.live
    return sum
  }
}
