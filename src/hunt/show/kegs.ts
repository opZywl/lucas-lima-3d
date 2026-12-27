import type { Player, Troupe } from '../draw/troupe.ts'
import { clamp, mix, settle, swept, type Mover, type Random } from '../maths.ts'
import type { Fx } from './fx.ts'

const REACH = 1.75
const TALL = 2.6
const FALL = 15
const AFLOAT = 26
const HALF = 0.5

export type KegState = 'stand' | 'fly' | 'float' | 'gone'

export interface Shelf {
  solid(x: number, z: number): number
  water(x: number, z: number): number
}

export class Keg {
  readonly player: Player
  readonly home: { readonly x: number; readonly y: number; readonly z: number; readonly yaw: number }
  readonly shelf: Shelf
  state: KegState = 'stand'
  age = 0
  x: number
  y: number
  z: number
  vx = 0
  vy = 0
  vz = 0
  spin = 0
  turn = 0
  hops = 0
  frail = false

  constructor(player: Player, home: { x: number; y: number; z: number; yaw: number }, shelf: Shelf) {
    this.player = player
    this.home = home
    this.shelf = shelf
    this.x = home.x
    this.y = home.y + HALF
    this.z = home.z
  }
}

export class Kegs {
  readonly list: Keg[] = []
  smashed = 0
  readonly #troupe: Troupe
  readonly #fx: Fx
  readonly #random: Random

  constructor(troupe: Troupe, fx: Fx, random: Random) {
    this.#troupe = troupe
    this.#fx = fx
    this.#random = random
  }

  add(home: { x: number; y: number; z: number; yaw: number }, coat: string, shelf: Shelf) {
    const player = this.#troupe.cast('drum', coat, { far: 170, fine: 26 })
    const keg = new Keg(player, home, shelf)
    this.list.push(keg)
    this.#stand(keg)
    return keg
  }

  reset(kegs: readonly Keg[]) {
    for (const keg of kegs) if (keg.state !== 'stand') this.#stand(keg)
  }

  #stand(keg: Keg) {
    const { home, player } = keg
    keg.state = 'stand'
    keg.x = home.x
    keg.y = home.y + HALF
    keg.z = home.z
    player.hidden = false
    player.scale = 1
    player.line = -1e4
    player.settled = false
    player.still = true
    player.at(keg.x, keg.y, keg.z, home.yaw, 0, 0)
  }

  touch(car: Mover) {
    let hits = 0
    for (const keg of this.list) {
      if (keg.state !== 'stand' || Math.abs(car.y - keg.y) > TALL || swept(car, keg.x, keg.z) > REACH) continue
      const quick = Math.hypot(car.vx, car.vz)
      const side = this.#random() - 0.5
      const push = 0.34 + this.#random() * 0.2
      this.kick(keg, car.vx * push - car.vz * side * 0.35, 3 + quick * 0.24 + this.#random() * 2, car.vz * push + car.vx * side * 0.35, quick > 12 && this.#random() < 0.4)
      hits++
    }
    return hits
  }

  blast(x: number, y: number, z: number, reach: number) {
    for (const keg of this.list) {
      if (keg.state !== 'stand' && keg.state !== 'float') continue
      const dx = keg.x - x
      const dz = keg.z - z
      const away = Math.hypot(dx, keg.y - y, dz)
      if (away > reach) continue
      const push = 13 * (1.2 - away / reach)
      this.kick(keg, (dx / (away || 1)) * push, 7 + push * 0.5, (dz / (away || 1)) * push, away < reach * 0.4)
    }
  }

  kick(keg: Keg, vx: number, vy: number, vz: number, smash = false) {
    keg.player.still = false
    keg.state = 'fly'
    keg.age = 0
    keg.hops = 0
    keg.vx = vx
    keg.vy = vy
    keg.vz = vz
    keg.turn = 0
    keg.spin = 5 + this.#random() * 9
    keg.frail = this.#random() < 0.55
    this.#fx.sound('ball', keg.x, keg.y, keg.z, 0.8, 0.7 + this.#random() * 0.3, 20)
    if (smash) this.#smash(keg)
  }

  #smash(keg: Keg) {
    const { x, y, z, vx, vz } = keg
    this.smashed++
    this.#fx.planks(x, y, z, 5, 0.85, vx * 0.5, vz * 0.5)
    this.#fx.pop(x, y + 0.2, z, 1.1)
    this.#fx.sound('wood', x, y, z, 0.9, 1.2, 20)
    this.#hide(keg)
  }

  #hide(keg: Keg) {
    keg.state = 'gone'
    keg.age = 0
    keg.player.hidden = true
  }

  step(dt: number, time: number) {
    for (const keg of this.list) {
      if (keg.state === 'stand' || keg.state === 'gone') continue
      keg.age += dt
      if (keg.state === 'fly') this.#fly(keg, dt)
      else this.#float(keg, dt, time)
    }
  }

  #fly(keg: Keg, dt: number) {
    keg.vy -= FALL * dt
    keg.x += keg.vx * dt
    keg.y += keg.vy * dt
    keg.z += keg.vz * dt
    keg.turn += keg.spin * dt
    const { player, shelf } = keg
    player.at(keg.x, keg.y, keg.z, Math.atan2(keg.vx, keg.vz), keg.turn, 0)
    const solid = shelf.solid(keg.x, keg.z)
    const water = shelf.water(keg.x, keg.z)
    const low = Math.max(solid, water) + 0.42
    if (keg.y > low || keg.vy > 0) return
    keg.y = low
    if (water > solid) {
      keg.state = 'float'
      keg.age = 0
      this.#fx.splash(keg.x, water, keg.z, 0.9)
      this.#fx.sound('splash', keg.x, water, keg.z, 0.6, 1.2, 20)
      return
    }
    keg.hops++
    if ((keg.frail && keg.hops > 1) || keg.vy < -13) return this.#smash(keg)
    this.#fx.sound('wood', keg.x, keg.y, keg.z, clamp(-keg.vy / 12, 0.1, 0.8), 0.9, 16)
    keg.vy = -keg.vy * 0.42
    keg.vx *= 0.72
    keg.vz *= 0.72
    keg.spin = Math.hypot(keg.vx, keg.vz) / 0.42
    if (keg.hops < 5) return
    this.#fx.puff('steam', keg.x, keg.y, keg.z, 0.7, 0.6)
    this.#hide(keg)
  }

  #float(keg: Keg, dt: number, time: number) {
    const { player, shelf } = keg
    keg.vx *= Math.exp(-dt * 1.6)
    keg.vz *= Math.exp(-dt * 1.6)
    keg.x += keg.vx * dt
    keg.z += keg.vz * dt
    const level = shelf.water(keg.x, keg.z)
    keg.y = mix(keg.y, level + 0.08 - Math.exp(-keg.age * 3) * 1.2, settle(9, dt))
    player.at(keg.x, keg.y, keg.z, keg.spin + time * 0.1, Math.PI / 2 + Math.sin(time * 1.7 + keg.spin) * 0.08, Math.sin(time * 1.2 + keg.spin) * 0.12)
    player.line = level
    player.scale = clamp(AFLOAT - keg.age)
    if (shelf.solid(keg.x, keg.z) > level || keg.age > AFLOAT) this.#hide(keg)
  }
}
