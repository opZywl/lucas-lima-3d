import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Fn, abs, exp, float, max, mx_noise_float, normalView, positionViewDirection, positionWorld, smoothstep, uniform, uv, vec3 } from 'three/tsl'
import { uTime } from '../core/uniforms'
import type { CarState, Climate, Frame, Quality } from '../types'
import { motionBehind } from './visual_glow'
import { CHANNELS, channelOf, type Channel, type Lamp } from './visual_parts'

export type Side = 'left' | 'right' | 'both'

const WHITE = new THREE.Color(1, 0.955, 0.88)
const COOL = new THREE.Color(0.93, 0.97, 1)
const RED = new THREE.Color(1, 0.004, 0.006)
const AMBER = new THREE.Color(1, 0.15, 0.002)
const CLEAR = new THREE.Color(0.62, 0.64, 0.66)
const RUBY = new THREE.Color(0.55, 0.03, 0.035)
const HONEY = new THREE.Color(0.72, 0.3, 0.06)

const LENS: Record<Channel, [THREE.Color, THREE.Color]> = {
  head: [CLEAR, WHITE],
  ring: [new THREE.Color(0.86, 0.87, 0.88), COOL],
  bar: [CLEAR, COOL],
  tail: [RUBY, RED],
  brake: [RUBY, RED],
  reverse: [CLEAR, WHITE],
  blink_l: [HONEY, AMBER],
  blink_r: [HONEY, AMBER],
  plate: [new THREE.Color(0.86, 0.86, 0.84), WHITE]
}

export const lampOf = (mesh: THREE.Mesh, channel: Channel): Lamp => ({ mesh, channel: channelOf(channel), lens: LENS[channel][0], glow: LENS[channel][1] })

const PERIOD = 0.72
const HEAD = [0.585, 0.8785, -2.02]

const SPREAD = 0.66
const DIP = 0.1

const beam = (Fn as any)(([at]: any[]) => {
  const x = at.x.mul(2).sub(1)
  const y = at.y.mul(2).sub(1)
  const drop = float(DIP).sub(y.mul(Math.tan(SPREAD))).toVar()
  const throwing = float(0.058).div(max(drop, 0.02)).pow(2).min(1.15)
  const horizon = smoothstep(-0.012, 0.03, drop.add(x.max(0).mul(0.05)))
  const narrow = exp(x.mul(x).mul(-6))
  const wide = exp(x.mul(x).mul(-1.7)).mul(smoothstep(0.05, 0.2, drop)).mul(0.8)
  return vec3(throwing.mul(max(narrow, wide)).mul(horizon).add(0.006))
})

const shaft = (level: any, ground: any) => {
  const height = 9
  const cone = new THREE.CylinderGeometry(0.085, 1.75, height, 24, 6, true).translate(0, -height / 2, 0).rotateX(Math.PI / 2 - 0.07)
  const pair = mergeGeometries([cone.clone().rotateY(0.03).translate(-HEAD[0], HEAD[1], HEAD[2] + 0.06), cone.rotateY(-0.03).translate(HEAD[0], HEAD[1], HEAD[2] + 0.06)])
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending })
  material.name = 'car_shafts'
  const along = (uv() as any).y.oneMinus().toVar()
  const edge = abs((normalView as any).dot(positionViewDirection as any))
  const thin = along.mul(height * 0.9).add(1).reciprocal()
  const drift = (mx_noise_float as any)((positionWorld as any).mul(vec3(0.5, 0.8, 0.5)).add(vec3((uTime as any).mul(0.12), 0, (uTime as any).mul(0.07)))).mul(0.35).add(0.75)
  material.colorNode = vec3(1, 0.96, 0.9)
  material.opacityNode = thin.mul(along.oneMinus().pow(1.4)).mul(smoothstep(0, 0.035, along)).mul(edge.pow(3)).mul(drift).mul(level).mul(0.042)
  ;(material as any).mrtNode = motionBehind(ground)
  const mesh = new THREE.Mesh(pair, material)
  mesh.name = 'car_shafts'
  mesh.renderOrder = 6
  mesh.castShadow = false
  return mesh
}

export class Signals {
  readonly beams: THREE.SpotLight[] = []
  readonly values = new Float32Array(CHANNELS.length)
  readonly group = new THREE.Group()
  readonly haze = uniform(0)
  readonly ground = uniform(0)
  #shaft: THREE.Mesh | null = null
  dash = 0
  cabin = 0
  courtesy = 0
  #blink: Side | null = null
  #hazard = 0
  #phase = 0
  #target = new Float32Array(CHANNELS.length)
  #lit = 0

