import * as THREE from 'three/webgpu'
import { Fn, attribute, cameraPosition, float, fract, length, max, mix, normalize, positionGeometry, smoothstep, uv, vec3, vec4, uniform } from 'three/tsl'
import type { Ctx } from '../core/context'
import { painted } from '../core/paint'
import { uNight, uTime } from '../core/uniforms'
import type { BiomeId } from '../types'
import { arrowGeometry } from './arrow'
import { TONES } from './tones'

export interface Goal {
  x: number
  z: number
  r: number
  biome: BiomeId
}

const TALL = 74
const AHEAD = 2.7
const ABOVE = 2.45
const HUSH = 14
const MARK = 9

export class Beacon {
  readonly group = new THREE.Group()
  calm = false
  lift = 0
  #ctx: Ctx
  #beam: THREE.Mesh
  #arrow: THREE.Mesh
  #mark: THREE.Mesh
  #goal: Goal | null = null
  #at = uniform(new THREE.Vector3())
  #tone = uniform(new THREE.Color('#ffffff'))
  #show = uniform(0)
  #burst = uniform(0)
  #size = 0
  #speed = 0
  #yaw = 0
  #time = 0
  #height = ABOVE

  constructor(ctx: Ctx) {
    this.#ctx = ctx
    this.group.name = 'beacon'
    this.#beam = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 1).translate(0, 0.5, 0), this.#light())
    this.#beam.name = 'beacon beam'
    this.#beam.frustumCulled = false
    this.#beam.renderOrder = 4
    const geometry = arrowGeometry()
    const material: any = painted({ tinted: true, rough: 0.7 })
    material.name = 'beacon arrow'
    material.emissiveNode = (attribute as any)('color', 'vec4').rgb.mul(mix(this.#tone as any, vec3(1), 0.6)).mul(mix(float(0.3), float(0.55), uNight as any))
    this.#arrow = new THREE.Mesh(geometry, material)
    this.#arrow.name = 'beacon arrow'
    this.#mark = new THREE.Mesh(geometry, material)
    this.#mark.name = 'beacon mark'
    this.group.add(this.#beam, this.#arrow, this.#mark)
  }

  #light() {
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })
    material.name = 'beacon beam'
    const at = this.#at as any
    const burst = this.#burst as any
    const shape = positionGeometry as any
    const away = (cameraPosition as any).sub(at)
    const far = length(away.xz) as any
    const side = normalize(vec3(away.z, 0, away.x.negate()))
    const wide = max(far.mul(0.034), 2.6).mul(burst.mul(2.2).add(1))
    material.positionNode = at.add(side.mul(shape.x.mul(wide))).add(vec3(0, shape.y.mul(TALL).sub(0.6), 0))
    material.colorNode = (Fn as any)(() => {
      const spot = uv() as any
      const across = spot.x.sub(0.5).mul(2).abs()
      const body = smoothstep(1, 0.8, across)
      const core = smoothstep(0.42, 0.3, across)
      const climb = (smoothstep as any)(0.4, 0.46, (fract as any)(spot.y.mul(11).sub((uTime as any).mul(0.55))).sub(0.5).abs())
      const fade = spot.y.oneMinus().max(0).pow(1.2).mul(smoothstep(0, 0.012, spot.y))
      const tone = mix(this.#tone as any, vec3(1), core.mul(0.72).add(climb.mul(0.16)))
      const alpha = body.mul(fade).mul(mix(float(0.86), float(1), core)).mul(this.#show as any).mul(burst.oneMinus())
      return (vec4 as any)(tone.mul(mix(float(1.5), float(1.1), uNight as any)), alpha.clamp(0, 1))
    })()
    return material
  }

  aim(goal: Goal | null) {
    if (goal) {
      const { ground } = this.#ctx
      this.#at.value.set(goal.x, Math.max(ground.height(goal.x, goal.z), ground.water(goal.x, goal.z)), goal.z)
      this.#tone.value.set(TONES[goal.biome])
      this.#burst.value = 0
    }
    this.#goal = goal
  }

  arrive() {
    this.#burst.value = 0.001
  }

  update(dt: number, car: { position: THREE.Vector3 }) {
    this.#time += dt
    const goal = this.#goal
    const burst = this.#burst
    if (burst.value > 0) burst.value = Math.min(1, burst.value + dt * 1.9)
    this.#show.value += ((goal || burst.value > 0 ? 1 : 0) - this.#show.value) * Math.min(1, dt * 5)
    this.#beam.visible = this.#show.value > 0.01 && burst.value < 1
    const gap = Math.hypot(this.#at.value.x - car.position.x, this.#at.value.z - car.position.z)
    this.#lead(dt, car.position, goal ? gap > goal.r + HUSH : false)
    this.#hover(goal !== null)
  }

  #hover(on: boolean) {
    const { value: at } = this.#at
    const { position } = this.#ctx.camera
    this.#mark.visible = on
    if (!on) return
    const far = position.distanceTo(at)
    const size = Math.max(1, Math.min(9, far / 22)) * this.#show.value
    const hop = this.calm ? 0 : Math.abs(Math.sin(this.#time * 3.2))
    this.#mark.position.set(at.x, at.y + MARK + size * (1 + hop * 0.7), at.z)
    this.#mark.rotation.set(-Math.PI / 2, 0, 0)
    this.#mark.rotation.order = 'YXZ'
    this.#mark.rotation.y = Math.atan2(position.x - at.x, position.z - at.z)
    this.#mark.scale.setScalar(Math.max(0.01, size))
  }

  #lead(dt: number, { x, y, z }: THREE.Vector3, on: boolean) {
    const wanted = on ? 1 : 0
    const step = Math.min(dt, 0.033)
    if (this.calm) this.#size = wanted
    else {
      this.#speed += ((wanted - this.#size) * 170 - this.#speed * 15) * step
      this.#size += this.#speed * step
    }
    this.#height += (ABOVE + this.lift - this.#height) * Math.min(1, dt * 6)
    this.#arrow.visible = this.#size > 0.02
    if (!this.#arrow.visible) return
    const aim = Math.atan2(x - this.#at.value.x, z - this.#at.value.z)
    this.#yaw += Math.atan2(Math.sin(aim - this.#yaw), Math.cos(aim - this.#yaw)) * Math.min(1, dt * 9)
    const push = this.calm ? 0 : Math.max(0, Math.sin(this.#time * 4.4)) * 0.38
    const reach = AHEAD + push
    this.#arrow.position.set(x - Math.sin(this.#yaw) * reach, y + this.#height, z - Math.cos(this.#yaw) * reach)
    this.#arrow.rotation.set(0.42, this.#yaw, 0, 'YXZ')
    this.#arrow.scale.setScalar(Math.max(0.01, this.#size) * 0.78)
  }
}
