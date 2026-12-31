import type { MagicName } from '../../audio/magic.ts'
import type { Text } from '../../types.ts'
import { clamp, damp, ease, lerp, wrapAngle } from '../../wings/math.ts'
import { rounded, type Forest } from '../forest.ts'
import type { Cast } from '../pack.ts'
import type { Ground } from '../shove.ts'
import { CAR, detour, gapTo, nudge } from '../shun.ts'
import { Track } from '../track.ts'
import type { Guest } from '../wolf/wolf.ts'
import { Drape } from './drape.ts'
import { HURT, TALKS } from './lines.ts'
import { Person } from './person.ts'

export type Deed = 'walk' | 'rest' | 'notice' | 'open' | 'bow' | 'talk' | 'close' | 'fly' | 'land' | 'still'

export interface Props {
  sound(name: MagicName, x: number, y: number, z: number, volume?: number, rate?: number): void
  say(text: Text | null): void
  print(x: number, z: number, yaw: number, side: number): void
  stars(x: number, y: number, z: number, count: number): void
  met(): void
}

export interface Home {
  at: readonly number[]
  yaw?: number
  path?: readonly (readonly number[])[]
}

const PACE = 1.05
const BESIDE = 2.75
const BROAD = 0.42
const NEAR = 6.5
const HEARD = 17
const SHY = 13
const BUMP = 2.5
const DEN = 152
const GATE = 27
const TURN = 131
const CLOTH = 26
const LEAVE = 25
const AWAY = 60
const READ = 4.4
const BODY = [[0, 0.45]] as const

export function roundOf({ road, wild }: Forest, home: Home): Float32Array[] {
  const seat = { x: 0, z: 0 }
  const way = { x: 0, z: 0, yaw: 0 }
  const lane = (from: number, to: number) => {
    const list: number[] = []
    const dir = Math.sign(to - from)
    for (let s = from; dir * (to - s) >= 0; s += dir * 2) {
      road.at(s, way)
      wild.push(way.x + Math.cos(way.yaw) * BESIDE * dir, way.z - Math.sin(way.yaw) * BESIDE * dir, BROAD + 0.3, seat)
      list.push(seat.x, seat.z)
    }
    return list
  }
  const out = (home.path ?? [home.at]).map((spot) => [spot[0], spot[2]])
  const back = [...out].reverse()
  return [[...out.flat(), ...lane(TURN + 3, DEN)], lane(DEN, GATE), [...lane(GATE, TURN - 3), ...back.flat()]].map((list) => rounded(wild, Float32Array.from(list), list.length / 2, 1, BROAD))
}

export class Keeper {
  readonly person: Person
  readonly drape: Drape
  readonly track = new Track()
  readonly legs: Float32Array[]
  deed: Deed = 'walk'
  age = 0
  veil = 1
  glow = 1
  gone = false
  awake = false
  leg = 0
  talks = 0
  readonly #forest: Forest
  readonly #ground: Ground
  readonly #props: Props
  readonly #random: () => number
  readonly #car: Guest
  readonly #seat = { x: 0, z: 0 }
  readonly #spot = { x: 0, z: 0 }
  #again = 0
  #called = false
  #give = 0
  #wait = 0
  #away = 0
  #late = 0
  #least = 0
  #creak = 0
  #told = 0
  #startled = 0
  #glance = 0
  #side = 0
  #part = 0
  #left = 0

  constructor(cast: Cast, forest: Forest, ground: Ground, home: Home, car: Guest, props: Props, random: () => number) {
    this.#forest = forest
    this.#ground = ground
    this.#props = props
    this.#random = random
    this.#car = car
    this.person = new Person(cast, ground, random)
    this.drape = new Drape(this.person.bones)
    this.legs = roundOf(forest, home)
    this.track.set(this.legs[0])
    this.person.place(home.at[0], home.at[2], home.yaw ?? 0)
  }

