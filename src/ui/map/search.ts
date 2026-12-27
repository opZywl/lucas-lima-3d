import type { MapRoad } from '../chart'
import { CELL, COSTS, LENGTHS, OFFSETS, SIDE, Ways, cellOf, isRoad, isSea, xOf, zOf } from './ways.ts'

export interface Route {
  points: Float32Array
  count: number
  first: number
  length: number
}

const EAGER = 1.18
const TURN = 0.35
const FERRY = 26
const TIGHT = 7
const TRUE = 0.85
const HOOK = 60
const GIVE = 1.25
const BATCH = 64
const SNAP = 7
const BIN = 24
const FINE = 5
const LOOK = 26

export class Search {
  readonly ways: Ways
  readonly #lines: Float32Array
  readonly #bins = new Map<number, number[]>()
  done = true
  found = false
  visited = 0
  #cost = new Float32Array(SIDE * SIDE)
  #guess = new Float32Array(SIDE * SIDE)
  #from = new Uint8Array(SIDE * SIDE)
  #state = new Uint8Array(SIDE * SIDE)
  #heap = new Int32Array(SIDE * SIDE)
  #seat = new Int32Array(SIDE * SIDE)
  #size = 0
  #start = -1
  #goal = -1
  #best = -1
  #lowest = Infinity
  #a = { x: 0, z: 0 }
  #b = { x: 0, z: 0 }

  constructor(ways: Ways, roads: readonly MapRoad[]) {
    this.ways = ways
    const lines: number[] = []
    for (const { points } of roads) for (let i = 1; i < points.length; i++) lines.push(points[i - 1][0], points[i - 1][2], points[i][0], points[i][2])
    for (const lane of ways.lanes) for (let i = 1; i < lane.length; i++) lines.push(lane[i - 1][0], lane[i - 1][1], lane[i][0], lane[i][1])
    this.#lines = Float32Array.from(lines)
    for (let i = 0; i < lines.length; i += 4) {
      const [ax, az, bx, bz] = [lines[i], lines[i + 1], lines[i + 2], lines[i + 3]]
      for (let u = Math.floor((Math.min(ax, bx) - SNAP) / BIN); u <= Math.floor((Math.max(ax, bx) + SNAP) / BIN); u++) {
        for (let v = Math.floor((Math.min(az, bz) - SNAP) / BIN); v <= Math.floor((Math.max(az, bz) + SNAP) / BIN); v++) {
          const list = this.#bins.get(u * 1024 + v)
          if (list) list.push(i)
          else this.#bins.set(u * 1024 + v, [i])
        }
      }
    }
  }

  begin(ax: number, az: number, bx: number, bz: number) {
    this.#a = { x: ax, z: az }
    this.#b = { x: bx, z: bz }
    this.#start = this.ways.near(ax, az)
    this.#goal = this.ways.near(bx, bz)
    this.#size = 0
    this.visited = 0
    this.found = false
    this.#best = this.#start
    this.#lowest = Infinity
    this.done = this.#start < 0 || this.#goal < 0
    if (this.done) return
    this.#state.fill(0)
    this.#cost[this.#start] = 0
    this.#guess[this.#start] = this.#ahead(this.#start)
    this.#from[this.#start] = 8
    this.#state[this.#start] = 1
    this.#push(this.#start)
  }

