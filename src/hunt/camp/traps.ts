import type { Troupe } from '../draw/troupe.ts'
import { clamp, mix, swept, type Mover } from '../maths.ts'
import type { Fx } from '../show/fx.ts'
import { Net } from '../show/nets.ts'

const LOOK = 0.42
const FALL = 24
const WIDE = 2.7
const REST = 4.5
const HOIST = 2.6
const AGAIN = 24
const CLEAR = 26
const SAG = 0.8

type TrapState = 'hung' | 'fall' | 'held' | 'flat' | 'hoist' | 'gone'

interface Trap {
  readonly net: Net
  readonly x: number
  readonly y: number
  readonly z: number
  readonly yaw: number
  readonly size: number
  readonly ground: number
  state: TrapState
  age: number
  vy: number
}

export class Traps {
  readonly list: Trap[] = []
  dropped = 0
  readonly #troupe: Troupe
  readonly #fx: Fx
  readonly #caught: (net: Net, x: number, y: number, z: number) => boolean

  constructor(troupe: Troupe, fx: Fx, caught: (net: Net, x: number, y: number, z: number) => boolean) {
    this.#troupe = troupe
    this.#fx = fx
    this.#caught = caught
  }

  add(x: number, y: number, z: number, yaw: number, half: number, ground: number) {
    const net = new Net(this.#troupe)
    net.player.far = 150
    net.player.hidden = false
    net.player.lamp = 1
    this.list.push({ net, x, y, z, yaw, size: half / 3.1, ground, state: 'hung', age: Math.random() * 9, vy: 0 })
  }

  reset() {
    for (const trap of this.list) this.#hang(trap)
  }

  #hang(trap: Trap) {
    if (trap.state === 'held') return
    trap.state = 'hung'
    trap.age = 0
    trap.net.player.hidden = false
  }

  #go(trap: Trap, state: TrapState) {
    trap.state = state
    trap.age = 0
  }

  step(dt: number, time: number, car: Mover) {
    for (const trap of this.list) {
      const { net, x, y, z, yaw, size } = trap
      const { player } = net
      trap.age += dt
      if (trap.state === 'hung') {
        net.y = y - SAG
        player.at(x, net.y, z, yaw, Math.sin(time * 0.9 + x) * 0.03, 0)
        player.scale = size
        net.spread(0.94, SAG / size, 0.2, time * 0.5)
        if (Math.abs(car.y - trap.ground) < 4 && Math.hypot(car.vx, car.vz) > 1.5 && swept(car, x, z, LOOK) < WIDE) {
          this.#go(trap, 'fall')
          this.dropped++
          trap.vy = -3
          this.#fx.sound('chain', x, y, z, 0.9, 1.1, 24)
          this.#fx.sound('net', x, y, z, 0.8, 0.9, 20)
        }
      } else if (trap.state === 'fall') {
        trap.vy -= FALL * dt
        net.y += trap.vy * dt
        const open = clamp(trap.age / 0.25)
        player.at(x, net.y, z, yaw, 0, 0)
        net.spread(1, mix(SAG / size, -0.5, open), 0.2, time)
        const flat = Math.hypot(car.x - x, car.z - z)
        if (flat < 3 && net.y < car.y + 1.7 && this.#caught(net, car.x, car.y, car.z)) {
          this.#go(trap, 'held')
          continue
        }
        if (net.y > trap.ground + 0.2) continue
        net.y = trap.ground + 0.2
        this.#go(trap, 'flat')
        for (let i = 0; i < 6; i++) this.#fx.puff('steam', x + Math.cos(i) * 2.4, trap.ground + 0.3, z + Math.sin(i) * 2.4, 0.8, 0.7, Math.cos(i) * 2, 0.8, Math.sin(i) * 2)
        this.#fx.sound('snare', x, net.y, z, 0.8, 0.9, 20)
      } else if (trap.state === 'held') {
        if (net.state === 'idle' && player.hidden) this.#go(trap, 'gone')
      } else if (trap.state === 'flat') {
        player.at(x, net.y, z, yaw, 0, 0)
        net.spread(1, 0, 0.05, time)
        if (trap.age > REST) this.#go(trap, 'hoist')
      } else if (trap.state === 'hoist') {
        const t = clamp(trap.age / HOIST)
        net.y = mix(trap.ground + 0.2, y - SAG, t * t * (3 - 2 * t))
        player.at(x, net.y, z, yaw, Math.sin(time * 5) * 0.05, 0)
        net.spread(0.94, (SAG / size) * t, 0.3, time)
        if (t >= 1) this.#go(trap, 'hung')
      } else if (trap.age > AGAIN && Math.hypot(car.x - x, car.z - z) > CLEAR) {
        net.y = trap.ground + 0.2
        player.hidden = false
        player.held = false
        player.scale = size
        this.#go(trap, 'hoist')
      }
    }
  }
}
