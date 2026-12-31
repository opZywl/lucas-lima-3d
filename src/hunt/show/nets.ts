import type { Player, Troupe } from '../draw/troupe.ts'
import { TAU, clamp, ease, facing, mix, settle, type Random } from '../maths.ts'
import type { Prey } from '../pact.ts'
import type { Floor } from './bits.ts'
import type { Fx } from './fx.ts'

const SPOKES = 8
const WEB = 3
const LINKS = 9
export const DROP = 13
const OPEN_FROM = 0.3
const OPEN_FOR = 0.34

export type NetState = 'idle' | 'fly' | 'float' | 'haul' | 'wrap' | 'held'

export interface Throw {
  readonly from: { x: number; y: number; z: number }
  readonly to: { x: number; y: number; z: number }
  readonly seconds: number
  readonly size: number
  readonly prey: Prey | null
  readonly home: (out: { x: number; y: number; z: number }) => { x: number; y: number; z: number }
  readonly landed?: (x: number, y: number, z: number) => boolean
  readonly hold?: number
  readonly wide?: boolean
}

export class Net {
  readonly player: Player
  readonly cord: Player
  state: NetState = 'idle'
  age = 0
  x = 0
  y = 0
  z = 0
  vx = 0
  vy = 0
  vz = 0
  spin = 0
  shot: Throw | null = null
  readonly #rims: number[]
  readonly #rings: number[]
  readonly #links: number[]
  readonly #end = { x: 0, y: 0, z: 0 }

  constructor(troupe: Troupe) {
    this.player = troupe.cast('net', 'web', { far: 320, fine: 42 })
    this.cord = troupe.cast('cord', 'web', { far: 260, fine: 60 })
    this.player.hidden = this.cord.hidden = true
    this.player.sheer = this.cord.sheer = true
    this.#rims = Array.from({ length: SPOKES }, (_, k) => this.player.bone(`rim${k}`))
    this.#rings = Array.from({ length: SPOKES }, (_, k) => this.player.bone(`ring${k}`))
    this.#links = Array.from({ length: LINKS }, (_, k) => this.cord.bone(`k${k}`))
  }

