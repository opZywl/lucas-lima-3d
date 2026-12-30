import type { Rest } from '../core/rest'

export interface Relief {
  visual: Float32Array
  samples: number
  size: number
}

export interface Spot {
  x: number
  y: number
  z: number
}

type River = readonly (readonly [x: number, y: number, z: number, width: number])[]

export const PLOT = 8
export const NEAR = 36
const PLOTS = 176
const FIRST = (PLOTS * PLOT) / 2
const HALF = PLOT / 2
const BLOCK = 4
const SKIRT = 1
const PIXEL = 2 * SKIRT
const FINE = 64
const NOTHING = -32768
const TILE = 16
const AROUND = 14
const MARGIN = 0.35
const DIP = [3, 5, 5]
const BANK = 14
const SEA = -1
const SOLID = 0.92
const STRIDE = 4
const TRIALS = 3
const LAZY = 6
const BITE = 16
const SPREAD = 0.07
const CALLS = 6
const LEAST = 48
const PATIENCE = 3
const FAR = 200
const CUT = 12
const STILL = 1
const SLOW = 0.4
const AHEAD = 0.11
const WIDEST = 7
const RISE = 0.5
const BELOW = 1e6

interface Aim extends Spot {
  room: number
}

const nowhere = (): Aim => ({ x: 0, y: -BELOW, z: 0, room: -1 })

export const plotsOver = (x0: number, z0: number, x1: number, z1: number, visit: (plot: number, column: number, row: number) => void) => {
  const west = Math.floor((x0 + FIRST) / PLOT)
  const east = Math.floor((x1 + FIRST) / PLOT)
  const north = Math.floor((z0 + FIRST) / PLOT)
  const south = Math.floor((z1 + FIRST) / PLOT)
  if (west < 0 || north < 0 || east >= PLOTS || south >= PLOTS) return false
  for (let row = north; row <= south; row++) for (let column = west; column <= east; column++) visit(row * PLOTS + column, column - west, row - north)
  return true
}

export function drape({ visual, samples }: Relief, step: number, low: Float32Array, from: number, upTo: number) {
  const span = step * 2
  const heights = new Float32Array(9)
  const drawn = new Float32Array(9)
  const at = [0, 0, 0]
  for (let north = from; north < upTo; north += span)
    for (let west = 0; west < samples - 1; west += span)
      for (let middle = step; middle >= 0; middle--) {
        at[1] = middle
        at[2] = span
        let most = -Infinity
        let jump = 0
        for (let j = 0; j < 3; j++)
          for (let i = 0; i < 3; i++) {
            const height = visual[(north + at[j]) * samples + west + at[i]]
            if (middle < step) jump = Math.max(jump, Math.abs(height - drawn[j * 3 + i]))
            drawn[j * 3 + i] = height
            if (height > most) most = height
          }
        const slack = jump / (2 * middle + 2)
        for (let i = 0; i < 9; i++) heights[i] = drawn[i] - slack
        if (middle < step) {
          const corner = (north + middle) * samples + west + middle
          heights[4] = Math.min(drawn[4], visual[corner + 1], visual[corner + samples], visual[corner + samples + 1]) - slack
        }
        if (most < SEA) {
          for (let v = 0; v <= span; v++) low.fill(most, (north + v) * samples + west, (north + v) * samples + west + span + 1)
          break
        }
        for (let j = 0; j < 2; j++) {
          const tall = at[j + 1] - at[j]
          if (!tall) continue
          for (let i = 0; i < 2; i++) {
            const wide = at[i + 1] - at[i]
            if (!wide) continue
            const a = heights[j * 3 + i]
            const b = heights[j * 3 + i + 1]
            const c = heights[j * 3 + i + 3]
            const d = heights[j * 3 + i + 4]
            const across = (b - a) / wide
            const under = (d - c) / wide
            for (let v = 0; v <= tall; v++) {
              const down = v / tall
              const to = (north + at[j] + v) * samples + west + at[i]
              const split = Math.min(wide, Math.floor(wide * (1 - down)))
              let height = a + (c - a) * down
              for (let u = 0; u <= split; u++, height += across) if (height < low[to + u]) low[to + u] = height
              height = d + (b - d) * (1 - down) - under * (wide - split - 1)
              for (let u = split + 1; u <= wide; u++, height += under) if (height < low[to + u]) low[to + u] = height
            }
          }
        }
      }
}