  constructor(quality: Quality) {
    for (const side of [-1, 1]) {
      const light = new THREE.SpotLight(new THREE.Color(1, 0.94, 0.84), 0, 90, SPREAD, 0.4, 1)
      light.position.set(HEAD[0] * side, HEAD[1], HEAD[2])
      light.target.position.set(HEAD[0] * side + side * 0.35, HEAD[1] - 14 * DIP, HEAD[2] - 14)
      ;(light as any).colorNode = beam
      if (side < 0 && !quality.mobile && (quality.tier === 'high' || quality.tier === 'ultra')) {
        light.castShadow = true
        light.shadow.mapSize.set(1024, 1024)
        light.shadow.camera.near = 0.35
        light.shadow.camera.far = 60
        light.shadow.bias = -0.0008
        light.shadow.normalBias = 0.03
        light.shadow.radius = 2
      }
      this.beams.push(light)
      this.group.add(light, light.target)
    }
    if (quality.tier !== 'low') this.group.add((this.#shaft = shaft(this.haze, this.ground)))
  }

  get busy() {
    const { values } = this
    return values[0] > 0.02 || values[2] > 0.02 || values[3] > 0.02 || values[4] > 0.02 || values[5] > 0.02 || values[6] > 0.02 || values[7] > 0.02
  }

  blink(side: Side | null) {
    if (side !== this.#blink) this.#phase = 0
    this.#blink = side
  }

  hazard(seconds: number) {
    if (this.#hazard <= 0) this.#phase = 0
    this.#hazard = Math.max(this.#hazard, seconds)
  }

  step(frame: Frame, car: CarState, climate: Climate) {
    const { values } = this
    const target = this.#target
    const dark = THREE.MathUtils.smoothstep(climate.night, 0.12, 0.6)
    const lit = climate.night > 0.35 || car.lights ? 1 : 0
    this.#hazard = Math.max(0, this.#hazard - frame.dt)
    const side = this.#hazard > 0 ? 'both' : this.#blink
    this.#phase = side ? this.#phase + frame.dt / PERIOD : 0
    const pulse = side && this.#phase % 1 < 0.52 ? 1 : 0
    const braking = car.brake > 0.04 && !car.reverse ? 1 : 0
    target[0] = lit * (5.4 - dark * 0.6)
    target[1] = 1.5 + lit * 1.1 + (1 - dark) * 2.4
    target[2] = car.boost ? 15 : 0
    target[3] = lit * (0.3 + (1 - dark) * 0.35)
    target[4] = braking * (0.9 + (1 - dark) * 0.6)
    target[5] = car.reverse ? 4.2 + (1 - dark) * 2 : 0
    target[6] = side === 'left' || side === 'both' ? pulse * (1.05 + (1 - dark) * 0.9) : 0
    target[7] = side === 'right' || side === 'both' ? pulse * (1.05 + (1 - dark) * 0.9) : 0
    target[8] = lit * 0.55
    for (let i = 0; i < values.length; i++) values[i] += (target[i] - values[i]) * (1 - Math.exp(-frame.dt * (target[i] > values[i] ? 34 : 15)))
    this.dash += ((lit ? 0.85 : 1.5) - this.dash) * (1 - Math.exp(-frame.dt * 5))
    this.cabin += ((this.courtesy > 0 ? 0.34 : 0.012 * dark) - this.cabin) * (1 - Math.exp(-frame.dt * 4))
    this.#lit += (lit * (1 + (car.boost ? 0.9 : 0)) - this.#lit) * (1 - Math.exp(-frame.dt * 16))
    this.haze.value = this.#lit * dark
    if (this.#shaft) this.#shaft.visible = this.haze.value > 0.01
    for (const light of this.beams) {
      light.intensity = this.#lit < 0.004 ? 0 : this.#lit * (30 + climate.night * climate.night * 160)
      if (light.castShadow) light.shadow.autoUpdate = light.intensity > 0
    }
  }

  dispose() {
    for (const light of this.beams) light.dispose()
    if (this.#shaft) {
      this.#shaft.geometry.dispose()
      ;(this.#shaft.material as THREE.Material).dispose()
    }
    this.group.clear()
  }
}
