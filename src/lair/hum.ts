import type { ClipName } from '../audio/shelf.ts'
import type { PlayOptions } from '../audio/voices.ts'
import type { World } from '../world/world.ts'
import { FLOOR, outward } from './plan.ts'
import type { Slide } from './slide.ts'
import VOICE from './voice.json' with { type: 'json' }

type Cry = keyof typeof VOICE.clips
type Spot = { x: number; y: number; z: number }

const HEARD = 170
const OVERLAP = 4.7
const SLUMBER = 130
const EXHALE = 1.19
const CRACKS = [11, 19]
const STRAIN = [1.3, 2.2]
const DROPS = [0.8, 2.6]
const SLIP = 1.2
const FULL = 36
const CAVE = 0.62
const ARCH = [79, 101, 0.5]
const CLEAR = 20000

const placed = (u: number, y: number, v: number): Spot => {
  const [x, z] = outward(u, v)
  return { x, y, z }
}
const TEETH = placed(0, FLOOR + 9, 30)
const HEAD = placed(-2, FLOOR + 3, 1)
const between = ([a, b]: number[]) => a + Math.random() * b
const unit = (v: number) => Math.min(1, Math.max(0, v))

export class Hum {
  #world: World
  #slide: Slide
  #wind = 0
  #strain = CRACKS[0]
  #drop = 0
  #slip = 0
  #cycle = 0
  #deep = 0
  #flying = false

  constructor(world: World, slide: Slide) {
    this.#world = world
    this.#slide = slide
    world.audio.learn?.({ ...VOICE, file: `../sky/${VOICE.file}` })
  }

  #say(cry: Cry, options: PlayOptions) {
    this.#world.audio.play(cry as string as ClipName, options)
  }

  step(dt: number, phase: number, home: boolean, eye: Spot, u: number, v: number) {
    const { car } = this.#world.engine.ctx
    this.#ride(dt, car.position, car.speed)
    const far = Math.hypot(eye.x - TEETH.x, eye.y - TEETH.y, eye.z - TEETH.z)
    if (far > HEARD) return this.#hollow(0)
    const inside = unit((21 - Math.abs(u)) / 4) * unit((26 - v) / 12) * unit((v + 32) / 4) * unit((FLOOR + 20 - eye.y) / 4) * unit((eye.y - FLOOR + 2) / 2)
    this.#wind -= dt
    if (this.#wind <= 0) {
      this.#wind = OVERLAP
      this.#say('gale', { position: TEETH, near: 26, volume: 0.5 - 0.22 * inside, rate: 0.93 + Math.random() * 0.14, tone: inside > 0.5 ? 1500 : CLEAR })
    }
    const cycle = Math.floor((phase + EXHALE) / (Math.PI * 2))
    if (cycle !== this.#cycle) {
      this.#cycle = cycle
      if (home && far < SLUMBER) this.#say('slumber', { position: HEAD, near: 15, volume: 0.85, rate: 0.96 + Math.random() * 0.06, tone: 900 + 5000 * unit(1.2 - far / 60) })
    }
    this.#strain -= dt
    if (this.#strain <= 0) {
      this.#strain = between(CRACKS)
      const turn = (Math.random() - 0.5) * 3
      const riding = this.#slide.state === 'ride'
      const position = riding ? car.position : placed(Math.sin(turn) * 46, FLOOR - 20 + Math.random() * 70, Math.cos(turn) * 34)
      this.#say('crack', { position, near: riding ? 9 : 24, volume: riding ? 0.3 : 0.42, rate: 0.72 + Math.random() * 0.4 })
    }
    if (inside > 0.4) {
      this.#drop -= dt
      if (this.#drop <= 0) {
        this.#drop = between(DROPS)
        this.#say('plink', { position: placed((Math.random() - 0.5) * 30, FLOOR + 0.4, -22 + Math.random() * 34), near: 5, volume: 0.5, rate: 0.86 + Math.random() * 0.4 })
      }
    }
    this.#hollow(Math.max(CAVE * inside, this.#under()))
  }

  #under() {
    const { state, seat } = this.#slide
    return state === 'ride' && seat.at > ARCH[0] && seat.at < ARCH[1] ? ARCH[2] : 0
  }

  #ride(dt: number, at: Spot, speed: number) {
    const { state } = this.#slide
    if (this.#flying && state === 'land') this.#say('flump', { position: at, near: 12, volume: 0.9 })
    this.#flying = state === 'leap'
    this.#slip -= dt
    if (state !== 'ride' || speed < 4 || this.#slip > 0) return
    this.#slip = SLIP
    const fast = unit(speed / FULL)
    this.#say('rush', { position: at, near: 12, volume: 0.2 + 0.55 * fast, rate: 0.78 + 0.42 * fast })
    this.#strain = Math.min(this.#strain, between(STRAIN))
  }

  #hollow(deep: number) {
    if (deep || this.#deep) this.#world.audio.tunnel = this.#deep = deep
  }

  dispose() {
    this.#hollow(0)
  }
}