export class Skyline {
  edition = 1
  enabled = true
  readonly #relief: Relief
  readonly #river: River
  readonly #blocks: number
  readonly #tiles: number
  readonly #limits: [number, number, number]
  #ledges: Int16Array[] = []
  #peaks = new Int16Array(0)
  #front = new Float32Array(PLOTS * PLOTS).fill(NaN)
  #back = new Float32Array(PLOTS * PLOTS).fill(NaN)
  #here = nowhere()
  #next = nowhere()
  readonly #asked = new Int32Array(PLOTS * PLOTS).fill(-PATIENCE * 4)
  readonly #listed = new Uint8Array(PLOTS * PLOTS)
  readonly #least = new Float32Array(PLOTS * PLOTS)
  readonly #most = new Float32Array(PLOTS * PLOTS)
  readonly #crests = new Float32Array(PLOTS * PLOTS)
  readonly #fails = new Uint8Array(PLOTS * PLOTS)
  readonly #naps = new Uint8Array(PLOTS * PLOTS)
  readonly #shared = new Float32Array(PLOTS * PLOTS)
  readonly #turns = new Int32Array(PLOTS * PLOTS)
  #turn = 0
  #traced = 0
  #work = 0
  readonly #plots: number[] = []
  #fresh = 0
  #at = -1
  #pace = 0
  readonly #last = { x: Infinity, y: 0, z: 0 }
  readonly #speed = { x: 0, y: 0, z: 0 }

  constructor(relief: Relief, river: River, cells: number) {
    this.#relief = relief
    this.#river = river
    this.#blocks = (relief.samples - 1) / BLOCK
    this.#tiles = (relief.samples - 1) / TILE
    this.#limits = [SOLID * cells, SOLID * cells * 2, SOLID * cells * 4]
  }

  get ready() {
    return this.#peaks.length > 0
  }

  async prepare(rest: Rest) {
    const { samples, visual } = this.#relief
    const blocks = this.#blocks
    const ledges = DIP.map(() => new Int16Array(blocks * blocks))
    const low = new Float32Array(samples * samples)
    for (const [grade, step] of [0, BLOCK, BLOCK * 2].entries()) {
      if (step) low.fill(Infinity)
      for (let from = 0; from < samples - 1; from += BITE) {
        if (step) drape(this.#relief, step, low, from, from + BITE)
        const pause = rest()
        if (pause) await pause
      }
      for (let from = 0; from < blocks; from += BITE) {
        this.#shelve(step ? low : visual, ledges[grade], from, from + BITE)
        const pause = rest()
        if (pause) await pause
      }
    }
    this.#dig(ledges)
    const peaks = new Int16Array(this.#tiles * this.#tiles)
    for (let from = 0; from < this.#tiles; from += BITE / 4) {
      this.#tower(ledges, peaks, from, from + BITE / 4)
      const pause = rest()
      if (pause) await pause
    }
    this.#ledges = ledges
    this.#peaks = peaks
  }

  #shelve(low: Float32Array, out: Int16Array, from: number, upTo: number) {
    const { samples } = this.#relief
    const blocks = this.#blocks
    for (let j = from; j < upTo; j++)
      for (let i = 0; i < blocks; i++) {
        const west = Math.max(0, i * BLOCK - SKIRT)
        const east = Math.min(samples - 1, (i + 1) * BLOCK + SKIRT)
        const south = Math.min(samples - 1, (j + 1) * BLOCK + SKIRT)
        let least = Infinity
        for (let z = Math.max(0, j * BLOCK - SKIRT); z <= south; z++) for (let at = z * samples + west, last = z * samples + east; at <= last; at++) if (low[at] < least) least = low[at]
        out[j * blocks + i] = Math.floor((least - MARGIN) * FINE)
      }
  }

  #dig(ledges: Int16Array[]) {
    const { size } = this.#relief
    const blocks = this.#blocks
    const wet = new Uint8Array(blocks * blocks)
    for (const [x, , z, width] of this.#river) {
      const reach = width + BANK
      const cell = (v: number) => Math.min(blocks - 1, Math.max(0, Math.floor((v + size / 2) / BLOCK)))
      for (let j = cell(z - reach); j <= cell(z + reach); j++) wet.fill(1, j * blocks + cell(x - reach), j * blocks + cell(x + reach) + 1)
    }
    ledges.forEach((ledge, grade) => {
      for (let at = 0; at < wet.length; at++) if (wet[at]) ledge[at] -= DIP[grade] * FINE
    })
  }

