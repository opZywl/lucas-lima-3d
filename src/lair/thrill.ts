import type { Shot } from '../weather/burst.ts'
import type { World } from '../world/world.ts'
import { Slide } from './slide.ts'

const WIDER = 1.3
const OPENING = 1.1
const CLOSING = 0.7
const SAME = 0.002
const POWDER = [[1, 1, 1], [0.78, 0.88, 1]]
const CLOUDS = { low: 9, medium: 13, high: 18, ultra: 22 }
const WAKE = 0.06
const PLOUGHING = 11

export class Thrill {
  readonly slide: Slide
  #world: World
  #own = 1
  #last = 1
  #wide = 1
  #rides = 0
  #flying = false
  #wake = 0
  #time = 0
  #shot: Shot = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, wait: 0, life: 1, from: 0.3, to: 1, drag: 1.7, fall: 2.6, r: 1, g: 1, b: 1, cell: 0, glow: 0.2 }

  constructor(world: World) {
    this.#world = world
    this.slide = new Slide(world.physics, world.vehicle)
  }

  step(dt: number, time: number) {
    const { slide } = this
    this.#time = time
    this.#widen(slide.state === 'off' ? 1 : WIDER, dt)
    const flying = slide.state === 'leap'
    if (this.#flying && !flying) this.#land()
    this.#flying = flying
    if (slide.state === 'land') this.#plough(dt)
  }

  #widen(goal: number, dt: number) {
    const { rig } = this.#world
    if (!rig) return
    if (rig.stretch !== this.#last) this.#own = rig.stretch
    this.#wide += (goal - this.#wide) * (1 - Math.exp(-(goal > this.#wide ? OPENING : CLOSING) * dt))
    if (Math.abs(this.#wide - goal) < SAME) this.#wide = goal
    this.#last = rig.stretch = this.#own * this.#wide
  }

  #land() {
    const { engine, ui } = this.#world
    if (this.slide.rides > this.#rides) {
      this.#rides = this.slide.rides
      ui.achievements.ledger.reach('slide', 1)
    }
    const count = CLOUDS[engine.ctx.quality.tier] / (ui.settings.reduced ? 3 : 1)
    for (let i = 0; i < count; i++) {
      const turn = ((i + Math.random() * 0.6) / count) * Math.PI * 2
      this.#powder(Math.cos(turn), Math.sin(turn), 3 + Math.random() * 5, 0.5, 2.6 + Math.random() * 3.4, 0.7 + Math.random() * 0.7)
    }
  }

  #plough(dt: number) {
    const { engine, ui } = this.#world
    const { forward, speed } = engine.ctx.car
    this.#wake -= dt
    if (speed < PLOUGHING || this.#wake > 0) return
    this.#wake = ui.settings.reduced ? WAKE * 3 : WAKE
    for (const side of [-1, 1]) this.#powder(-forward.z * side, forward.x * side, 3 + Math.random() * 3, 0.55, 2 + Math.random() * 2.6, 0.5 + Math.random() * 0.5)
  }

  #powder(x: number, z: number, out: number, along: number, up: number, size: number) {
    const { engine, weather } = this.#world
    if (!weather) return
    const { position, velocity } = engine.ctx.car
    const shot = this.#shot
    const tone = POWDER[Math.random() < 0.6 ? 0 : 1]
    shot.x = position.x + x * 1.3
    shot.y = position.y + 0.1
    shot.z = position.z + z * 1.3
    shot.vx = x * out + velocity.x * along
    shot.vy = up
    shot.vz = z * out + velocity.z * along
    shot.life = 0.7 + Math.random() * 0.5
    shot.from = size * 0.35
    shot.to = size
    shot.r = tone[0]
    shot.g = tone[1]
    shot.b = tone[2]
    weather.burst.puff(shot, this.#time)
  }

  dispose() {
    this.slide.dispose()
  }
}
