import { Quaternion, Vector3 } from 'three/webgpu'
import type { CarState } from '../types'
import { bulkOf, leanOf } from './cut.ts'
import { Glide } from './glide.ts'
import type { Veils } from './veil.ts'

export const NEAREST = 3.4
export const NEAR = 1.35
export const LEAST = 0.2
const SEAT = 1.3
const STEEP = 0.76
const NOW = { times: [0], weights: [1] }
const SOON = [0, 0.12]
const LATER = { times: [0.12, 0.38, 0.7], weights: [0.3, 0.4, 0.3] }
const LASTING = 1.6
const LENS = 0.15
const SCREEN = 3
const FILM = 0.12
const MARGIN = 0.35
const BLUR = 0.1
const CHANGE = 0.14
const TRAVEL = 0.35
const LONG = 2.04
const CROWN = 1.2
const AIRY = 0.8
const FALL = 5
const HILLS = [0.35, 0.6, 0.85]
const BELT = 0.3
const STEPS = [0.2, 0.36, 0.52, 0.68, 0.84, 1]
const CLEAR = 0.4
const CRESTS = [0, 0.12, 0.28]
const TIGHTEN = { top: 17, push: 150 }
const LOOSEN = { top: 5, push: 16 }
const HALF = 1.06
const ACROSS = [-0.75, 0, 0.75]
const HEIGHTS = [-0.85, 0.2]
const HARM = [0, 0.2, 0.6, 0.85, 1, 1.1, 1.2]
const CORNERS = [[-0.66, -0.5], [0.66, -0.5], [-0.66, 0.55], [0.66, 0.55]]
const BUDGET = [7, 24]
const GRAVE = 1.4
const REST = 0.05
const STAY = 0.3
const ROLLING = 1
const WALL = 1 + LASTING
const DOUBT = 0.2
const QUICK = { top: 8, push: 40 }
const HASTY = { top: 15, push: 130 }
const STOP = 150
const CALM = { top: 3.6, push: 11 }
const OPEN = { top: 40, push: 1600 }
const CLOSE = { top: 3, push: 30 }

interface Move {
  side: number
  rise: number
  reach: number
  price: number
}

const priceOf = (side: number, rise: number, reach: number, swing = 1.25) => Math.abs(side) * swing + (rise < 0 ? -rise * 2.5 : rise * 1.6) + (1 - reach) * 1.5
const movesOf = (sides: number[], near: number[], swing?: number): Move[] =>
  [[sides, [-0.08, 0, 0.1, 0.2, 0.32, 0.46], [1]], [near, [0, 0.2, 0.46], [0.8, 0.62, 0.46]]]
    .flatMap(([around, rises, reaches]) =>
      around.flatMap((side) => (side ? [side, -side] : [0])).flatMap((side) => rises.flatMap((rise) => reaches.map((reach) => ({ side, rise, reach, price: priceOf(side, rise, reach, swing) }))))
    )
    .sort((a, b) => a.price - b.price)

const MOVES = movesOf([0, 0.12, 0.25, 0.4, 0.6], [0, 0.25, 0.6])
const PARKED = movesOf([0, 0.12, 0.25, 0.4, 0.6, 0.9, 1.3], [0, 0.25, 0.6, 1.3], 0.8)
const CUTS = movesOf([0, 0.12, 0.25, 0.4, 0.6, 0.9, 1.3, 1.8, 2.5], [0, 0.25, 0.6, 1.3, 2.5])

export class Shelter {
  readonly eye = new Vector3()
  deep = NEAR
  readonly #veils: Veils
  readonly #blocked: (from: Vector3, to: Vector3) => number
  readonly #height: (x: number, z: number) => number
  readonly #side = new Glide()
  readonly #rise = new Glide()
  readonly #reach = new Glide(1)
  readonly #leash = new Glide(1)
  readonly #slice = new Glide(NEAR, 30)
  #goal = MOVES[0]
  #best = MOVES[0]
  #lowest = 0
  #ill = 0
  #haste = false
  #next = -1
  #wait = 0
  #stay = 0
  #moves = MOVES
  #plan = LATER
  readonly #from = new Vector3()
  readonly #probe = new Vector3()
  readonly #speed = new Vector3()
  readonly #pose = new Quaternion()
  #fx = 0
  #fz = 1
  #turn = 0
  #pace = 0
  #yaw = 0
  #low = 0
  #far = 1
  #wide = 1
  #tall = 0.5
  #x = 0
  #y = 0
  #z = 0
  #ex = 0
  #ey = 0
  #ez = 0
  #sin = 0
  #cos = 1
  #up = 0
  #level = 1
  #flat = 1
  #ahead = 1
  #down = 0
  #room = 0
  #start = 0
  #half = 1
  #sunk = 0
  #hover = 0
  #grounded = false
  #afloat = false

