import { Mode, type Perch } from '../../wings/birds/bird.ts'
import { clamp, damp, ease } from '../../wings/math.ts'
import { Route } from '../../wings/sky/route.ts'
import type { Stage } from '../draw/stage.ts'
import { Owl, owlBones } from '../owls/owl.ts'
import type { Scene } from '../owls/roost.ts'
import { span } from '../ways.ts'

export type Errand = 'away' | 'come' | 'land' | 'stand' | 'go'

const SIZE = 1.32
const PACE = { fast: 16, over: 6.4, slope: 0.26 }
const FAINT = 9
const at = new Float32Array(3)

export class Courier {
  readonly owl: Owl
  readonly perch: Perch & { taken: boolean }
  mood: Errand = 'away'
  age = 0
  dropped = false
  #route: Route | null = null
  #along = 0
  #gone = 0
  #shift = new Float32Array(3)
  #hooted = false

  constructor(stage: Stage) {
    this.owl = new Owl('post', owlBones(stage, 'post'), 907, 0)
    this.owl.size = SIZE
    this.perch = { x: 0, y: 0, z: 0, yaw: 0, taken: false } as Perch & { taken: boolean }
  }

  get out() {
    return this.mood !== 'away'
  }

  #turn(mood: Errand) {
    this.mood = mood
    this.age = 0
  }

  come(points: readonly number[][], spot: ArrayLike<number>, yaw: number, letter: boolean) {
    const { owl, perch } = this
    this.#route = new Route(points, false, 0.8)
    this.#along = 0
    this.#gone = 0
    this.dropped = false
    this.#hooted = false
    perch.x = spot[3]
    perch.y = spot[4]
    perch.z = spot[5]
    owl.size = SIZE
    owl.letter = letter
    owl.soar(points[0][0], points[0][1], points[0][2], yaw)
    this.#turn('come')
  }

  go(points: readonly number[][], yaw: number) {
    const { owl } = this
    if (this.mood !== 'stand') return
    this.#route = new Route([[owl.x, owl.y + 1.6, owl.z], ...points.slice(1)], false, 0.8)
    owl.play('watch')
    owl.leap(yaw, 0.8)
    this.#along = 0
    this.#gone = 0
    this.#turn('go')
  }

  vanish() {
    this.owl.letter = false
    this.#turn('away')
  }

  update(dt: number, scene: Scene) {
    if (this.mood === 'away') return
    const { owl } = this
    this.age += dt
    if (this.mood === 'come') this.#come(dt, scene)
    else if (this.mood === 'land' && owl.mode === Mode.Perched) this.#turn('stand')
    else if (this.mood === 'go') this.#leave(dt, scene)
    if (this.mood === 'stand') {
      const { car } = scene
      const flat = span(car.x - owl.x, car.z - owl.z)
      this.perch.yaw = Math.atan2(owl.x - car.x, owl.z - car.z)
      owl.look(this.perch.yaw, Math.atan2(car.y + 0.9 - owl.y, flat + 0.4), 0, 0.3)
    }
    owl.update(dt)
  }

  #come(dt: number, scene: Scene) {
    const { owl } = this
    const route = this.#route!
    const left = route.length - this.#along
    this.#along += Math.min(PACE.fast, PACE.over + left * PACE.slope) * dt
    route.at(this.#along, at)
    if (!this.#hooted && left < 30) {
      this.#hooted = true
      owl.call = 1
      scene.say('hoot', { position: owl, volume: 1, rate: 1.06 })
    }
    const power = left > 34 ? 0.5 + 0.5 * Math.sin(owl.clock * 2.4) : left > 9 ? 0.06 : 0.9
    if (dt > 0) owl.drift(at[0], at[1], at[2], owl.power + (power - owl.power) * damp(6, dt), dt)
    if (this.#along < route.length) return
    this.dropped = true
    owl.letter = false
    owl.pitch = Math.max(owl.pitch, -0.3)
    this.perch.yaw = owl.yaw
    owl.land(this.perch)
    this.#turn('land')
  }

  #leave(dt: number, scene: Scene) {
    const { owl } = this
    if (owl.mode === Mode.Leaping) return
    const route = this.#route!
    if (this.#gone === 0) {
      this.#along = Math.min(route.length, 0.6)
      route.at(this.#along, at)
      this.#shift[0] = owl.x - at[0]
      this.#shift[1] = owl.y - at[1]
      this.#shift[2] = owl.z - at[2]
      scene.say('owlWings', { position: owl })
    }
    this.#gone += dt
    const left = route.length - this.#along
    this.#along += Math.min(13, 4.6 + this.#gone * 3.2) * dt
    route.at(this.#along, at)
    const keep = Math.exp(-this.#gone * 2.4)
    const y = at[1] + this.#shift[1] * keep
    const climb = dt > 0 ? (y - owl.y) / (dt * 9) : 0
    if (dt > 0) owl.drift(at[0] + this.#shift[0] * keep, y, at[2] + this.#shift[2] * keep, owl.power + (clamp(0.6 + climb * 1.6, 0.2, 1.15) - owl.power) * damp(5, dt), dt)
    owl.size = SIZE * (1 - 0.98 * ease(FAINT, 0, left))
    if (left <= 0.1) this.vanish()
  }

  paint(stage: Stage) {
    if (this.mood !== 'away') this.owl.paint(stage)
  }
}