  step(budget: number, clock: () => number = () => performance.now()) {
    if (this.done) return true
    const until = clock() + budget
    while (this.#size) {
      for (let i = 0; i < BATCH && this.#size; i++) if (this.#visit()) return true
      if (clock() >= until) return false
    }
    this.done = true
    return true
  }

  #visit() {
    const { ways } = this
    const cost = this.#cost
    const state = this.#state
    const cell = this.#pop()
    state[cell] = 2
    this.visited++
    if (cell === this.#goal) {
      this.#best = cell
      this.done = this.found = true
      return true
    }
    const left = this.#ahead(cell)
    if (left < this.#lowest) {
      this.#lowest = left
      this.#best = cell
    }
    const kind = ways.kind(cell)
    const came = this.#from[cell]
    for (let step = 0; step < 8; step++) {
      if (!ways.open(cell, step)) continue
      const next = cell + OFFSETS[step]
      if (state[next] === 2) continue
      const other = ways.kind(next)
      let price = cost[cell] + LENGTHS[step] * (COSTS[kind] + COSTS[other]) * 0.5
      if (came < 8 && came !== step) price += TURN * Math.min((step - came) & 7, (came - step) & 7)
      if (isSea(kind) !== isSea(other)) price += FERRY
      if (ways.tight(next)) price += TIGHT
      if (state[next] === 1 && price >= cost[next]) continue
      const fresh = state[next] === 0
      cost[next] = price
      this.#guess[next] = price + this.#ahead(next) * EAGER
      this.#from[next] = step
      state[next] = 1
      if (fresh) this.#push(next)
      else this.#rise(this.#seat[next])
    }
    return false
  }