  constructor(veils: Veils, blocked: (from: Vector3, to: Vector3) => number, height: (x: number, z: number) => number) {
    this.#veils = veils
    this.#blocked = blocked
    this.#height = height
  }

  reset() {
    this.#goal = this.#best = MOVES[0]
    this.#next = -1
    this.#wait = this.#stay = this.#ill = 0
    this.#haste = false
    this.#side.reset(0)
    this.#rise.reset(0)
    this.#reach.reset(1)
    this.#leash.reset(1)
    this.#slice.reset(NEAR)
  }

  step(from: Vector3, wish: Vector3, { velocity, forward, quaternion, afloat }: CarState, turn: number, tall: number, aspect: number, dt: number, resting = false) {
    const x = wish.x - from.x
    const y = wish.y - from.y
    const z = wish.z - from.z
    const flat = Math.max(0.01, Math.hypot(x, z))
    this.#from.copy(from)
    this.#yaw = Math.atan2(x, z)
    this.#low = Math.atan2(y, flat)
    this.#far = Math.hypot(flat, y)
    this.#tall = tall
    this.#wide = tall * aspect
    const long = Math.hypot(forward.x, forward.z) || 1
    this.#fx = forward.x / long
    this.#fz = forward.z / long
    this.#pose.copy(quaternion)
    this.#afloat = afloat === true
    this.#hover = from.y - this.#height(from.x, from.z)
    this.#grounded = Math.abs(this.#hover - SEAT) < AIRY
    const rolling = dt > 0 && !resting && velocity.lengthSq() > ROLLING
    this.#speed.copy(velocity).multiplyScalar(rolling ? 1 : 0)
    this.#turn = rolling ? turn : 0
    this.#pace = Math.hypot(this.#speed.x, this.#speed.z)
    this.#moves = rolling ? MOVES : PARKED
    this.#plan = rolling ? LATER : NOW
    if (dt === 0) {
      this.#goal = this.#search(CUTS)
      this.#side.reset(this.#goal.side)
      this.#rise.reset(this.#goal.rise)
      this.#reach.reset(this.#reachOf(this.#goal.reach))
    } else {
      this.#choose(dt)
      const { side, rise, reach } = this.#goal
      const { top, push } = this.#haste ? HASTY : this.#goal === MOVES[0] ? CALM : QUICK
      const far = this.#far
      this.#side.step(side, dt, top / far, push / far, STOP / far)
      this.#rise.step(rise, dt, top / far, push / far, STOP / far)
      this.#reach.step(this.#reachOf(reach), dt, top / far, push / far, STOP / far)
    }
    const free = this.#hills()
    const { top, push } = free < this.#leash.value ? TIGHTEN : LOOSEN
    if (dt === 0) this.#leash.reset(free)
    else this.#leash.step(free, dt, top / this.#far, push / this.#far, STOP / this.#far)
    this.#put(this.eye, this.#side.value, this.#rise.value, this.#length)
    this.#cut(dt)
    return this.eye
  }

