import { span } from './dice.ts'
import type { Home } from './homes.ts'
import type { Person, Town } from './person.ts'
import { arriveBy } from './errands.ts'
import { begin } from './stays.ts'
import { REAL } from '../real.ts'

export interface View {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly toX: number
  readonly toZ: number
  sees(x: number, y: number, z: number, margin: number): boolean
}

const TICK = 0.16
const FAR = 105
const HORIZON = 62
const CLOSER = 40
const REACH = 24
const SPREAD = 0.4
const LIMIT = 190
const SLACK = 12
const TIGHT = 4
const JUMP = 60
const SIDE = 1.5
const CALM = 0.34
const EAGER = 1.1
const BROAD = 0.0045
const LEAST = 0.55
const BRISK = 11
const HASTE = 5
const HURRY = 14
const SWING = 2.2
const CALMED = 0.35
const STILL = 1.5
const GAZE = 0.42
const FOCUS = 2.5
const USELESS = 20
const LOOKS = 9
const STALE = 0.5
const EDGE = 0.45
const EMERGING = 0.09
const STRIDE = 0.55
const LANE = 1.7
const RAYS = [0, -1, 1, -0.5, 0.5]
const FLOOD = 12
const TRICKLE = 4
const STAGGER = 0.012
const ASTRAY = 45
const BECKON = 0.3
const GENTLE = 8
const STAGE = 44
const DOORSTEP = 5
const REFUSED = 4
const WINGS = [7, 11, 16, 22, 29]
const SECTORS = 12
const GLIMPSES = 2
const LEVEL = 0.9
const WIDTH = 0.3
const REACHED = 0.86
const SETTLED = new Set(['swim', 'skate', 'ride'])
const wing = { x: REAL, y: REAL, z: REAL }

export class Stream {
  readonly #homes: Home[]
  readonly #town: Town
  readonly #dress: (person: Person, home: Home) => void
  #clock = REAL
  #looks = 0
  #x = NaN
  #z = NaN
  #toX = REAL
  #toZ = REAL
  #swing = REAL
  #steady = REAL
  #slack = SLACK
  #horizon = HORIZON
  #eager = EAGER
  #fresh = true
  #queue: Home[] = []
  #spare: Person[] = []
  #poured = 0
  #called = REAL

  constructor(homes: Home[], town: Town, dress: (person: Person, home: Home) => void) {
    this.#homes = homes
    this.#town = town
    this.#dress = dress
    const { length } = town.people
    this.#horizon = Math.min(HORIZON, Math.max(CLOSER, REACH + SPREAD * length))
    this.#eager = Math.max(LEAST, EAGER - BROAD * length)
  }

  get horizon() {
    return this.#horizon
  }

  #locate(home: Home) {
    const { route } = home
    if (!route) return
    route.stroll(home, this.#town.time)
    home.x = route.px
    home.z = route.pz
    home.y = route.py || this.#town.ground.height(home.x, home.z)
  }

  #hidden(home: Home, x: number, y: number, z: number, view: View, far: number) {
    return span(x - this.#x, z - this.#z) > far || !view.sees(x, y + 0.9, z, 2.5) || this.#masked(home, x, y, z, view)
  }

