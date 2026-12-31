import type { Line } from './line.ts'

export type CarKind = 'engine' | 'tender' | 'wagon' | 'coach' | 'diner' | 'lounge' | 'last'

export interface Berth {
  readonly kind: CarKind
  readonly long: number
  readonly nose: number
}

const GAP = 0.8
const ROW: readonly (readonly [CarKind, number])[] = [['engine', 8.2], ['tender', 4.4], ['wagon', 9.4], ['coach', 9.2], ['diner', 9.2], ['lounge', 9.2], ['last', 9.2]]

export const TRAIN: readonly Berth[] = ROW.map(([kind, long], i) => ({ kind, long, nose: ROW.slice(0, i).reduce((sum, car) => sum + car[1] + GAP, 0) }))
export const LENGTH = TRAIN[TRAIN.length - 1].nose + TRAIN[TRAIN.length - 1].long
export const WAGON = TRAIN[2]
export const DECK = 1.1
export const WAIT = 18
export const EVERY = 4
const HALT = [224, -97] as const
const PULL = 0.95
const BRAKE = 1.15
const SWAY = 2.7
const FIRST = 0.35

export interface Pace {
  readonly cruise: number
  readonly platform: number
}

const NIGHT: Pace = { cruise: 11.8, platform: 6.5 }
const EXPRESS: Pace = { cruise: 18.5, platform: 7.5 }

class Lap {
  readonly times: Float64Array
  readonly speeds: Float64Array
  readonly total: number

  constructor(line: Line, stop: number, pace: Pace, steps: number) {
    const gap = line.long / steps
    const limit = new Float64Array(steps + 1)
    for (let i = 0; i <= steps; i++) {
      const s = stop + i * gap
      let bend = 0
      for (let k = 0; k <= 6; k++) bend = Math.max(bend, Math.abs(line.bend(s - k * 9)))
      const free = Math.min(pace.cruise, Math.sqrt((pace.cruise > 15 ? SWAY * 2 : SWAY) / Math.max(1e-4, bend)))
      const left = line.long - i * gap
      limit[i] = left < 46 ? Math.min(free, pace.platform + (left / 46) * 3) : free
    }
    limit[0] = 0
    limit[steps] = 0
    const speed = Float64Array.from(limit)
    for (let i = 1; i <= steps; i++) speed[i] = Math.min(speed[i], Math.sqrt(speed[i - 1] ** 2 + 2 * PULL * gap))
    for (let i = steps - 1; i >= 0; i--) speed[i] = Math.min(speed[i], Math.sqrt(speed[i + 1] ** 2 + 2 * BRAKE * gap))
    this.speeds = speed
    this.times = new Float64Array(steps + 1)
    for (let i = 1; i <= steps; i++) this.times[i] = this.times[i - 1] + (2 * gap) / (speed[i - 1] + speed[i])
    this.total = this.times[steps]
  }
}

export class Timetable {
  readonly line: Line
  readonly stop: number
  readonly laps: readonly Lap[]
  lap = 0
  time = 0
  s: number
  speed = 0
  waiting = true
  #steps: number
  #gap: number

  constructor(line: Line) {
    this.line = line
    this.stop = line.near(HALT[0], HALT[1])
    this.#steps = 472
    this.#gap = line.long / this.#steps
    this.laps = [NIGHT, EXPRESS].map((pace) => new Lap(line, this.stop, pace, this.#steps))
    this.s = this.stop
  }

  express(lap = this.lap) {
    return lap % EVERY === EVERY - 1
  }

  #table(lap = this.lap) {
    return this.laps[this.express(lap) ? 1 : 0]
  }

  round(lap = this.lap) {
    return WAIT + this.#table(lap).total
  }

  advance(delta: number, held = false) {
    if (!(held && this.waiting && this.time + delta > WAIT - FIRST)) this.time += delta
    while (this.time >= this.round()) {
      this.time -= this.round()
      this.lap++
    }
    this.#settle()
  }

  #settle() {
    const table = this.#table()
    const run = this.time - WAIT
    this.waiting = run <= 0
    if (this.waiting) {
      this.s = this.stop
      this.speed = 0
      return
    }
    const times = table.times
    let low = 0
    let high = this.#steps
    while (high - low > 1) {
      const mid = (low + high) >> 1
      if (times[mid] <= run) low = mid
      else high = mid
    }
    const a = table.speeds[low]
    const b = table.speeds[high]
    const span = times[high] - times[low]
    const t = (run - times[low]) / span
    this.speed = a + (b - a) * t
    this.s = this.line.wrap(this.stop + low * this.#gap + (a + (a + (b - a) * t)) * 0.5 * t * span)
  }

  #when(way: number, lap: number) {
    const table = this.#table(lap)
    const spot = Math.min(this.#steps, Math.max(0, way / this.#gap))
    const i = Math.min(this.#steps - 1, Math.floor(spot))
    const a = table.speeds[i]
    const b = table.speeds[i + 1]
    const far = (spot - i) * this.#gap
    const span = table.times[i + 1] - table.times[i]
    const pull = (b - a) / span
    const took = Math.abs(pull) < 1e-6 ? far / a : (Math.sqrt(Math.max(0, a * a + 2 * pull * far)) - a) / pull
    return WAIT + table.times[i] + took
  }

  due(s: number) {
    const way = this.line.ahead(this.stop, s)
    const now = this.#when(way, this.lap)
    return now >= this.time ? now - this.time : this.round() - this.time + this.#when(way, this.lap + 1)
  }

  put(s: number, lap = this.lap) {
    this.lap = lap
    this.time = this.#when(this.line.ahead(this.stop, s), lap)
    this.#settle()
  }

  bring(s: number, seconds: number) {
    this.put(s, this.lap + EVERY - (this.lap % EVERY))
    this.time -= seconds
    while (this.time < 0) {
      this.lap--
      this.time += this.round()
    }
    this.#settle()
  }
}