  spread(open: number, lag: number, ripple: number, time: number) {
    const { player } = this
    for (let k = 0; k < SPOKES; k++) {
      const a = (TAU * k) / SPOKES
      const own = ripple * Math.sin(time * 5 + k * 2.3)
      const wide = mix(0.12, 1, open) * (1 + own * 0.08)
      player.shift(this.#rings[k], Math.cos(a) * WEB * 0.5 * (wide * 0.94 - 1), lag * 0.34 + own * 0.3, Math.sin(a) * WEB * 0.5 * (wide * 0.94 - 1))
      player.shift(this.#rims[k], Math.cos(a) * WEB * (wide - 1), lag + own * 0.6, Math.sin(a) * WEB * (wide - 1))
    }
  }

  wrap(wide: number, long: number, drop: number, squeeze: number, time: number) {
    const { player } = this
    for (let k = 0; k < SPOKES; k++) {
      const a = (TAU * k) / SPOKES
      const c = Math.cos(a)
      const s = Math.sin(a)
      const tug = Math.sin(time * 19 + k * 1.9) * 0.05 * squeeze
      player.shift(this.#rings[k], c * (wide * 0.86 + tug) - c * WEB * 0.5, -drop * 0.14 + tug, s * (long * 0.82 + tug) - s * WEB * 0.5)
      player.shift(this.#rims[k], c * (wide + tug) - c * WEB, -drop + tug * 2, s * (long + tug) - s * WEB)
    }
  }

  drape(time: number, tug: number) {
    const { player } = this
    for (let k = 0; k < SPOKES; k++) {
      const a = (TAU * k) / SPOKES
      const c = Math.cos(a)
      const s = Math.sin(a)
      const own = Math.sin(time * 17 + k * 1.9) * 0.06 * tug
      player.shift(this.#rings[k], c * (1.14 + own - WEB * 0.5), -0.2 + own, s * (1.95 + own - WEB * 0.5))
      player.shift(this.#rims[k], c * (1.8 + own - WEB), -1.85 + own * 2, s * (3 + own - WEB))
    }
  }

  line(show: boolean) {
    const { cord, shot } = this
    cord.hidden = !show || !shot
    if (cord.hidden) return
    const from = shot!.home(this.#end)
    const dx = this.x - from.x
    const dy = this.y - from.y
    const dz = this.z - from.z
    const flat = Math.hypot(dx, dz)
    cord.at(from.x, from.y, from.z, Math.atan2(dx, dz))
    const slack = this.state === 'fly' ? 0.03 + flat * 0.02 : 0.4 + flat * 0.05
    for (let i = 0; i < LINKS; i++) {
      const t = i / (LINKS - 1)
      cord.shift(this.#links[i], 0, dy * t - slack * 4 * t * (1 - t), flat * t - i)
    }
  }
}

const HOLD = 3
const RISING = 3

export class Nets {
  readonly list: Net[] = []
  readonly #fx: Fx
  readonly #floor: Floor
  readonly #random: Random
  readonly #home = { x: 0, y: 0, z: 0 }
  #caught: Prey | null = null
  #until = 0

  constructor(troupe: Troupe, fx: Fx, floor: Floor, random: Random, count = 5) {
    this.#fx = fx
    this.#floor = floor
    this.#random = random
    for (let i = 0; i < count; i++) this.list.push(new Net(troupe))
  }

  holds(prey: Prey) {
    return this.#caught === prey && this.#fx.time < this.#until
  }

  get busy() {
    let count = 0
    for (const net of this.list) if (net.state !== 'idle') count++
    return count
  }

  cast(shot: Throw) {
    const net = this.list.find((one) => one.state === 'idle')
    if (!net) return null
    const { from, to, seconds } = shot
    net.shot = shot
    net.state = 'fly'
    net.age = 0
    net.x = from.x
    net.y = from.y
    net.z = from.z
    net.vx = (to.x - from.x) / seconds
    net.vz = (to.z - from.z) / seconds
    net.vy = (to.y - from.y) / seconds + 0.5 * DROP * seconds
    net.spin = this.#random() * TAU
    net.player.hidden = false
    net.player.scale = 0.3
    net.player.lamp = 1
    return net
  }

  step(dt: number, time: number) {
    for (const net of this.list) {
      if (net.state === 'idle') continue
      net.age += dt
      if (net.state === 'fly') this.#fly(net, dt, time)
      else if (net.state === 'float') this.#rest(net, dt, time)
      else if (net.state === 'haul') this.#haul(net, dt, time)
      else if (net.state === 'wrap') this.#hold(net, time)
      net.line(net.state === 'fly' || net.state === 'float' || net.state === 'haul')
    }
  }

  #fly(net: Net, dt: number, time: number) {
    const { player } = net
    const shot = net.shot!
    net.vy -= DROP * dt
    net.x += net.vx * dt
    net.y += net.vy * dt
    net.z += net.vz * dt
    net.spin += dt * 4.6
    const part = net.age / shot.seconds
    const open = ease((part - OPEN_FROM) / OPEN_FOR)
    const flat = Math.hypot(net.vx, net.vz)
    const rise = Math.atan2(net.vy, flat)
    player.at(net.x, net.y, net.z, facing(net.vx, net.vz), Math.PI / 2 + rise, 0)
    player.scale = mix(0.42, shot.size, open)
    net.spread(open, mix(-0.7, 1.3, open), 0.22 * open, time)
    const { prey } = shot
    if (prey && !shot.wide && part > 0.8 && prey.free) {
      const away = Math.hypot(prey.x - net.x, prey.y - net.y, prey.z - net.z)
      if (away < prey.size * 0.6 + 2.2) {
        const hold = shot.hold ?? HOLD
        prey.netted(hold)
        this.#caught = prey
        this.#until = this.#fx.time + hold + RISING
        net.state = 'wrap'
        net.age = 0
        this.#fx.pop(net.x, net.y + prey.size * 0.5, net.z, 1)
        this.#fx.sound('snare', net.x, net.y, net.z, 1, 1, 40)
        return
      }
    }
    const level = Math.max(this.#floor.water(net.x, net.z), this.#floor.ground(net.x, net.z))
    if (net.y > level + 0.1) return
    net.y = level
    if (shot.landed?.(net.x, net.y, net.z)) {
      net.state = 'held'
      net.shot = null
      return
    }
    net.state = 'float'
    net.age = 0
    this.#fx.splash(net.x, level, net.z, 1)
    this.#fx.foam(net.x, net.z, 3.6, 2.4, -0.7, 1, net.spin)
    this.#fx.sound('splash', net.x, net.y, net.z, 0.6, 1.1, 30)
  }

  #rest(net: Net, dt: number, time: number) {
    net.y = mix(net.y, this.#floor.water(net.x, net.z) + 0.05, settle(5, dt))
    const { player } = net
    player.at(net.x, net.y, net.z, net.spin, 0, 0)
    net.spread(1, 0, 0.16, time * 0.4)
    if (net.age > 1.3) {
      net.state = 'haul'
      net.age = 0
    }
  }

  #haul(net: Net, dt: number, time: number) {
    const home = net.shot!.home(this.#home)
    const dx = home.x - net.x
    const dz = home.z - net.z
    const away = Math.hypot(dx, dz)
    const quick = 7 + clamp(net.age) * 9
    const reach = Math.min(1, (quick * dt) / (away || 1))
    net.x += dx * reach
    net.z += dz * reach
    const near = clamp(1 - (away - 1.5) / 7)
    net.y = mix(this.#floor.water(net.x, net.z) + 0.05, home.y - 1, near * near)
    const { player } = net
    player.at(net.x, net.y, net.z, Math.atan2(-dx, -dz), near * 1.1, 0)
    net.spread(mix(0.72, 0.1, ease(net.age / 1.4)), -0.2, 0.2, time)
    player.scale = net.shot!.size * mix(1, 0.4, near)
    if (this.#random() < dt * 9 && near < 0.5) this.#fx.foam(net.x, net.z, 1.1, 1.5, 0.6, 1, net.spin + time)
    if (away < 1.7 || net.age > 9) this.free(net)
  }

  #hold(net: Net, time: number) {
    const { player } = net
    const shot = net.shot!
    const { prey } = shot
    const left = (shot.hold ?? 3) - net.age
    if (!prey || left <= 0) {
      this.tear(net)
      return
    }
    net.x = prey.x
    net.y = prey.y
    net.z = prey.z
    const round = prey.size * 0.42
    player.at(net.x, net.y + round * 0.5, net.z, Math.atan2(-prey.vx, -prey.vz) + Math.sin(time * 9) * 0.1, Math.sin(time * 11) * 0.14, Math.cos(time * 8) * 0.12)
    player.scale = 1
    net.wrap(round, round * 1.25, round * 1.1, 2, time)
  }

  tear(net: Net) {
    const { x, y, z } = net
    const { bits } = this.#fx
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + this.#random()
      bits?.toss(k % 2 ? 'ball' : 'rag', x + Math.cos(a), y + 0.4, z + Math.sin(a), Math.cos(a) * 5, 3 + this.#random() * 4, Math.sin(a) * 5, 0.8, 4)
    }
    this.#fx.pop(x, y + 2.6, z, 0.7)
    this.#fx.stars(x, y + 1.6, z, 6, 6, 0.32)
    this.#fx.sound('net', x, y, z, 0.7, 1.25, 24)
    this.free(net)
  }

  free(net: Net) {
    net.state = 'idle'
    net.shot = null
    net.player.hidden = true
    net.cord.hidden = true
    net.player.held = false
  }
}