  #ahead(cell: number) {
    const dx = Math.abs((cell % SIDE) - (this.#goal % SIDE))
    const dz = Math.abs(Math.floor(cell / SIDE) - Math.floor(this.#goal / SIDE))
    return (Math.max(dx, dz) + 0.4142 * Math.min(dx, dz)) * CELL
  }

  #push(cell: number) {
    this.#heap[this.#size] = cell
    this.#seat[cell] = this.#size
    this.#rise(this.#size++)
  }

  #rise(seat: number) {
    const heap = this.#heap
    const guess = this.#guess
    const cell = heap[seat]
    while (seat > 0) {
      const above = (seat - 1) >> 1
      if (guess[heap[above]] <= guess[cell]) break
      heap[seat] = heap[above]
      this.#seat[heap[seat]] = seat
      seat = above
    }
    heap[seat] = cell
    this.#seat[cell] = seat
  }

  #pop() {
    const heap = this.#heap
    const guess = this.#guess
    const top = heap[0]
    const cell = heap[--this.#size]
    let seat = 0
    for (;;) {
      let below = seat * 2 + 1
      if (below >= this.#size) break
      if (below + 1 < this.#size && guess[heap[below + 1]] < guess[heap[below]]) below++
      if (guess[heap[below]] >= guess[cell]) break
      heap[seat] = heap[below]
      this.#seat[heap[seat]] = seat
      seat = below
    }
    heap[seat] = cell
    this.#seat[cell] = seat
    return top
  }

  route(endX = this.#b.x, endZ = this.#b.z): Route | null {
    if (!this.done || this.#start < 0 || this.#goal < 0) return null
    const cells: number[] = []
    for (let cell = this.#best; ; cell -= OFFSETS[this.#from[cell]]) {
      cells.push(cell)
      if (cell === this.#start) break
    }
    cells.reverse()
    const line = this.#pull(cells)
    const last = line.at(-1)!
    if (Math.hypot(last[0] - this.#b.x, last[1] - this.#b.z) > 1) line.push([this.#b.x, this.#b.z])
    if (Math.hypot(endX - this.#b.x, endZ - this.#b.z) > 1) line.push([endX, endZ])
    trim(line)
    trim(line.reverse())
    const round = soften(line.reverse(), this.ways, this.#snap)
    const points = new Float32Array(round.length * 2)
    let length = 0
    round.forEach(([x, z], i) => {
      points[i * 2] = x
      points[i * 2 + 1] = z
      if (i) length += Math.hypot(x - round[i - 1][0], z - round[i - 1][1])
    })
    return { points, count: round.length, first: Math.min(1, round.length - 1), length }
  }

  #snap = (x: number, z: number): [number, number] => {
    const lines = this.#lines
    let gap = SNAP * SNAP
    let bestX = x
    let bestZ = z
    for (const i of this.#bins.get(Math.floor(x / BIN) * 1024 + Math.floor(z / BIN)) ?? []) {
      const ax = lines[i]
      const az = lines[i + 1]
      const dx = lines[i + 2] - ax
      const dz = lines[i + 3] - az
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
      const away = (ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2
      if (away >= gap) continue
      gap = away
      bestX = ax + dx * t
      bestZ = az + dz * t
    }
    return [bestX, bestZ]
  }

  at(cell: number): [number, number] {
    return isRoad(this.ways.kind(cell)) ? this.#snap(xOf(cell), zOf(cell)) : [xOf(cell), zOf(cell)]
  }

  #pull(cells: number[]): [number, number][] {
    const { ways } = this
    const line: [number, number][] = [[this.#a.x, this.#a.z]]
    for (let i = 0; i < cells.length; ) {
      const kind = ways.kind(cells[i])
      if (isRoad(kind)) {
        line.push(this.at(cells[i]))
        i++
        continue
      }
      let next = i + 1
      for (let j = Math.min(cells.length - 1, i + LOOK); j > i + 1; j--) {
        if (isRoad(ways.kind(cells[j])) || !this.#clear(cells, i, j)) continue
        next = j
        break
      }
      line.push([xOf(cells[i]), zOf(cells[i])])
      i = next
    }
    return line
  }

  #clear(cells: number[], i: number, j: number) {
    const { ways } = this
    let worst = 0
    for (let k = i; k <= j; k++) worst = Math.max(worst, COSTS[ways.kind(cells[k])])
    if (ways.tight(cells[i])) return false
    const ax = xOf(cells[i])
    const az = zOf(cells[i])
    const dx = xOf(cells[j]) - ax
    const dz = zOf(cells[j]) - az
    const steps = Math.ceil(Math.hypot(dx, dz) / (CELL * 0.45))
    let cell = cells[i]
    for (let s = 1; s <= steps; s++) {
      const next = cellOf(ax + (dx * s) / steps, az + (dz * s) / steps)
      if (next === cell) continue
      const step = OFFSETS.indexOf(next - cell)
      if (step < 0 || !ways.open(cell, step) || ways.tight(next) || COSTS[ways.kind(next)] > worst || isSea(ways.kind(next)) !== isSea(ways.kind(cell))) return false
      cell = next
    }
    return true
  }
}

function trim(line: [number, number][]) {
  if (line.length < 3) return
  const [[ax, az], [bx, bz], [cx, cz]] = line
  if ((bx - ax) * (cx - bx) + (bz - az) * (cz - bz) < 0 && (bx - ax) ** 2 + (bz - az) ** 2 < HOOK) line.splice(1, 1)
}

function soften(line: [number, number][], ways: Ways, snap: (x: number, z: number) => [number, number]): [number, number][] {
  const near: [number, number][] = []
  for (const point of line) {
    const last = near.at(-1)
    if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) > 2.5) near.push(point)
  }
  if (near.length > 1) near[near.length - 1] = line.at(-1)!
  const even: [number, number][] = [near[0]]
  for (let i = 1; i < near.length; i++) {
    const [ax, az] = near[i - 1]
    const [bx, bz] = near[i]
    const parts = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / FINE))
    for (let k = 1; k <= parts; k++) even.push([ax + ((bx - ax) * k) / parts, az + ((bz - az) * k) / parts])
  }
  const held = even.map(([x, z], i) => {
    const cell = cellOf(x, z)
    return i === 0 || i === even.length - 1 || cell < 0 || ways.tight(cell)
  })
  let out = even
  for (let pass = 0; pass < 3; pass++) {
    const from = out
    out = from.map((point, i) => (held[i] ? point : [(from[i - 1][0] + point[0] * 2 + from[i + 1][0]) / 4, (from[i - 1][1] + point[1] * 2 + from[i + 1][1]) / 4]))
  }
  return out.map(([x, z], i) => {
    const cell = cellOf(x, z)
    if (held[i] || cell < 0) return even[i]
    if (isRoad(ways.kind(cell))) {
      const [mx, mz] = snap(x, z)
      return [x + (mx - x) * TRUE, z + (mz - z) * TRUE]
    }
    const [ox, oz] = even[i]
    const share = Math.min(1, GIVE / (Math.hypot(x - ox, z - oz) || 1))
    return [ox + (x - ox) * share, oz + (z - oz) * share]
  })
}
