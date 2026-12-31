import type { Act, Griffin } from './griffin.ts'
import type { Place } from './trip.ts'

export interface Guest {
  x: number
  y: number
  z: number
}

const VISTA = [193, 5.4] as const
const WARD = 34
const TERRACE = [266, 47, 153, 16] as const
const LINGER = 9
const ROOM = 7
const EAR = 80
const FREE: ReadonlySet<Act> = new Set<Act>(['stand', 'sit', 'watch'])
const BUSY: ReadonlySet<Act> = new Set<Act>(['roar', 'cry', 'settle', 'wake', 'leave', 'sky'])

export class Day {
  readonly griffin: Griffin
  rest = 0
  bored = 0
  stay = 0
  hold = 0
  #random: () => number

  constructor(griffin: Griffin, random = Math.random) {
    this.griffin = griffin
    this.#random = random
  }

  greet({ x, z }: Guest) {
    if ((x - VISTA[0]) ** 2 + (z - VISTA[1]) ** 2 < 45 * 45) this.griffin.dawn()
    else this.griffin.stay('home')
    this.rest = 45 + this.#random() * 30
    this.stay = this.bored = this.hold = 0
  }

  honk({ x, y, z }: Guest) {
    const { griffin } = this
    const { here, act } = griffin
    const dx = x - here.x
    const dy = y - here.y
    const dz = z - here.z
    if (BUSY.has(act) || dx * dx + dy * dy + dz * dz > EAR * EAR) return
    griffin.begin(act === 'sleep' ? 'wake' : 'roar')
  }

  fly(to: Place) {
    this.griffin.go(to)
    this.rest = 45 + this.#random() * 45
  }

  step(dt: number, guest: Guest) {
    const { griffin } = this
    const { here, sense } = griffin
    sense.x = guest.x
    sense.y = guest.y
    sense.z = guest.z
    sense.near = (guest.x - here.x) ** 2 + (guest.z - here.z) ** 2 < EAR * EAR
    if (!griffin.aloft) this.#choose(dt, guest)
    griffin.step(dt)
  }

  #choose(dt: number, guest: Guest) {
    const { griffin } = this
    this.rest -= dt
    this.bored -= dt
    const ward = griffin.trip.spot('ward')
    const away = (guest.x - ward.x) ** 2 + (guest.z - ward.z) ** 2
    const inside = away < WARD * WARD && Math.abs(guest.y - ward.y) < 5
    this.stay = inside ? this.stay + dt : 0
    this.hold -= dt
    if (this.hold > 0 || !FREE.has(griffin.act)) return
    if ((guest.x - TERRACE[0]) ** 2 + (guest.z - TERRACE[2]) ** 2 < TERRACE[3] ** 2 && Math.abs(guest.y - TERRACE[1]) < 5) {
      this.rest = Math.max(this.rest, LINGER)
      if (griffin.place !== 'home') this.fly('home')
      return
    }
    if (griffin.place === 'ward') {
      if (this.rest > (inside ? 0 : 30)) return
      this.bored = 150
      this.fly('home')
      return
    }
    if (this.stay > 3 && this.bored < 0 && away > ROOM * ROOM) this.fly('ward')
    else if (this.rest < 0) this.fly(this.#random() < 0.7 ? 'home' : 'gate')
  }
}
