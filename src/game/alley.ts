import type { Physics } from '../physics/world'
import type { Spot3 } from './gate'
import { flat, Keeper } from './keeper'
import { PinDeck, type PinHome, type PinState } from './pins'

export interface AlleyHost {
  physics: Physics
  told: (down: number, again: boolean, at: Spot3) => void
  poof: (at: Spot3, big: boolean) => void
}

interface Bowl {
  index: number
  keeper: Keeper
}

const REACH = 45
const BEAT = 0.075
const CALM = 0.9
const HOP = 3.6
const BOUNCE = 7.5

export class Alley {
  readonly spot: Spot3
  readonly bowls: Bowl[] = []
  deck: PinDeck | null = null
  rolling = 0
  readonly #host: AlleyHost
  readonly #region: string
  readonly #state: PinState = { x: 0, y: 0, z: 0, up: 1 }
  readonly #queue: PinHome[] = []
  #beat = 0
  #known = -1

  constructor(host: AlleyHost, region: string, spot: Spot3) {
    this.#host = host
    this.#region = region
    this.spot = spot
  }

  #read = (index: number) => {
    const { pose } = this.#host.physics.dynamics
    const s = index * 7
    const state = this.#state
    state.x = pose[s]
    state.y = pose[s + 1]
    state.z = pose[s + 2]
    state.up = 1 - 2 * (pose[s + 3] ** 2 + pose[s + 5] ** 2)
    return state
  }

  #look() {
    const { dynamics } = this.#host.physics
    if (dynamics.count === this.#known) return
    this.#known = dynamics.count
    const pins: PinHome[] = []
    for (let index = 0; index < dynamics.count; index++) {
      const id = dynamics.ids[index]
      const pin = id.startsWith(`${this.#region}/pino/`)
      if (!pin && !id.startsWith(`${this.#region}/bolao/`)) continue
      const { x, y, z } = this.#read(index)
      if (flat({ x, y, z }, this.spot) > REACH) continue
      if (pin) pins.push({ id: index, x, y, z })
      else if (!this.bowls.some((bowl) => bowl.index === index)) this.bowls.push({ index, keeper: new Keeper({ x, y, z }, { far: 1.2, patience: 2.4, clear: 9, lost: 60, floor: y - 6 }) })
    }
    if (!pins.length) return
    this.deck = new PinDeck(pins)
    this.spot.x = pins.reduce((sum, pin) => sum + pin.x, 0) / pins.length
    this.spot.z = pins.reduce((sum, pin) => sum + pin.z, 0) / pins.length
  }

  #hop(index: number, speed: number) {
    const { physics } = this.#host
    physics.kick(index, 0, physics.dynamics.masses[index] * speed, 0)
  }

  #raise(pins: PinHome[]) {
    const { physics } = this.#host
    const fallen = pins.filter(({ id }) => physics.dynamics.moved(id))
    for (const { id } of fallen) physics.reset(id)
    this.#queue.push(...fallen)
    this.#beat = 0
  }

  #wave(dt: number) {
    this.#beat -= dt
    if (this.#beat > 0) return true
    const pin = this.#queue.shift()
    if (!pin) return false
    this.#beat = this.#queue.length ? BEAT : CALM
    this.#hop(pin.id, HOP)
    this.#host.poof(pin, false)
    return true
  }

  update(dt: number, car: Spot3) {
    this.#look()
    const { deck, bowls } = this
    if (!deck) return
    this.rolling = Math.max(0, this.rolling - dt)
    for (const { index, keeper } of bowls) {
      if (keeper.update(dt, this.#read(index), car)) {
        this.#host.physics.reset(index)
        this.#hop(index, BOUNCE)
        this.#host.poof(keeper.home, true)
        keeper.back()
      } else if (keeper.speed > 1.5) this.rolling = 3
    }
    if (this.#wave(dt)) return
    const news = deck.update(dt, this.#read, flat(car, this.spot))
    if (news === 'reset') this.#raise(deck.homes)
    else if (news) this.#host.told(news.fallen, !!news.again, this.spot)
  }
}