  #tower(ledges: Int16Array[], out: Int16Array, from: number, upTo: number) {
    const blocks = this.#blocks
    const tiles = this.#tiles
    const cell = (v: number) => Math.min(blocks - 1, Math.max(0, Math.floor(v / BLOCK)))
    for (let j = from; j < upTo; j++)
      for (let i = 0; i < tiles; i++) {
        const west = cell(i * TILE - AROUND)
        const east = cell((i + 1) * TILE + AROUND)
        const south = cell((j + 1) * TILE + AROUND)
        let most = NOTHING
        for (const ledge of ledges) for (let z = cell(j * TILE - AROUND); z <= south; z++) for (let at = z * blocks + west, last = z * blocks + east; at <= last; at++) if (ledge[at] > most) most = ledge[at]
        out[j * tiles + i] = most
      }
  }

  stamp(x: number, y: number, z: number) {
    return !this.enabled ? -1 : this.holds(x, y, z) ? this.edition : 0
  }

  holds(x: number, y: number, z: number) {
    const { x: ox, y: top, z: oz, room } = this.#here
    return this.enabled && room > 0 && y <= top && (x - ox) ** 2 + (z - oz) ** 2 <= room * room
  }

  line(plot: number, top: number) {
    const { edition } = this
    if (this.#asked[plot] !== edition) {
      this.#asked[plot] = edition
      this.#least[plot] = this.#most[plot] = top
      if (!this.#listed[plot]) {
        this.#listed[plot] = 1
        this.#naps[plot] = this.#fails[plot] = 0
        this.#crests[plot] = 0
        this.#plots.push(plot)
        this.#fresh++
      }
    } else if (top < this.#least[plot]) this.#least[plot] = top
    else if (top > this.#most[plot]) this.#most[plot] = top
    return this.#front[plot]
  }

  hides(x0: number, z0: number, x1: number, z1: number, top: number) {
    const west = Math.floor((x0 + FIRST) / PLOT)
    const east = Math.floor((x1 + FIRST) / PLOT)
    const north = Math.floor((z0 + FIRST) / PLOT)
    const south = Math.floor((z1 + FIRST) / PLOT)
    if (west < 0 || north < 0 || east >= PLOTS || south >= PLOTS) return false
    let covered = true
    for (let row = north; row <= south; row++)
      for (let column = west; column <= east; column++) {
        const line = this.line(row * PLOTS + column, top)
        if (top < line) continue
        if (line === line) return false
        covered = false
      }
    return covered
  }

  update({ x, y, z }: Spot, dt: number) {
    const last = this.#last
    const speed = this.#speed
    const gone = Math.hypot(x - last.x, y - last.y, z - last.z)
    if (!(gone < CUT)) {
      this.#pace = speed.x = speed.y = speed.z = 0
      this.#drop()
    } else if (dt > 0) {
      const share = Math.min(1, dt * 9)
      speed.x += ((x - last.x) / dt - speed.x) * share
      speed.y += ((y - last.y) / dt - speed.y) * share
      speed.z += ((z - last.z) / dt - speed.z) * share
      this.#pace = Math.max(gone / dt, this.#pace * (1 - share))
    }
    last.x = x
    last.y = y
    last.z = z
    if (!this.ready || !this.enabled || !this.#plots.length) return
    if (this.#under(x, y, z)) {
      this.#drop()
      return
    }
    if (this.#at < 0 && this.#due(x, y, z)) this.#begin(x, y, z)
    if (this.#at >= 0) this.#sweep(dt)
  }

  #under(x: number, y: number, z: number) {
    const { samples, size, visual } = this.#relief
    const column = Math.round(x + size / 2)
    const row = Math.round(z + size / 2)
    return column >= 0 && row >= 0 && column < samples && row < samples && visual[row * samples + column] > y
  }

  #drop() {
    if (this.#here.room > 0) this.edition++
    this.#here.room = -1
    this.#at = -1
  }

  #due(x: number, y: number, z: number) {
    const { x: ox, y: top, z: oz, room } = this.#here
    if (room < 0 || this.#fresh > 0) return true
    const away = Math.hypot(x - ox, z - oz)
    if (this.#pace < SLOW) return room > STILL * 1.3 || away > room * 0.8 || y > top - 0.05
    const ahead = AHEAD * 1.6
    const { x: vx, y: vy, z: vz } = this.#speed
    return Math.hypot(x + vx * ahead - ox, z + vz * ahead - oz) > room || y + vy * ahead > top - 0.1
  }

  #begin(x: number, y: number, z: number) {
    const { x: vx, y: vy, z: vz } = this.#speed
    const next = this.#next
    const lead = AHEAD * 1.5
    next.x = x + vx * lead
    next.z = z + vz * lead
    next.room = Math.min(WIDEST, STILL + this.#pace * AHEAD)
    next.y = y + Math.max(0, vy * lead * 2) + (this.#pace < SLOW ? RISE * 0.4 : RISE)
    if (this.#pace < SLOW) this.#naps.fill(0)
    this.#fresh = 0
    this.#at = 0
    this.#turn++
    this.#work = Math.max(this.#traced, this.#plots.length / 4)
    this.#traced = 0
    this.#back.fill(NaN)
  }

  #sweep(dt: number) {
    const plots = this.#plots
    const calls = Math.min(CALLS, Math.max(1, Math.round(SPREAD / Math.max(dt, 0.001))))
    const share = this.#traced + Math.max(LEAST, Math.ceil(this.#work / calls))
    const back = this.#back
    while (this.#at < plots.length && this.#traced < share) {
      const plot = plots[this.#at]
      if (this.edition - this.#asked[plot] > PATIENCE) {
        this.#listed[plot] = 0
        plots[this.#at] = plots[plots.length - 1]
        plots.pop()
        continue
      }
      this.#at++
      back[plot] = this.#answer(plot)
    }
    if (this.#at < plots.length) return
    this.#back = this.#front
    this.#front = back
    const here = this.#here
    this.#here = this.#next
    this.#next = here
    this.#at = -1
    this.edition++
  }

  #answer(plot: number) {
    const column = plot % PLOTS
    const row = (plot - column) / PLOTS
    const dx = (column + 0.5) * PLOT - FIRST - this.#next.x
    const dz = (row + 0.5) * PLOT - FIRST - this.#next.z
    const far = dx * dx + dz * dz > FAR * FAR
    const key = far ? plot - (column & 1) - (row & 1) * PLOTS : plot
    if (far && this.#turns[key] === this.#turn) return this.#shared[key]
    let line = -Infinity
    if (this.#naps[key]) this.#naps[key]--
    else {
      this.#traced++
      line = this.#trace(key, far ? 2 : 1)
      this.#fails[key] = this.#naps[key] = line > -Infinity ? 0 : Math.min(LAZY, this.#fails[key] + 1)
    }
    if (far) {
      this.#turns[key] = this.#turn
      this.#shared[key] = line
    }
    return line
  }

  #trace(plot: number, span: number) {
    const { x: ex, y: top, z: ez, room } = this.#next
    const dx = ((plot % PLOTS) + span / 2) * PLOT - FIRST - ex
    const dz = (Math.floor(plot / PLOTS) + span / 2) * PLOT - FIRST - ez
    const away = Math.sqrt(dx * dx + dz * dz)
    if (away < NEAR) return -Infinity
    let least = Infinity
    let most = -Infinity
    for (let row = 0; row < span; row++)
      for (let at = plot + row * PLOTS, last = at + span; at < last; at++) {
        if (this.edition - this.#asked[at] > PATIENCE) continue
        least = Math.min(least, this.#least[at])
        most = Math.max(most, this.#most[at])
      }
    const ax = dx / away
    const az = dz / away
    const half = HALF * span * (Math.abs(ax) + Math.abs(az))
    const skew = Math.max(Math.abs(ax), Math.abs(az))
    const near = 1 / (away - half + room)
    const far = 1 / (away + half - room)
    const start = room + 2
    const end = away - half - 1
    const blocks = this.#blocks
    const tiles = this.#tiles
    const peaks = this.#peaks
    const ledges = this.#ledges
    const [close, middle, distant] = this.#limits
    const side = this.#relief.size
    const ox = ex + side / 2
    const oz = ez + side / 2
    const crest = this.#crests[plot]
    let best = least
    let ridge = 0
    let trials = crest > 0 ? TRIALS : 0
    let from = start - TILE
    let upTo = 0
    let u = 0
    for (;;) {
      if (trials > 0) {
        trials--
        u = away - crest + (trials - 1) * STRIDE
        if (u < start || u > end) continue
      } else {
        if (trials === 0) {
          trials = -1
          u = upTo = 0
        }
        u += STRIDE
        if (u > upTo) {
          for (from += TILE; from < end; from += TILE) {
            upTo = Math.min(end, from + TILE)
            const mid = (from + upTo) / 2
            const px = ox + ax * mid
            const pz = oz + az * mid
            if (px < 0 || pz < 0 || px >= side || pz >= side) continue
            const rise = best - top
            const need = top + rise * (rise > 0 ? (from + room) * near : (upTo - room) * far)
            if (peaks[((pz / TILE) | 0) * tiles + ((px / TILE) | 0)] > need * FINE) break
          }
          if (from >= end) break
          u = Math.min(upTo, from + STRIDE / 2)
        }
      }
      const high = (u + room) * near
      const low = (u - room) * far
      const lift = best - top
      const line = (top + lift * (lift > 0 ? high : low)) * FINE
      const wide = room + (half > room ? high : low) * (half - room)
      const reach = u * skew
      const slack = room + wide + BLOCK + SKIRT * 2
      if (reach + slack > distant) {
        if (trials < 0) break
        continue
      }
      const first = ledges[reach + slack > middle ? 2 : reach + slack > close ? 1 : 0]
      const second = ledges[reach - slack > middle ? 2 : reach - slack > close ? 1 : 0]
      const steps = Math.ceil((wide * 2) / PIXEL)
      const step = (wide * 2) / steps
      let px = ox + ax * u + az * wide
      let pz = oz + az * u - ax * wide
      let floor = 32767
      for (let k = 0; k <= steps; k++, px -= az * step, pz += ax * step) {
        if (px < 0 || pz < 0 || px >= side || pz >= side) {
          floor = NOTHING
          break
        }
        const at = ((pz / BLOCK) | 0) * blocks + ((px / BLOCK) | 0)
        if (first[at] < floor) floor = first[at]
        if (second !== first && second[at] < floor) floor = second[at]
        if (floor <= line) break
      }
      if (floor <= line) continue
      const over = floor / FINE - top
      best = top + over / (over > 0 ? high : low)
      ridge = away - u
      if (best > most) break
    }
    this.#crests[plot] = ridge
    return ridge ? best : -Infinity
  }
}