  get #length() {
    return this.#reachOf(Math.min(this.#reach.value, this.#leash.value))
  }

  #reachOf(reach: number) {
    return Math.min(1, Math.max(NEAREST / this.#far, reach))
  }

  #hills() {
    let least = 1
    for (const after of CRESTS) {
      this.#view(this.#side.value, this.#rise.value, 1, after)
      const x = this.#x
      const y = this.#y
      const z = this.#z
      let past = 0
      let above = 1
      for (const k of STEPS) {
        const gap = y + (this.#ey - y) * k - this.#height(x + (this.#ex - x) * k, z + (this.#ez - z) * k) - CLEAR
        if (gap < 0) {
          least = Math.min(least, past + ((k - past) * above) / (above - gap))
          break
        }
        past = k
        above = gap
      }
    }
    return this.#reachOf(least)
  }

  #tiltOf(rise: number) {
    return Math.max(Math.min(this.#low + rise, Math.max(STEEP, this.#low)), Math.min(this.#low, -0.1))
  }

  #put(out: Vector3, side: number, rise: number, reach: number) {
    const { x, y, z } = this.#from
    const tilt = this.#tiltOf(rise)
    const yaw = this.#yaw + side
    const far = this.#far * reach
    const flat = Math.cos(tilt) * far
    return out.set(x + Math.sin(yaw) * flat, y + Math.sin(tilt) * far, z + Math.cos(yaw) * flat)
  }

  #search(moves: Move[]) {
    let best = moves[0]
    let least = Infinity
    for (const move of moves) {
      if (move.price >= least) break
      const total = this.#total(move, move.price, least)
      if (total >= least) continue
      least = total
      best = move
    }
    this.#next = -1
    return best
  }

  #total(move: Move, price: number, least: number) {
    const harm = this.#harm(move)
    return price + harm >= least ? price + harm : price + Math.max(harm, this.#solid(move))
  }

  #choose(dt: number) {
    this.#wait -= dt
    this.#stay -= dt
    if (this.#next < 0) {
      if (this.#wait > 0) return
      this.#wait = REST
      this.#best = this.#goal
      this.#lowest = this.#goal.price + Math.max(this.#harm(this.#goal), this.#solid(this.#goal))
      this.#ill = this.#lowest
      if (this.#lowest <= MOVES[0].price) return
      this.#next = 0
    }
    for (let left = BUDGET[this.#ill > GRAVE ? 1 : 0]; left > 0; left--) {
      const move = this.#moves[this.#next]
      if (!move || move.price >= this.#lowest) {
        this.#next = -1
        if (this.#best === this.#goal || (this.#stay > 0 && this.#lowest > 0.5)) return
        this.#haste = this.#ill - this.#lowest > GRAVE
        this.#goal = this.#best
        this.#stay = STAY
        return
      }
      this.#next++
      if (move === this.#goal) continue
      const { side, rise, reach } = this.#goal
      const price = move.price + CHANGE + (Math.abs(move.side - side) + Math.abs(move.rise - rise) + Math.abs(move.reach - reach)) * TRAVEL
      if (price >= this.#lowest) continue
      const total = this.#total(move, price, this.#lowest)
      if (total >= this.#lowest) continue
      this.#lowest = total
      this.#best = move
    }
  }

  #solid({ side, rise, reach }: Move) {
    const probe = this.#put(this.#probe, side, rise, this.#reachOf(reach))
    const from = this.#from
    const far = probe.distanceTo(from)
    const free = this.#blocked(from, probe)
    if (free * far >= far - 0.05 || free * far < LONG + BLUR) return 0
    const x = from.x + (probe.x - from.x) * free
    const y = from.y + (probe.y - from.y) * free
    const z = from.z + (probe.z - from.z) * free
    if (y < this.#height(x, z) + 0.3) return WALL
    return this.#veils.maps(x, z) || (1 - free) * this.#depthOf(0) < this.#room + BLUR ? DOUBT : WALL
  }

  #view(side: number, rise: number, reach: number, after: number) {
    const tilt = this.#tiltOf(rise)
    const far = this.#far * reach
    const up = (this.#up = Math.sin(tilt))
    const level = (this.#level = Math.cos(tilt))
    const flat = (this.#flat = level * far)
    const lean = leanOf(tilt)
    const ahead = (this.#ahead = Math.cos(lean))
    const down = (this.#down = Math.sin(lean))
    const yaw = this.#yaw + side + this.#turn * after
    const sin = (this.#sin = Math.sin(yaw))
    const cos = (this.#cos = Math.cos(yaw))
    const x = (this.#x = this.#from.x + this.#speed.x * after)
    const z = (this.#z = this.#from.z + this.#speed.z * after)
    const drift = this.#from.y + this.#speed.y * after
    const y = (this.#y = after && this.#grounded ? Math.min(this.#from.y + this.#pace * after, Math.max(this.#height(x, z) + this.#hover, drift - FALL * after * after)) : drift)
    const ex = (this.#ex = x + sin * flat)
    const ey = (this.#ey = y + up * far)
    const ez = (this.#ez = z + cos * flat)
    const under = this.#height(ex, ez)
    let middle = -Infinity
    let sunk = under > ey ? 1 : 0
    for (const k of HILLS) {
      const hill = this.#height(x + (ex - x) * k, z + (ez - z) * k)
      if (k === 0.6) middle = hill
      if (hill > y - BELT + (ey - y + BELT) * k) sunk = 3
    }
    this.#sunk = sunk
    const below = up + this.#tall * level
    const earth = ((ey - Math.max(under, middle, y - SEAT) - FILM) / below) * (ahead * (level - this.#tall * up) + down * below)
    const bulk = ahead * flat + down * (ey - y + SEAT) + bulkOf(this.#pose, -sin * ahead, -down, -cos * ahead, this.#afloat)
    this.#room = Math.max(LEAST, Math.min(earth, bulk))
    const along = Math.abs(sin * this.#fx + cos * this.#fz)
    const abeam = Math.sqrt(Math.max(0, 1 - along * along))
    this.#half = along * HALF + abeam * LONG
    this.#start = Math.min(1, Math.min(LONG / Math.max(along, 1e-3), HALF / Math.max(abeam, 1e-3), up > 0.05 ? (CROWN * level) / up : Infinity) / flat + BLUR / flat)
  }

  #depthOf(high: number) {
    return this.#ahead * this.#flat + this.#down * (this.#ey - this.#y - high)
  }

  #sees(across: number, high: number, start: number, end: number) {
    const wide = across * this.#half
    return this.#veils.meets(this.#x + this.#cos * wide, this.#y + high, this.#z - this.#sin * wide, this.#ex, this.#ey, this.#ez, start, end)
  }

  #screen(from: number) {
    let count = 0
    for (const [a, b] of CORNERS) {
      const wide = a * this.#wide
      const tall = b * this.#tall
      const flat = this.#level + this.#up * tall
      const rise = this.#level * tall - this.#up
      const start = from / (this.#ahead * flat - this.#down * rise)
      const end = SCREEN / Math.hypot(flat, rise, wide)
      if (start >= end) continue
      const x = this.#cos * wide - this.#sin * flat
      const z = -this.#sin * wide - this.#cos * flat
      if (this.#veils.meets(this.#ex, this.#ey, this.#ez, this.#ex + x, this.#ey + rise, this.#ez + z, start, end) < 1) count++
    }
    return count
  }

  #harm({ side, rise, reach }: Move) {
    const { times, weights } = this.#plan
    const share = this.#reachOf(reach)
    let mean = 0
    let least = 9
    for (let k = 0; k < times.length; k++) {
      this.#view(side, rise, share, times[k])
      let count = 0
      for (const high of HEIGHTS) {
        const end = 1 - (this.#room + BLUR) / this.#depthOf(high)
        for (const across of ACROSS) if (this.#sees(across, high, this.#start, end) < 1) count++
      }
      const bad = HARM[count] + this.#sunk * 0.5 + this.#screen(this.#room) * LENS
      mean += bad * weights[k]
      least = Math.min(least, bad)
    }
    return mean + least * LASTING
  }

  #cut(dt: number) {
    let need = LEAST
    for (const after of SOON) {
      this.#view(this.#side.value, this.#rise.value, this.#length, after)
      const room = this.#room
      const base = Math.min(NEAR, room)
      need = Math.max(need, base)
      for (const high of HEIGHTS) {
        const depth = this.#depthOf(high)
        const start = Math.max(this.#start, 1 - (room + BLUR) / depth)
        const end = 1 - base / depth
        for (const across of ACROSS) {
          const t = this.#sees(across, high, start, end)
          if (t < 1) need = Math.max(need, Math.min(room, (1 - t) * depth + MARGIN))
        }
      }
      if (need < room && this.#screen(base) > 1) need = room
      if (after === 0) {
        const free = this.#blocked(this.#from, this.eye)
        if (free < 0.99 && free * this.eye.distanceTo(this.#from) > LONG + BLUR) need = Math.max(need, Math.min(room, (1 - free) * this.#depthOf(0) + MARGIN))
      }
    }
    const { top, push } = need > this.#slice.value ? OPEN : CLOSE
    if (dt === 0) this.#slice.reset(need)
    else this.#slice.step(need, dt, top, push)
    this.deep = this.#slice.value
  }
}