  #vacant(home: Home, view: View) {
    const orbit = home.pose === 'swim' || home.pose === 'skate' ? home.radius : 0
    const a = home.seed * 6.28
    return this.#hidden(home, home.x + Math.sin(a) * orbit, home.y, home.z + Math.cos(a) * orbit, view, this.#horizon)
  }

  #doubt(home: Home) {
    if (home.asked === this.#town.time) return false
    home.asked = -STALE
    this.#looks++
    return true
  }

  covers({ actor }: Person, home: Home, view: View) {
    home.asked = this.#town.time
    return (home.masked = this.#blocked(actor.x, actor.y, actor.z, view, EDGE + this.#town.threat.speed * EMERGING))
  }

  #masked(home: Home, x: number, y: number, z: number, view: View) {
    const { time } = this.#town
    if (time - home.asked < STALE) return home.masked
    if (this.#looks <= 0) return false
    this.#looks--
    home.asked = time
    return (home.masked = this.#blocked(x, y, z, view, home.route && !home.person ? LANE : EDGE))
  }

  #blocked(x: number, y: number, z: number, view: View, edge: number) {
    const { solids } = this.#town
    const dx = x - view.x
    const dy = y + 1.2 - view.y
    const dz = z - view.z
    const flat = span(dx, dz)
    if (flat < 9) return false
    const steps = Math.ceil(flat / STRIDE)
    for (let n = 0; n < RAYS.length; n++) {
      const side = RAYS[n] * edge
      const sx = (-dz / flat) * side
      const sz = (dx / flat) * side
      let open = true
      for (let i = 4; i < steps && open; i++) {
        const t = i / steps
        open = !solids.inside(view.x + (dx + sx) * t, view.y + dy * t, view.z + (dz + sz) * t)
      }
      if (open) return false
    }
    return true
  }

  #rate(view: View) {
    const homes = this.#homes
    const lean = CALM + Math.max(this.#eager * Math.min(1, this.#town.threat.speed / BRISK), GAZE * this.#steady)
    this.#slack = Math.max(TIGHT, (SLACK * (SIDE - lean)) / (SIDE - CALM))
    const useless = USELESS * this.#steady
    const { x, z, toX, toZ } = view
    for (let i = 0; i < homes.length; i++) {
      const home = homes[i]
      const { person, scene } = home
      let dx = 0
      let dz = 0
      if (person) {
        dx = person.actor.x - x
        dz = person.actor.z - z
      } else {
        if (home.route) this.#locate(home)
        dx = (scene ? scene.x : home.x) - x
        dz = (scene ? scene.z : home.z) - z
      }
      const rank = (Math.sqrt(dx * dx + dz * dz) * SIDE - (dx * toX + dz * toZ) * lean) * home.pull
      home.rank = rank + (home.masked ? useless : 0) + (person !== null && person.tries > 0 ? ASTRAY : 0)
    }
  }

  #gather() {
    const { people } = this.#town
    const wanted = this.#homes.filter(({ rank }) => rank < LIMIT).sort((a, b) => a.rank - b.rank).slice(0, people.length)
    const kept = new Set(wanted)
    this.#queue = wanted.filter(({ person }) => !person).reverse()
    this.#spare = people.filter(({ home }) => home && !kept.has(home)).concat(people.filter(({ home }) => !home))
    this.#poured = 0
  }

  #pour(count: number, first: boolean) {
    while (count-- > 0 && this.#queue.length && this.#spare.length) this.#move(this.#spare.pop()!, this.#queue.pop()!, first ? -STAGGER * this.#poured++ : 1)
    if (!this.#spare.length) this.#queue.length = 0
  }

  async ready(view: View, full: boolean, rest: () => Promise<void> | null) {
    this.#x = view.x
    this.#z = view.z
    this.#rate(view)
    await rest()
    this.#gather()
    await rest()
    if (!full) return this.#pour(TRICKLE, true)
    this.#fresh = false
    while (this.#queue.length) {
      await rest()
      this.#pour(4, false)
    }
  }

  update(dt: number, view: View) {
    this.#clock -= dt
    const moved = span(view.x - this.#x, view.z - this.#z)
    const jump = !(moved < JUMP)
    this.#x = view.x
    this.#z = view.z
    if (dt > 0) this.#swing += (span(view.toX - this.#toX, view.toZ - this.#toZ) / dt - this.#swing) * Math.min(1, dt * 9)
    this.#toX = view.toX
    this.#toZ = view.toZ
    this.#steady = Math.min(1, Math.max(0, this.#steady + (this.#swing < CALMED && moved < STILL * dt ? dt / FOCUS : dt * -3)))
    if (jump) {
      this.#rate(view)
      this.#gather()
    }
    if (this.#queue.length) {
      this.#pour(this.#fresh ? TRICKLE : FLOOD, this.#fresh)
      if (!this.#queue.length) this.#fresh = false
      return
    }
    if (this.#clock > 0) return
    this.#clock = TICK
    this.#looks = LOOKS
    this.#rate(view)
    const most = this.#swing > SWING ? HURRY : HASTE
    let swaps = 0
    while (swaps < most && this.#swap(view)) swaps++
    const { threat, time } = this.#town
    if (swaps || threat.speed > GENTLE || time < this.#called) return
    this.#called = time + BECKON
    this.#beckon(view)
  }

  #swap(view: View) {
    let best: Home | null = null
    for (const home of this.#homes) {
      if (home.person || home.rank > LIMIT || (best && home.rank >= best.rank)) continue
      if (this.#vacant(home, view)) best = home
    }
    if (!best || (this.#doubt(best) && !this.#vacant(best, view))) return false
    const person = this.#free(best.rank + this.#slack, view)
    if (!person) return false
    this.#move(person, best, view.sees(best.x, best.y + 0.9, best.z, 2.5) ? 0 : 1)
    return true
  }

  #free(least: number, view: View) {
    let person: Person | null = null
    let worst: Home | null = null
    for (const p of this.#town.people) {
      const { home, actor, mode } = p
      if (!home) return p
      if ((worst && home.rank <= worst.rank) || home.rank < least || mode === 'fly' || mode === 'leap') continue
      if (!this.#hidden(home, actor.x, actor.y, actor.z, view, FAR)) continue
      worst = home
      person = p
    }
    if (!person || !worst) return null
    const { x, y, z } = person.actor
    return this.#doubt(worst) && !this.#hidden(worst, x, y, z, view, FAR) ? null : person
  }

  #beckon(view: View) {
    const { time, finder } = this.#town
    if (finder.busy) return
    let best: Home | null = null
    for (const home of this.#homes) {
      if (home.person || home.route || home.lost || home.shut > time || (best && home.rank >= best.rank) || SETTLED.has(home.pose)) continue
      const far = span(home.x - view.x, home.z - view.z)
      if (far > DOORSTEP && far < STAGE) best = home
    }
    if (!best) return
    best.shut = time + REFUSED
    const person = this.#free(best.rank + this.#slack, view)
    if (!person || !this.#wings(best, view)) return
    this.#move(person, best, 1)
    arriveBy(this.#town, person, wing.x, wing.y, wing.z)
  }

  #wings({ x: hx, y: hy, z: hz }: Home, view: View) {
    const { solids, finder, threat, luck } = this.#town
    const turn = luck() * 6.28
    let found = false
    for (const far of WINGS) {
      let looks = GLIMPSES
      for (let i = 0; i < SECTORS; i++) {
        const a = turn + (i * 6.28) / SECTORS
        const x = hx + Math.sin(a) * far
        const z = hz + Math.cos(a) * far
        if (span(x - view.x, z - view.z) < DOORSTEP || threat.covers(x, z, 1)) continue
        const y = solids.floor(x, z, hy + 0.5)
        if (Math.abs(y - hy) > LEVEL || !solids.roomy(x, y, z, WIDTH)) continue
        if (view.sees(x, y + 0.9, z, 1) && (looks-- <= 0 || !this.#blocked(x, y, z, view, EDGE))) continue
        const clear = finder.clear(x, y, z, x + (hx - x) * REACHED, z + (hz - z) * REACHED, WIDTH)
        if (found && !clear) continue
        found = true
        wing.x = x
        wing.y = y
        wing.z = z
        if (clear) return true
      }
    }
    return found
  }

  #move(person: Person, home: Home, born: number) {
    const { home: old } = person
    if (old) {
      old.person = null
      if (old.scene) old.scene.live--
    }
    person.home = home
    person.body.who = home.id
    home.person = person
    if (home.scene) home.scene.live++
    person.born = born
    this.#dress(person, home)
    begin(this.#town, person)
  }
}