  get met() {
    const { deed } = this
    return deed === 'open' || deed === 'bow' || deed === 'talk' || deed === 'land' || deed === 'fly' || (deed === 'close' && this.age < 0.9)
  }

  honk() {
    const { person, deed } = this
    const car = this.#car
    if (!this.awake || Math.hypot(car.x - person.x, car.z - person.z) > HEARD) return
    if (deed === 'talk') this.#startled = 0.8
    else if (car.speed < 7 && (deed === 'walk' || deed === 'rest' || deed === 'notice')) {
      this.#called = true
      this.#again = 0
      if (deed !== 'notice') this.#go('notice')
    }
  }

  #go(deed: Deed) {
    this.deed = deed
    this.age = 0
    this.#part = 0
  }

  #settle() {
    const { person, legs, track } = this
    const car = this.#car
    let best = Infinity
    let leg = 0
    let at = 0
    legs.forEach((points, k) => {
      const count = points.length / 2
      for (let i = 0; i < count - 6; i += 3) {
        const dx = points[i * 2] - car.x
        const dz = points[i * 2 + 1] - car.z
        const far = Math.hypot(dx, dz)
        const nx = points[i * 2 + 4] - points[i * 2]
        const nz = points[i * 2 + 5] - points[i * 2 + 1]
        const front = (dx * car.fx + dz * car.fz) / (far || 1)
        const meets = -(nx * dx + nz * dz) / ((Math.hypot(nx, nz) || 1) * (far || 1))
        const pay = Math.abs(far - AWAY) + (far < 40 ? 60 : 0) + (front < 0.3 ? 25 : 0) - meets * 12 + this.#random() * 6
        if (pay >= best) continue
        best = pay
        leg = k
        at = i
      }
    })
    this.leg = leg
    const points = legs[leg]
    track.set(points)
    track.at = at
    person.place(points[at * 2], points[at * 2 + 1], Math.atan2(points[at * 2] - points[at * 2 + 4], points[at * 2 + 1] - points[at * 2 + 5]))
    this.drape.lay()
    this.veil = 1
    this.gone = false
    this.#props.say(null)
    this.#go('walk')
  }

  step(dt: number, unseen: boolean) {
    const car = this.#car
    if (!car.here) {
      this.#away += dt
      if (this.#away > LEAVE && this.awake) {
        this.awake = false
        this.#props.say(null)
      }
      if (!this.awake) return
    } else {
      this.#away = 0
      if (!this.awake) {
        this.awake = true
        this.#settle()
      }
    }
    const { person, drape } = this
    this.age += dt
    this.#again -= dt
    this.#startled -= dt
    const near = Math.hypot(car.x - person.x, car.z - person.z)
    if (unseen !== (this.deed === 'still')) unseen ? this.#go('still') : this.#resume()
    const wish = this.deed === 'still' || this.gone ? 0 : 1
    this.glow += (wish - this.glow) * damp(wish ? 2.2 : 4, dt)
    person.relax()
    this.#wrapped()
    this[`_${this.deed}`](dt, near)
    person.step(dt)
    if (this.veil > 0.5 && !this.gone && this.deed !== 'still') this.#prints()
    if (this.gone || this.veil < 1 || (near < CLOTH && this.deed !== 'still')) drape.step(dt, person)
    this.#squeak(dt, near)
  }

  #prints() {
    const { gait } = this.person
    for (let i = 0; i < 2; i++) if (gait.landed[i]) this.#props.print(gait.x[i], gait.z[i], gait.yaw[i], i ? -1 : 1)
  }

  #squeak(dt: number, near: number) {
    const { person } = this
    if (near > 30 || person.speed < 0.3 || this.glow < 0.5) return
    this.#creak -= dt
    if (this.#creak > 0) return
    this.#creak = 1.5 + this.#random() * 1.3
    this.#props.sound('lantern', person.lamp.x, person.lamp.y, person.lamp.z, 0.7, 0.92 + this.#random() * 0.2)
  }

  #wrapped() {
    const { person, drape } = this
    person.rest(-0.07, 0.94, -0.25)
    person.fist = 1
    person.lid = 0.12
    drape.shut = 1
    drape.spread = drape.whirl = drape.flare = drape.lift = 0
    drape.loose = 0
  }

  #toward() {
    const { person } = this
    const car = this.#car
    const { lens } = car
    const x = lerp(car.x, lens.x, 0.6)
    const z = lerp(car.z, lens.z, 0.6)
    return Math.atan2(person.x - x, person.z - z)
  }

  #onward() {
    const { person, track } = this
    const i = clamp(track.at + 3, 0, track.count - 1)
    return Math.atan2(person.x - track.points[i * 2], person.z - track.points[i * 2 + 1])
  }

  #watch(keen = 1) {
    const { lens } = this.#car
    this.person.look(lens.x, lens.y - 0.4, lens.z, keen)
  }

  #struck() {
    const { person, drape } = this
    const car = this.#car
    if (car.speed < BUMP || Math.abs(car.y - person.y) > 3 || gapTo(car, person.x, person.z, CAR[0], CAR[1]) > 0.28) return false
    const push = Math.min(car.speed, 16)
    const along = push * ((person.x - car.x) * car.fx + (person.z - car.z) * car.fz < 0 ? -0.85 : 0.85)
    drape.toss(person, car.fx * along, 7 + push * 0.12, car.fz * along)
    this.gone = true
    this.veil = 0
    this.glow = 0
    this.#props.say(null)
    this.#props.sound('cloakOpen', person.x, person.y + 1.2, person.z, 1, 1.15)
    this.#props.sound('pop', person.x, person.y + 1, person.z, 0.8, 1.1)
    this.#props.stars(person.x, person.y + 1.1, person.z, 9)
    this.#go('fly')
    return true
  }

  #clear(dt: number) {
    const { person } = this
    const car = this.#car
    if (Math.abs(car.y - person.y) < 3) nudge(car, person, BODY, CAR[0], CAR[1], dt * 3)
    const seat = this.#seat
    if (!this.#forest.wild.push(person.x, person.z, BROAD, seat)) return
    const dx = seat.x - person.x
    const dz = seat.z - person.z
    const share = Math.min(1, (dt * 2.4) / (Math.hypot(dx, dz) || 1))
    person.x += dx * share
    person.z += dz * share
  }

  #stroll(dt: number, speed: number) {
    const { person, track } = this
    const car = this.#car
    const { points, count, end } = track
    track.move(person.x, person.z)
    const ahead = Math.min(track.at + 2, count - 1)
    const left = end - track.at
    let x = points[ahead * 2]
    let z = points[ahead * 2 + 1]
    const gap = gapTo(car, person.x, person.z, CAR[0], CAR[1])
    const rush = car.speed > 2 && gap < 15
    this.#give += ((rush ? 0.75 : 0) - this.#give) * damp(2.4, dt)
    if (this.#give > 0.02) {
      const from = Math.max(0, ahead - 1)
      const dx = points[ahead * 2] - points[from * 2]
      const dz = points[ahead * 2 + 1] - points[from * 2 + 1]
      const long = Math.hypot(dx, dz) || 1
      x -= (dz / long) * this.#give
      z += (dx / long) * this.#give
    }
    if (gap < 6 && Math.abs(car.y - person.y) < 3 && detour(car, person, x, z, CAR[0] + 0.7, CAR[1] + 0.7, this.#spot)) {
      x = this.#spot.x
      z = this.#spot.z
    }
    const last = Math.hypot(points[end * 2] - person.x, points[end * 2 + 1] - person.z)
    const yaw = last < 0.35 ? person.yaw : Math.atan2(person.x - x, person.z - z)
    let pace = speed * clamp(1.25 - Math.abs(wrapAngle(yaw - person.yaw)) * 0.8, 0.12, 1)
    if (rush && gap < 4) pace *= 0.4
    if (left < 2) pace = Math.min(pace, last < 0.3 ? 0 : 0.3 + last * 0.7)
    person.drive(dt, pace, yaw, 1.6, 2.6)
    this.#late += dt
    if (left < this.#least) {
      this.#least = left
      this.#late = 0
    }
    if (last < 0.4 && !left) return true
    return this.#late > 14
  }

  #next() {
    this.leg = (this.leg + 1) % this.legs.length
    this.track.set(this.legs[this.leg])
    this.#resume()
  }

  #resume() {
    const { track, person } = this
    track.seek(person.x, person.z)
    this.#least = Infinity
    this.#late = 0
    this.#go('walk')
  }

  #mind(near: number) {
    const car = this.#car
    if (car.here && near < NEAR && car.still > 0.35 && this.#again <= 0) {
      this.#called = false
      this.#go('notice')
    }
  }

  #wander(dt: number) {
    const { person } = this
    this.#glance -= dt
    if (this.#glance < 0) {
      this.#glance = 1.4 + this.#random() * 3
      this.#side = this.#random() < 0.45 ? 0 : (this.#random() - 0.5) * 1.6
    }
    person.face = this.#side
    person.nod = this.#side ? 0.04 : -0.08
  }

  _walk(dt: number, near: number) {
    const done = this.#stroll(dt, PACE)
    this.#clear(dt)
    this.#wander(dt)
    if (this.#struck()) return
    if (done) {
      this.#wait = 5 + this.#random() * 4
      this.#go('rest')
    } else this.#mind(near)
  }

  _rest(dt: number, near: number) {
    const { person } = this
    person.drive(dt, 0, person.yaw, 2, 2)
    this.#clear(dt)
    this.#wander(dt)
    person.raise = ease(0.6, 1.4, this.age) * (1 - ease(this.#wait - 1.4, this.#wait - 0.6, this.age))
    person.hold(0.42, lerp(0.98, 1.36, person.raise), -0.24)
    if (this.#struck()) return
    if (this.age > this.#wait) this.#next()
    else this.#mind(near)
  }

  _notice(dt: number, near: number) {
    const { person } = this
    const car = this.#car
    person.drive(dt, 0, this.#toward(), 2.4, 3)
    this.#clear(dt)
    this.#watch()
    person.brow = 0.7
    person.tilt = 0.16 * ease(0.3, 0.7, this.age)
    if (this.#struck()) return
    const lost = this.#called ? near > HEARD + 3 || this.age > 6 : near > NEAR + 2 || car.speed > 1.6
    if (lost) this.#resume()
    else if (this.age > 0.75 && (this.#called || car.still > 1) && Math.abs(wrapAngle(this.#toward() - person.yaw)) < 0.5) this.#go('open')
  }

  #arms(out: number) {
    const { person } = this
    person.hold(lerp(0.41, 0.6, out), lerp(0.98, 1.27, out), lerp(-0.17, -0.15, out))
    person.rest(lerp(-0.07, -0.64, out), lerp(0.94, 1.3, out), lerp(-0.25, -0.12, out))
    person.fist = 1
    person.handy = 12
  }

  _open(dt: number) {
    const { person, drape, age: t } = this
    person.drive(dt, 0, this.#toward(), 2.4, 2.2)
    this.#clear(dt)
    if (this.#struck()) return
    const gather = ease(0, 0.26, t) * (1 - ease(0.32, 0.5, t))
    const out = ease(0.32, 0.66, t)
    this.#arms(out)
    this.#watch()
    person.squat = gather * 0.75
    person.nod -= gather * 0.35
    person.brow = out
    person.smile = out
    person.lid = -0.15 * out
    drape.shut = 1 - ease(0.3, 0.55, t)
    drape.spread = ease(0.3, 0.52, t)
    drape.loose = 0.85
    drape.flare = 26 * ease(0.32, 0.42, t) * (1 - ease(0.55, 0.85, t))
    this.veil = 1 - ease(0.3, 1.7, t)
    if (this.#part === 0 && t > 0.26) {
      this.#part = 1
      this.#props.sound('cloakOpen', person.x, person.y + 1.2, person.z)
    }
    if (t > 2.2) this.#go('bow')
  }

  _bow(dt: number, near: number) {
    const { person, drape, age: t } = this
    person.drive(dt, 0, this.#toward(), 2.4, 2)
    this.#clear(dt)
    if (this.#struck()) return
    const down = ease(0, 0.55, t) * (1 - ease(1.05, 1.6, t))
    this.veil = 0
    this.#arms(1)
    this.#watch(1 - down * 0.8)
    person.bow = down * 0.9
    person.rest(lerp(-0.64, -0.6, down), lerp(1.3, 1.02, down), lerp(-0.12, 0.2, down))
    person.lid = down * 0.8
    person.smile = 1
    person.nod -= down * 0.3
    drape.shut = 0
    drape.spread = 1
    drape.loose = 0.75
    if (!this.#part && t > 0.5) {
      this.#part = 1
      if (near < 20) this.#props.met()
    }
    if (t > 1.75) {
      this.#left = 0
      this.#go('talk')
    }
  }

  _talk(dt: number, near: number) {
    const { person, drape, age: t } = this
    const car = this.#car
    person.drive(dt, 0, this.#toward(), 2.4, 1.6)
    this.#clear(dt)
    if (this.#struck()) return
    this.veil = 0
    const lines = TALKS[this.talks % TALKS.length]
    const calm = ease(0, 0.7, t)
    const turn = t > 0.2 && t < 0.2 + READ ? 0 : t > 0.5 + READ && t < 0.5 + READ * 2 ? 1 : -1
    const line = turn < 0 ? null : lines[turn as 0 | 1]
    const since = t - (turn ? 0.5 + READ : 0.2)
    const speaks = !!line && since < 0.5 + line.pt.length * 0.055
    const beat = Math.sin(since * 9.4) * Math.sin(since * 3.1 + 0.6)
    this.#told += ((speaks ? 1 : 0) - this.#told) * damp(8, dt)
    person.hold(lerp(0.6, 0.41, calm), lerp(1.27, 1, calm), -0.17)
    person.rest(lerp(-0.64, -0.36, calm), lerp(1.3, 0.92 + this.#told * (0.12 + beat * 0.07), calm), lerp(-0.12, -0.3 - this.#told * 0.06, calm))
    person.fist = 1 - calm * 0.85
    person.handy = 9
    this.#watch()
    person.talk = this.#told * (0.35 + 0.65 * Math.abs(beat))
    person.smile = speaks ? 0.5 : 1
    person.brow = turn === 1 ? 0.75 : 0.25
    person.tilt = turn === 1 ? -0.15 : 0.1
    person.lid = this.#startled > 0 ? -0.5 : 0.05
    if (this.#startled > 0) person.brow = 1
    drape.shut = calm * 0.12
    drape.spread = 1 - ease(0, 0.6, t)
    drape.loose = lerp(0.75, 0.25, calm)
    if (turn !== this.#part - 1) {
      this.#part = turn + 1
      this.#props.say(line)
    }
    this.#left = car.speed > 3 || near > 13 ? this.#left + dt : 0
    if (t < READ * 2 + 0.9 && this.#left < 0.35) return
    this.#props.say(null)
    this.talks++
    this.#go('close')
  }

  _close(dt: number) {
    const { person, drape, age: t } = this
    const wrap = ease(0, 0.4, t)
    person.drive(dt, 0, t < 0.35 ? this.#toward() : this.#onward(), 2.4, 4)
    this.#clear(dt)
    if (this.#struck()) return
    person.rest(lerp(-0.4, -0.07, wrap), lerp(1.15, 0.94, wrap), lerp(-0.32, -0.25, wrap))
    person.fist = 1
    person.handy = 13
    person.squat = 0.25 * ease(0.1, 0.4, t) * (1 - ease(0.7, 1.2, t))
    if (t < 0.5) this.#watch()
    person.smile = 1
    drape.shut = ease(0.05, 0.4, t)
    drape.loose = 0.7 * (1 - ease(0.8, 1.5, t))
    drape.whirl = 8 * ease(0.15, 0.4, t) * (1 - ease(0.7, 1.3, t))
    drape.flare = 9 * ease(0.15, 0.4, t) * (1 - ease(0.6, 1, t))
    this.veil = ease(0.35, 1.5, t)
    if (this.#part === 0 && t > 0.1) {
      this.#part = 1
      this.#props.sound('cloakClose', person.x, person.y + 1.2, person.z)
    }
    if (t < 1.7) return
    this.veil = 1
    this.#again = SHY
    this.#resume()
  }

  _fly(dt: number) {
    const { person } = this
    person.drive(dt, 0, person.yaw, 8, 2)
    this.veil = ease(1, 1.75, this.age)
    if (this.age < 1.9) return
    this.gone = false
    this.#aside()
    this.drape.lay()
    this.veil = 1
    this.#go('land')
  }

  #aside() {
    const { person } = this
    const car = this.#car
    const { wild, road } = this.#forest
    const { x, z } = person
    const floor = this.#ground(x, z)
    let best = -Infinity
    const spot = this.#spot
    spot.x = x
    spot.z = z
    for (let i = 0; i < 24; i++) {
      const a = (i / 12) * Math.PI
      const far = i < 12 ? 2.4 : 3.6
      const px = x + Math.cos(a) * far
      const pz = z + Math.sin(a) * far
      const room = wild.room(px, pz)
      if (room < 0.6 || Math.abs(this.#ground(px, pz) - floor) > 1.1) continue
      const pay = Math.min(room, 1.2) + Math.min(gapTo(car, px, pz, CAR[0], CAR[1]), 3) * 0.8 - (Math.abs(road.near(px, pz).off) < BESIDE - 0.4 ? 1.6 : 0)
      if (pay <= best) continue
      best = pay
      spot.x = px
      spot.z = pz
    }
    person.place(spot.x, spot.z, Math.atan2(spot.x - car.x, spot.z - car.z))
  }

  _land(dt: number, near: number) {
    const { person, age: t } = this
    person.drive(dt, 0, this.#toward(), 2.4, 2)
    this.#clear(dt)
    this.veil = 1 - ease(0.1, 1, t)
    if (this.#struck()) return
    const pat = ease(0.9, 1.1, t) * (1 - ease(1.9, 2.2, t))
    const tap = Math.abs(Math.sin((t - 0.9) * 9)) * 0.09
    person.rest(-0.07 + pat * 0.02, lerp(0.94, 1.12 - Math.floor((t - 0.9) * 2.9) * 0.1, pat), -0.25 - tap * pat)
    if (t > 0.9 && t < 2.1) {
      person.nod = -0.45
      person.face = -0.1
    } else this.#watch()
    person.brow = 0.9
    person.lid = t < 0.9 ? -0.5 : 0
    if (this.#part === 0 && t > 0.15) {
      this.#part = 1
      this.#props.sound('pop', person.x, person.y + 1, person.z, 0.6, 0.9)
    }
    if (this.#part === 1 && t > 2.2) {
      this.#part = 2
      this.#props.say(HURT)
      if (near < 24) this.#props.met()
    }
    if (this.#part === 2) {
      const since = t - 2.2
      person.talk = since < 1.7 ? 0.35 + 0.65 * Math.abs(Math.sin(since * 9.4)) : 0
      person.smile = since < 1.7 ? 0.4 : 1
      person.tilt = 0.14
    }
    if (t < 6.4) return
    this.#props.say(null)
    this.#go('close')
  }

  _still(dt: number) {
    const { person } = this
    person.drive(dt, 0, person.yaw, 4, 2)
    this.#props.say(null)
    this.veil = 1
    this.gone = false
    this.#clear(dt)
  }
}
