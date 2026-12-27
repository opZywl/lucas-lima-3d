import * as THREE from 'three/webgpu'
import * as nodes from 'three/tsl'
import { uLamp } from '../core/uniforms'
import type { CarState, Climate } from '../types'
import { LAMPS, lampOf, type LampName } from './bones'
import { ease, smooth } from './springs'

export type Side = 'left' | 'right' | 'both'

const { Fn, float, mix, smoothstep, uniform, vec3 } = nodes as any

const PERIOD = 0.7
const HEAD = [0.51, 1, -1.86]
const SPREAD = 0.66
const DIP = 0.1
export const GLARE = 0.3
const HALOED = lampOf('dial')

const beam = (power: any) =>
  Fn(([at]: any[]) => {
    const x = at.x.mul(2).sub(1).toVar()
    const y = at.y.mul(2).sub(1)
    const aside = x.abs().toVar()
    const drop = float(DIP).sub(y.mul(Math.tan(SPREAD))).sub(smoothstep(0.16, 0.9, aside).mul(0.17)).toVar()
    const even = float(0.062).div(drop.max(0.02)).pow(2).min(mix(1.1, 0.14, smoothstep(0.12, 0.5, aside)))
    const top = smoothstep(-0.03, 0.045, drop)
    const apart = drop.max(0).mul(HEAD[0] / Math.tan(SPREAD)).toVar()
    const narrow = smoothstep(0.05, 0.4, drop).mul(0.12)
    const lobe = (middle: any) => smoothstep(0.86, 0.6, x.sub(middle).abs().add(narrow))
    return vec3(even.mul(top).mul(lobe(apart.negate()).mul(power.x).add(lobe(apart).mul(power.y))).add(0.006))
  })

export class Lamps {
  readonly beams: THREE.SpotLight[] = []
  readonly group = new THREE.Group()
  readonly values = new Float32Array(LAMPS.length)
  courtesy = 0
  dusk = 0
  haze = 0
  #target = new Float32Array(LAMPS.length)
  #blink: Side | null = null
  #hazard = 0
  #phase = 0
  #lit = 0
  #power = uniform(new THREE.Vector2(1, 1))
  #set = (name: LampName, value: number) => void (this.#target[lampOf(name)] = value)

  constructor() {
    this.group.name = 'car_beams'
    const light = new THREE.SpotLight(new THREE.Color(1, 0.9, 0.72), 0, 90, SPREAD, 0.4, 1)
    light.position.set(0, HEAD[1], HEAD[2])
    light.target.position.set(0, HEAD[1] - 14 * DIP, HEAD[2] - 14)
    ;(light as any).colorNode = beam(this.#power)
    this.beams.push(light)
    this.group.add(light, light.target)
  }

  get blinking() {
    return this.#blink
  }

  of(name: LampName) {
    return this.values[lampOf(name)]
  }

  get bright() {
    const { values } = this
    for (let i = 1; i < HALOED; i++) if (values[i] > GLARE) return true
    return false
  }

  blink(side: Side | null) {
    if (side !== this.#blink) this.#phase = 0
    this.#blink = side
  }

  hazard(seconds: number) {
    if (this.#hazard <= 0) this.#phase = 0
    this.#hazard = Math.max(this.#hazard, seconds)
  }

  step(dt: number, time: number, car: CarState, climate: Climate) {
    const { values } = this
    const target = this.#target
    const dark = (this.dusk = smooth(climate.night, 0.12, 0.6))
    const lit = climate.night > 0.35 || car.lights ? 1 : 0
    const harm = car.damage ?? 0
    this.#hazard = Math.max(0, this.#hazard - dt)
    const side = this.#hazard > 0 ? 'both' : this.#blink
    this.#phase = side ? this.#phase + dt / PERIOD : 0
    const pulse = side && this.#phase % 1 < 0.52 ? 1 : 0
    const braking = car.brake > 0.04 && !car.reverse ? 1 : 0
    const gone = harm > 0.5 ? (Math.sin(time * 31) + Math.sin(time * 19.7 + 2) > 1.55 ? 0.7 : 0.02) : 1
    const set = this.#set
    const head = 0.28 + lit * (3.1 - dark * 0.5)
    set('head_l', head)
    set('head_r', head * gone)
    set('bar', car.boost ? 6.5 : 0.22)
    set('tail', 0.14 + lit * (0.7 + (1 - dark) * 0.3) + braking * (2.1 + (1 - dark) * 0.7))
    set('stop', 0.1 + braking * 3)
    set('reverse', car.reverse ? 2.6 : 0.12)
    set('blink_l', 0.12 + (side === 'left' || side === 'both' ? pulse * 2.6 : 0))
    set('blink_r', 0.12 + (side === 'right' || side === 'both' ? pulse * 2.6 : 0))
    set('dial', 0.35 + dark * 0.7 + this.courtesy * 0.3)
    set('twinkle', 0.5 + dark * 1.7)
    set('nose', 0.4 + dark * 1.1 + Math.sin(time * 3.4) * 0.22)
    set('flame', 0.8 + dark * 2 + (Math.sin(time * 11) + Math.sin(time * 17.3)) * 0.18)
    for (let i = 1; i < values.length; i++) values[i] += (target[i] - values[i]) * ease(target[i] > values[i] ? 34 : 16, dt)
    this.#lit += (lit * (1 + (car.boost ? 0.9 : 0)) - this.#lit) * ease(16, dt)
    this.haze = this.#lit * dark
    this.#power.value.set(1, gone)
    this.beams[0].intensity = this.#lit < 0.004 ? 0 : this.#lit * uLamp.value * (9 + climate.night * climate.night * 46)
  }

  dispose() {
    for (const light of this.beams) light.dispose()
    this.group.clear()
  }
}
