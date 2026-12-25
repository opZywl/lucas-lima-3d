import * as THREE from 'three/webgpu'
import { Fn, attribute, cameraPosition, float, fract, instanceIndex, length, mix, positionLocal, sin, smoothstep, step, uv, varyingProperty, vec2, vec3, vec4 } from './tsl'
import { uTime } from '../core/uniforms'
import { cards, seedOf, spaced, staged, turned, uBreeze, veil, type Air } from './air'
import { flatPose, frameCell, sixWay, type Sheet } from './sixway'

const PUFFS = { low: 8, medium: 13, high: 19, ultra: 24 }
const ROOM = 72

export type SmokeKind = 'chimney' | 'fire' | 'steam'

export class Smoke {
  readonly mesh: THREE.Mesh
  #vents: THREE.InstancedBufferAttribute
  #looks: THREE.InstancedBufferAttribute
  #geometry: THREE.InstancedBufferGeometry
  #puffs: number
  #count = 0

  constructor(air: Air, sheet: Sheet) {
    this.#puffs = PUFFS[air.ctx.quality.tier]
    const total = ROOM * this.#puffs
    this.#vents = new THREE.InstancedBufferAttribute(new Float32Array(total * 4), 4)
    this.#looks = new THREE.InstancedBufferAttribute(new Float32Array(total * 4), 4)
    this.#geometry = cards(total, { vent: this.#vents, look: this.#looks }, 53)
    const vent = (attribute as any)('vent', 'vec4')
    const look = (attribute as any)('look', 'vec4')
    const seed = seedOf()
    const right = varyingProperty('vec3', 'smokeRight') as any
    const up = varyingProperty('vec3', 'smokeUp') as any
    const towards = varyingProperty('vec3', 'smokeTowards') as any
    const traits = varyingProperty('vec4', 'smokeTraits') as any
    const warm = varyingProperty('vec3', 'smokeWarm') as any
    const puffs = float(this.#puffs)

    const material = veil(air.ctx)
    material.positionNode = (Fn as any)(() => {
      const size = vent.w
      const life = size.mul(1.3).add(3.6).toVar()
      const order = (instanceIndex as any).toFloat().mod(puffs).div(puffs)
      const age = fract((uTime as any).div(life).add(order).add(look.w)).toVar()
      const cycle = (uTime as any).div(life).add(order).add(look.w).floor()
      const luck = (k: number) => (fract as any)(sin(cycle.mul(12.99).add(seed.x.mul(78.2)).add(k)).mul(43758.55))
      const seconds = age.pow(1.3).mul(life).toVar()
      const lift = size.mul(1.15).add(0.45)
      const rise = lift.mul(seconds).mul(age.mul(-0.32).add(1)).toVar()
      const push = age.pow(1.35).mul(life).mul(0.62)
      const curl = vec3(sin((uTime as any).mul(0.7).add(rise.mul(0.9)).add(look.w.mul(50))), 0, sin((uTime as any).mul(0.58).add(rise.mul(0.75)).add(look.w.mul(90)))).mul(age.mul(size).mul(0.9))
      const scatter = vec3(luck(1).sub(0.5), luck(2).sub(0.5).mul(0.6), luck(3).sub(0.5)).mul(age.mul(1.5).add(0.12)).mul(size)
      const at = vent.xyz.add(vec3(0, rise, 0)).add((uBreeze as any).mul(push)).add(curl).add(scatter).toVar()
      const pose = flatPose(at, cameraPosition)
      const away = length(at.sub(cameraPosition)).toVar()
      const girth = size.mul(mix(float(0.36), float(2.05), age.pow(0.85))).mul(luck(5).mul(0.5).add(0.75)).toVar()
      const angle = luck(6).sub(0.5).mul(1.5).add(age.mul(luck(7).sub(0.5)).mul(1.4)).toVar()
      const flip = step(0.5, luck(8)).mul(2).sub(1)
      const c = angle.cos()
      const s = angle.sin()
      right.assign(pose.right.mul(c).add(pose.up.mul(s)).mul(flip))
      up.assign(pose.up.mul(c).sub(pose.right.mul(s)))
      towards.assign(pose.towards)
      const fade = smoothstep(0, 0.05, age).mul(smoothstep(1, 0.3, age)).mul(smoothstep(girth.mul(0.6), girth.mul(1.6), away)).mul(smoothstep(520, 380, away))
      traits.assign(vec4(mix(float(9), float(60), age.pow(0.75)), fade.mul(look.y), air.sun(at), look.z))
      warm.assign(air.lamps(at).mul(0.05).add(vec3(1, 0.36, 0.09).mul(look.x).mul(smoothstep(0.4, 0, age)).mul(0.5)))
      const offset = turned(vec2(positionLocal.x.mul(flip), positionLocal.y), angle).mul(girth).mul(step(0.004, fade))
      return at.add(pose.right.mul(offset.x)).add(pose.up.mul(offset.y))
    })()
    material.colorNode = (Fn as any)(() => {
      const frame = traits.x
      const puff = sixWay(air, sheet, frameCell(sheet, frame), uv(), { right, up, towards }, traits.z, { cell: frameCell(sheet, frame.add(1)), share: fract(frame) })
      const alpha = puff.alpha.mul(traits.y).mul(spaced(0.8)).toVar()
      const colour = puff.light.mul(traits.w).add(warm.mul(puff.down.mul(2).add(0.35)))
      return vec4(colour.mul(alpha), alpha)
    })()
    this.mesh = staged(this.#geometry, material, 'smoke', 2)
    this.#geometry.instanceCount = 0
  }

  add(at: THREE.Vector3, size: number, kind: SmokeKind, phase: number) {
    if (this.#count >= ROOM) return
    const first = this.#count * this.#puffs
    const cover = kind === 'chimney' ? 0.56 : kind === 'steam' ? 0.4 : 0.19
    const tone = kind === 'chimney' ? 0.86 : kind === 'steam' ? 1 : 0.42
    for (let i = 0; i < this.#puffs; i++) {
      this.#vents.setXYZW(first + i, at.x, at.y, at.z, size)
      this.#looks.setXYZW(first + i, kind === 'fire' ? 1 : 0, cover, tone, phase)
    }
    this.#count++
    this.#vents.needsUpdate = this.#looks.needsUpdate = true
    this.#geometry.instanceCount = this.#count * this.#puffs
  }

  update() {
    this.mesh.visible = this.#count > 0
  }
}
