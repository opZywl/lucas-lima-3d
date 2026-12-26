import * as THREE from 'three/webgpu'
import { attribute, cameraPosition, clamp, cos, floor, fract, instanceIndex, length, max, mix, mod, sin, smoothstep, step, vec3 } from './tsl'
import { cards, seedOf, staged, uBreeze, type Air } from './air'
import { tone } from './kits'
import { puffy } from './puffy'

const PUFFS = { low: 4, medium: 6, high: 7, ultra: 8 }
const ROOM = 72
const FAR = 460

export type SmokeKind = 'chimney' | 'fire' | 'steam'

const LOOKS: Record<SmokeKind, { tone: [number, number, number]; girth: number; pace: number }> = {
  chimney: { tone: tone('#fff6ff'), girth: 1, pace: 1 },
  steam: { tone: tone('#ffffff'), girth: 0.85, pace: 1.25 },
  fire: { tone: tone('#8d80bd'), girth: 0.62, pace: 1.2 }
}

export class Smoke {
  readonly mesh: THREE.Mesh
  #vents: THREE.InstancedBufferAttribute
  #looks: THREE.InstancedBufferAttribute
  #tones: THREE.InstancedBufferAttribute
  #geometry: THREE.InstancedBufferGeometry
  #puffs: number
  #count = 0

  constructor(air: Air) {
    this.#puffs = PUFFS[air.ctx.quality.tier]
    const total = ROOM * this.#puffs
    this.#vents = new THREE.InstancedBufferAttribute(new Float32Array(total * 4), 4)
    this.#looks = new THREE.InstancedBufferAttribute(new Float32Array(total * 4), 4)
    this.#tones = new THREE.InstancedBufferAttribute(new Float32Array(total * 3), 3)
    this.#geometry = cards(total, { vent: this.#vents, look: this.#looks, tint: this.#tones }, 53)
    const vent = (attribute as any)('vent', 'vec4')
    const look = (attribute as any)('look', 'vec4')
    const tint = (attribute as any)('tint', 'vec3')
    const seed = seedOf()
    const puffs = this.#puffs
    const material = puffy('smoke', (time) => {
      const size = vent.w
      const life = size.mul(1.6).add(2.6).div(look.y).toVar()
      const order = (mod as any)((instanceIndex as any).toFloat(), puffs).div(puffs)
      const run = time.div(life).add(order).add(look.w).toVar()
      const age = fract(run).toVar()
      const lap = floor(run).toVar()
      const luck = (k: number) => (fract as any)(sin(lap.mul(12.99).add(seed.x.mul(78.2)).add(k)).mul(43758.55))
      const seconds = age.mul(life).toVar()
      const rise = size.mul(2.1).add(0.9).mul(seconds).mul(age.mul(-0.36).add(1)).toVar()
      const wander = vec3(sin(seconds.mul(2.3).add(luck(1).mul(6.28))), 0, cos(seconds.mul(1.9).add(luck(2).mul(6.28)))).mul(size.mul(0.42).mul(age))
      const at = vent.xyz.add(vec3(0, rise, 0)).add((uBreeze as any).mul(seconds.mul(age).mul(0.55))).add(wander).toVar()
      const born = clamp(age.mul(7), 0, 1).toVar()
      const swell = born.mul(mix(1.7, 1, born)).mul(mix(0.62, 1.15, clamp(age.mul(1.8), 0, 1)))
      const away = length(at.sub(cameraPosition)).toVar()
      const girth = size.mul(luck(5).mul(0.35).add(0.82)).mul(look.x).mul(swell).mul(smoothstep(1, 0.56, age)).toVar()
      const kept = girth.mul(smoothstep(girth.mul(0.8), girth.mul(1.9).add(0.4), away)).mul(step(away, FAR)).mul(max(away.div(150), 1))
      const warm = vec3(1, 0.42, 0.2)
      return { at, size: kept, tone: mix(tint, warm, look.z.mul(smoothstep(0.32, 0, age))), glow: look.z.mul(smoothstep(0.3, 0, age)).mul(0.9).add(0.06), turn: luck(6).mul(6.28).add(age.mul(luck(7).sub(0.5)).mul(2.2)) }
    })
    this.mesh = staged(this.#geometry, material, 'smoke', 0)
    this.mesh.receiveShadow = true
    this.#geometry.instanceCount = 0
  }

  add(at: THREE.Vector3, size: number, kind: SmokeKind, phase: number) {
    if (this.#count >= ROOM) return
    const first = this.#count * this.#puffs
    const { tone: colour, girth, pace } = LOOKS[kind]
    for (let i = 0; i < this.#puffs; i++) {
      this.#vents.setXYZW(first + i, at.x, at.y, at.z, size)
      this.#looks.setXYZW(first + i, girth, pace, kind === 'fire' ? 1 : 0, phase)
      this.#tones.setXYZ(first + i, ...colour)
    }
    this.#count++
    this.#vents.needsUpdate = this.#looks.needsUpdate = this.#tones.needsUpdate = true
    this.#geometry.instanceCount = this.#count * this.#puffs
  }

  update() {
    this.mesh.visible = this.#count > 0
  }
}
