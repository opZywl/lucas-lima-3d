import { Vector3 } from 'three/webgpu'
import { PACE } from '../physics/pace'
import type { Frame, GameEvents } from '../types'
import type { World } from '../world/world'
import type { Show } from './fx/show'
import { toneOf } from './fx/ink'
import type { Noise } from './noise'
import { boing, POP } from './regrow'
import type { Wreck } from './wreck'

const STEAMY = 0.42
const SOOTY = 0.66
const STEAM = toneOf('#efe6ff')
const FLAME = toneOf('#ff9a2b')
const RADIUS = 9.5
const POWER = 9.5
const SIZE = 1.7
const HIDDEN = 1e-3
const LATER = [
  { wait: 0.15, x: 1.5, y: 1.1, z: -0.7, size: 2.6 },
  { wait: 0.3, x: -1.3, y: 1.9, z: 0.9, size: 2.1 },
  { wait: 0.46, x: 0.4, y: 2.8, z: 1.2, size: 1.7 }
]

export type Burst = (at: Vector3, radius: number, power: number, source: string, size: number) => void

export class Mishap {
  readonly #world: World
  readonly #show: Show
  readonly #noise: Noise
  readonly #wreck: Wreck
  readonly #burst: Burst
  readonly #offs: (() => void)[]
  readonly #at = new Vector3()
  readonly #heart = new Vector3()
  readonly #soil: [number, number, number] = [1, 1, 1]
  #gone = false
  #since = 0
  #later = LATER.length
  #spring = -1
  #smoke = 0

  constructor(world: World, show: Show, noise: Noise, wreck: Wreck, burst: Burst) {
    this.#world = world
    this.#show = show
    this.#noise = noise
    this.#wreck = wreck
    this.#burst = burst
    const { events } = world.engine.ctx
    this.#offs = [events.on('crash', (hit) => this.#crash(hit)), events.on('wreck', ({ position }) => this.#blow(position)), events.on('repaired', () => this.#mend())]
  }

  get gone() {
    return this.#gone
  }

  #floor(at: Vector3) {
    return this.#world.engine.ground.height(at.x, at.z)
  }

  #crash({ force, position }: GameEvents['crash']) {
    if (this.#gone) return
    const show = this.#show
    const { x, y, z } = position
    show.pop(x, y, z, 0.95 + force * 2.7, 0.2 + force * 0.12, 0.5)
    show.stars(x, y + 0.2, z, 2 + force * 8, 4.4 + force * 5, 0.2 + force * 0.2)
    const floor = this.#floor(position)
    if (y - floor > 2.4) return
    show.crown(x, floor, z, 4 + force * 8, 3.4 + force * 6, 0.3 + force * 0.42, show.earth(this.#soil))
    if (force > 0.28) show.ring(x, floor, z, 1.8 + force * 3.4, 0.36)
  }

  #dress() {
    const { wardrobe } = this.#world.ui.achievements
    const paint = wardrobe.list.find((reward) => reward.id === wardrobe.worn.paint)
    if (!paint?.colors) return
    this.#wreck.body.value.set(paint.colors[0])
    this.#wreck.trim.value.set(paint.colors[1])
  }

  #blow(position: Vector3) {
    const { car, engine } = this.#world
    this.#gone = true
    this.#since = 0
    this.#later = 0
    this.#spring = -1
    this.#heart.copy(position)
    this.#dress()
    this.#burst(this.#heart, RADIUS, POWER, 'wreck', SIZE)
    this.#noise.wreck(this.#heart)
    this.#wreck.throw(engine.ctx.car, PACE, this.#show.calm ? 0.6 : 1)
    car.group.scale.setScalar(HIDDEN)
  }

  #mend() {
    if (!this.#gone) return
    this.#gone = false
    this.#wreck.gather()
    const { car, engine } = this.#world
    const { position } = engine.ctx.car
    this.#spring = this.#show.calm ? POP : 0
    this.#scale()
    const floor = this.#floor(position)
    const show = this.#show
    show.ring(position.x, floor, position.z, 5.4, 0.5)
    show.stars(position.x, position.y + 1.4, position.z, 9, 8.5, 0.32)
    show.crown(position.x, floor, position.z, 10, 6.5, 0.55, show.earth(this.#soil))
    this.#noise.pop(position)
  }

  #scale() {
    const { group } = this.#world.car
    const { wide, tall } = boing(this.#spring)
    group.scale.set(wide, tall, wide)
  }

  smoke = (at: Vector3, share: number) => {
    const fresh = share <= 0
    this.#show.puff(at.x, at.y, at.z, fresh ? 0.46 : 0.56 - share * 0.24, { vy: 1.3, life: fresh ? 0.4 : 0.85, dark: true, tone: fresh ? FLAME : undefined })
  }

  #fume(dt: number) {
    const { vehicle, engine } = this.#world
    const { car } = engine.ctx
    const damage = vehicle.damage
    if (this.#gone || damage < STEAMY) return
    this.#smoke -= dt
    if (this.#smoke > 0) return
    const hot = Math.min(1, (damage - STEAMY) / (1 - STEAMY))
    this.#smoke = 0.3 - hot * 0.2
    const side = Math.random() - 0.5
    this.#at.set(side * 0.9, 1.18, -1.45 + Math.random() * 0.3).applyQuaternion(car.quaternion).add(car.position)
    const sooty = damage > SOOTY
    const pace = Math.abs(car.speed)
    const drag = 0.32 + 0.5 * Math.min(1, pace / 30)
    this.#show.puff(this.#at.x, this.#at.y, this.#at.z, 0.16 + hot * 0.12 + Math.random() * 0.06, {
      vx: car.velocity.x * drag + side,
      vy: 2.2 + hot * 1.4,
      vz: car.velocity.z * drag + Math.random() - 0.5,
      life: Math.min(0.7 + hot * 0.35, 5 / Math.max(1, pace * (1 - drag))),
      dark: sooty,
      tone: sooty ? undefined : STEAM
    })
    if (damage > 0.82 && Math.random() < 0.5) this.#show.spark(this.#at.x, this.#at.y, this.#at.z, 0.13)
  }

  update({ dt }: Frame) {
    if (this.#gone) {
      this.#since += dt
      for (const beam of this.#world.car.signals.beams) beam.intensity = 0
      while (this.#later < LATER.length && this.#since > LATER[this.#later].wait) {
        const { x, y, z, size } = LATER[this.#later++]
        this.#show.pop(this.#heart.x + x, this.#heart.y + y, this.#heart.z + z, size, 0.22)
        this.#show.stars(this.#heart.x + x, this.#heart.y + y, this.#heart.z + z, 3, 6, 0.24)
      }
      if (this.#since > 0.4 && !this.#world.vehicle.wrecked) this.#mend()
      return
    }
    if (this.#spring >= 0) {
      this.#spring += dt
      this.#scale()
      if (this.#spring >= POP) this.#spring = -1
    }
    this.#fume(dt)
  }

  dispose() {
    for (const off of this.#offs) off()
  }
}
