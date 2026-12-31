import { Color, Euler, MathUtils, Matrix4, Vector3 } from 'three/webgpu'
import type { Piece } from '../shores/gear.ts'
import type { Breath } from './breath.ts'
import type { RailStage } from './train.ts'

const { damp, lerp, smoothstep } = MathUtils
const MANY = 3
const SPAN = 5.4
const RISE = 5.6
const SIGHT = 170
const EAR = 48
const FROM = 578
const UNTIL = 712
const PAPER = new Color('#e4d6ff')
const place = new Matrix4()
const turn = new Euler(0, 0, 0, 'YXZ')
const size = new Vector3()

export class Snore {
  readonly at: Vector3
  readonly yaw: number
  #zeds: Piece[]
  #breath: Breath
  #time = 0
  #deep = 1
  #last = -1

  constructor(stage: RailStage, breath: Breath, at: Vector3, yaw: number) {
    this.at = at
    this.yaw = yaw
    this.#breath = breath
    this.#zeds = Array.from({ length: MANY }, () => stage.take('zed').tint(PAPER))
  }

  update(dt: number, s: number, eye: Vector3) {
    const { at, yaw } = this
    const far = eye.distanceTo(at)
    if (far > SIGHT) {
      for (const zed of this.#zeds) zed.hide()
      return
    }
    this.#time += dt
    this.#deep = damp(this.#deep, s > FROM && s < UNTIL ? 0 : 1, s > FROM && s < UNTIL ? 6 : 0.9, dt)
    const breath = Math.floor(this.#time / SPAN)
    if (breath !== this.#last && this.#deep > 0.8) {
      this.#last = breath
      if (far < EAR) this.#breath.say('dogSnore', at, 0.55, 0.6)
    }
    const c = Math.cos(yaw)
    const n = Math.sin(yaw)
    for (let i = 0; i < MANY; i++) {
      const t = (((this.#time / SPAN + i / MANY) % 1) + 1) % 1
      const aside = 0.7 + t * 2.1 + Math.sin(t * 7 + i) * 0.35
      const ahead = 0.5 + t * 1.2
      const big = (0.55 + t * 1.25) * smoothstep(t, 0, 0.12) * (1 - smoothstep(t, 0.88, 1)) * this.#deep
      const zed = this.#zeds[i]
      if (big < 0.02) {
        zed.hide()
        continue
      }
      place.makeRotationFromEuler(turn.set(0, yaw + Math.PI + Math.sin(t * 5 + i) * 0.3, Math.sin(t * 6.2 + i * 2) * 0.24))
      place.scale(size.setScalar(big)).setPosition(at.x + aside * c - ahead * n, at.y + 0.6 + t * RISE, at.z - aside * n - ahead * c)
      zed.put(place)
      zed.glow(lerp(1.5, 0.7, t))
    }
  }
}
