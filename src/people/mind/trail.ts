import type { Flat } from '../types.ts'
import { span } from './dice.ts'
import { Route } from './route.ts'
import { BODY, type Solids } from './solids.ts'
import type { Threat } from './threat.ts'
import { REAL } from '../real.ts'

const SIDE = 60
const CELL = 0.55
const TOTAL = SIDE * SIDE
const MIDDLE = SIDE / 2
const LEAVE = 0.95
const REACH = 0.62
const STRIDE = 0.25
const SLIM = 0.1
const CREST = 0.4
const DIAGONAL = 1.4142
const DETOUR = 1500
const BERTHS = [0.75, 0.55, 0.4, 0.28, 0.18, 0.08]
const PARKED = 1
const STOREY = 2
const SAME = 0.2
const EAGER = 1.2
const SKIPS = [5, 1]
const PARTS = [0.75, 0.5, 0.25, 0]
const PULL = 60
const LATE = 0.5
const WAYS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, DIAGONAL], [1, -1, DIAGONAL], [-1, 1, DIAGONAL], [-1, -1, DIAGONAL]]
const [NEW, OPEN, DONE] = [0, 1, 2]

interface Memo {
  floor: Float32Array
  level: Float32Array
}

export class Finder {
  readonly #solids: Solids
  readonly #threat: Threat | null
  #car: Threat | null = null
  #berth = REAL
  readonly #state = new Uint8Array(TOTAL)
  readonly #cost = new Float32Array(TOTAL)
  readonly #rank = new Float32Array(TOTAL)
  readonly #high = new Float32Array(TOTAL)
  readonly #from = new Int32Array(TOTAL)
  readonly #snug = new Uint8Array(TOTAL)
  readonly #cells = { floor: new Float32Array(TOTAL), level: new Float32Array(TOTAL) }
  readonly #corners = { floor: new Float32Array(TOTAL), level: new Float32Array(TOTAL) }
  readonly #heap: number[] = []
  readonly #quest = { ax: REAL, y: REAL, az: REAL, bx: REAL, bz: REAL, ox: REAL, oz: REAL, room: REAL, narrow: REAL, most: 0, last: -1, snug: false, trapped: false, buried: false }
  readonly #client = { who: null as object | null, x: REAL, z: REAL, heard: REAL }
  path: Flat[] | null = null
  busy = false

  constructor(solids: Solids, threat: Threat | null = null) {
    this.#solids = solids
    this.#threat = threat
  }

  #park(ax: number, y: number, az: number, bx: number, bz: number, most = BERTHS[0]) {
    const car = this.#threat
    this.#car = null
    if (!car || car.speed > PARKED || Math.abs(car.y - y) > STOREY) return
    for (const berth of BERTHS) {
      if (berth > most || car.covers(ax, az, berth) || car.covers(bx, bz, berth)) continue
      this.#car = car
      this.#berth = berth
      return
    }
  }

  #step({ floor, level }: Memo, i: number, x: number, z: number, y: number, room: number) {
    if (Math.abs(level[i] - y) < SAME) return floor[i]
    level[i] = y
    return (floor[i] = this.#solids.step(x, z, y, room))
  }

  #push(cell: number) {
    const heap = this.#heap
    const rank = this.#rank
    let i = heap.push(cell) - 1
    while (i > 0) {
      const up = (i - 1) >> 1
      if (rank[heap[up]] <= rank[cell]) break
      heap[i] = heap[up]
      i = up
    }
    heap[i] = cell
  }

  #pull() {
    const heap = this.#heap
    const rank = this.#rank
    const top = heap[0]
    const last = heap.pop()!
    const { length } = heap
    if (!length) return top
    let i = 0
    for (;;) {
      let k = i * 2 + 1
      if (k >= length) break
      if (k + 1 < length && rank[heap[k + 1]] < rank[heap[k]]) k++
      if (rank[heap[k]] >= rank[last]) break
      heap[i] = heap[k]
      i = k
    }
    heap[i] = last
    return top
  }

  clear(ax: number, y: number, az: number, bx: number, bz: number, room: number, berth = BERTHS[0]) {
    this.#park(ax, y, az, bx, bz, berth)
    return this.#free(ax, y, az, bx, bz, room)
  }

  #free(ax: number, y: number, az: number, bx: number, bz: number, room: number) {
    const far = span(bx - ax, bz - az)
    const steps = Math.ceil(far / STRIDE)
    const car = this.#car
    for (let i = 1; i <= steps; i++) {
      const x = ax + ((bx - ax) * i) / steps
      const z = az + ((bz - az) * i) / steps
      if (car && car.covers(x, z, this.#berth)) return false
      y = this.#solids.step(x, z, y, room)
      if (Number.isNaN(y)) return false
    }
    return true
  }

  find(ax: number, y: number, az: number, bx: number, bz: number, room: number, most = TOTAL) {
    this.begin(ax, y, az, bx, bz, room, most)
    while (this.busy) this.search(TOTAL)
    return this.path
  }

  serves(who: object, now: number) {
    const client = this.#client
    return !client.who || client.who === who || now - client.heard > LATE
  }

  heard(who: object, x: number, z: number, now: number) {
    const client = this.#client
    const known = client.who === who && client.x === x && client.z === z && now - client.heard <= LATE
    client.who = who
    client.x = x
    client.z = z
    client.heard = now
    return known
  }

  leave(who: object) {
    if (this.#client.who !== who) return
    this.#client.who = null
    this.busy = false
  }

  begin(ax: number, y: number, az: number, bx: number, bz: number, room: number, most = TOTAL) {
    this.path = null
    this.busy = span(bx - ax, bz - az) <= (SIDE - 8) * CELL
    if (!this.busy) return
    const solids = this.#solids
    const quest = this.#quest
    const ox = ax - (MIDDLE + Math.round((ax - bx) / 2 / CELL)) * CELL
    const oz = az - (MIDDLE + Math.round((az - bz) / 2 / CELL)) * CELL
    const tight = Number.isNaN(solids.step(ax, az, y, room))
    const wedged = tight && Number.isNaN(solids.step(ax, az, y, BODY))
    quest.ax = ax
    quest.y = y
    quest.az = az
    quest.bx = bx
    quest.bz = bz
    quest.ox = ox
    quest.oz = oz
    quest.room = room
    quest.most = most
    quest.last = -1
    quest.snug = tight
    quest.narrow = wedged ? SLIM : BODY
    quest.trapped = wedged && Number.isNaN(solids.step(ax, az, y, SLIM))
    quest.buried = Number.isNaN(solids.step(bx, bz, solids.floor(bx, bz, y + CREST), SLIM))
    this.#state.fill(NEW)
    this.#cells.level.fill(NaN)
    this.#corners.level.fill(NaN)
    this.#heap.length = 0
    const first = Math.round((az - oz) / CELL) * SIDE + Math.round((ax - ox) / CELL)
    this.#cost[first] = 0
    this.#high[first] = y
    this.#from[first] = -1
    this.#state[first] = OPEN
    this.#snug[first] = tight ? 1 : 0
    this.#rank[first] = 0
    this.#push(first)
  }

  search(nodes: number) {
    const quest = this.#quest
    const { ax, y, az, bx, bz, ox, oz, room, narrow, trapped, buried } = quest
    this.#park(ax, y, az, bx, bz)
    if (quest.last >= 0) {
      this.path = this.#pulled()
      this.busy = false
      return PULL
    }
    const car = this.#car
    const solids = this.#solids
    const state = this.#state
    const cost = this.#cost
    const high = this.#high
    const snug = this.#snug
    const cells = this.#cells
    const corners = this.#corners
    const most = Math.min(nodes, quest.most)
    let n = 0
    for (; n < most && this.#heap.length; n++) {
      const cell = this.#pull()
      if (state[cell] === DONE) continue
      state[cell] = DONE
      const i = cell % SIDE
      const j = (cell - i) / SIDE
      if (span(ox + i * CELL - bx, oz + j * CELL - bz) < REACH && (buried || this.#free(ox + i * CELL, high[cell], oz + j * CELL, bx, bz, SLIM))) {
        quest.last = cell
        return n + 1
      }
      for (const [di, dj, far] of WAYS) {
        const a = i + di
        const b = j + dj
        if (a < 0 || b < 0 || a >= SIDE || b >= SIDE) continue
        const next = b * SIDE + a
        const price = cost[cell] + far * CELL
        if (state[next] === DONE || (state[next] === OPEN && price >= cost[next])) continue
        const x = ox + a * CELL
        const z = oz + b * CELL
        if (car && car.covers(x, z, this.#berth)) continue
        const level = high[cell]
        const mx = x - (di * CELL) / 2
        const mz = z - (dj * CELL) / 2
        let floor = this.#step(cells, next, x, z, level, room)
        const close = Number.isNaN(floor) ? 1 : 0
        if (far > 1 && !close && Number.isNaN(this.#step(corners, Math.min(j, b) * SIDE + Math.min(i, a), mx, mz, level, room))) floor = NaN
        if (snug[cell] && span(x - ax, z - az) < LEAVE) {
          for (const part of PARTS) {
            floor = solids.step(x - di * CELL * part, z - dj * CELL * part, level, narrow)
            if (Number.isNaN(floor)) break
          }
          if (Number.isNaN(floor) && trapped) floor = level
        }
        if (Number.isNaN(floor)) continue
        snug[next] = close
        cost[next] = price
        high[next] = floor
        this.#from[next] = cell
        this.#rank[next] = price + span(x - bx, z - bz) * EAGER
        state[next] = OPEN
        this.#push(next)
      }
    }
    quest.most -= n
    this.busy = quest.most > 0 && this.#heap.length > 0
    return n
  }

  #pulled() {
    const { ax, az, bx, bz, ox, oz, room, last, snug } = this.#quest
    const high = this.#high
    const stops: [number, number, number][] = [[bx, bz, high[last]]]
    for (let cell = last; cell >= 0; cell = this.#from[cell]) stops.push([ox + (cell % SIDE) * CELL, oz + Math.floor(cell / SIDE) * CELL, high[cell]])
    const first = stops.length - 1
    let here = first
    const path: Flat[] = [[ax, az]]
    while (here > 0) {
      const [x, z, level] = stops[here]
      let next = here - 1
      if (here < first || !snug) for (const skip of SKIPS) while (next >= skip && this.#free(x, level, z, stops[next - skip][0], stops[next - skip][1], room)) next -= skip
      path.push([stops[next][0], stops[next][1]])
      here = next
    }
    return path
  }
}

export interface Way {
  path: Flat[]
  loop: boolean
  high: number
}

const dense = (path: Flat[]) => {
  const out: Flat[] = []
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1]
    const [bx, bz] = path[i]
    const steps = Math.max(1, Math.ceil(span(bx - ax, bz - az) / 0.5))
    for (let k = 0; k < steps; k++) out.push([ax + ((bx - ax) * k) / steps, az + ((bz - az) * k) / steps])
  }
  return out
}

export const pave = async (path: Flat[], loop: boolean, high: number | undefined, solids: Solids, finder: Finder, room: number, rest: () => Promise<void> | null): Promise<Way | null> => {
  const { x, z, count } = new Route(path, loop)
  const n = loop ? count : count + 1
  const y = new Float32Array(n)
  const free = new Uint8Array(n)
  let level = high ?? solids.floor(x[0], z[0], solids.ground.height(x[0], z[0]) + 0.3)
  let open = 0
  for (let i = 0; i < n; i++) {
    const next = solids.step(x[i], z[i], level, room)
    free[i] = Number.isNaN(next) ? 0 : 1
    open += free[i]
    y[i] = level = free[i] ? next : high === undefined ? solids.ground.height(x[i], z[i]) : level
  }
  if (open === n) return { path, loop, high: y[0] }
  if (open < 4) return null
  let start = 0
  if (loop) while (!free[start] || !free[(start + n - 1) % n]) if (++start === n) return null
  const stretches: { path: Flat[]; high: number }[] = []
  let now: Flat[] = []
  let base = 0
  const at = (k: number) => (start + k) % n
  let cuts = 0
  for (let k = 0; k < n; k++) {
    const i = at(k)
    if (free[i]) {
      if (!now.length) base = y[i]
      now.push([x[i], z[i]])
      continue
    }
    let end = k
    while (end < n && !free[at(end)]) end++
    if (end >= n && !loop) break
    const to = at(end % n)
    const from = now.length ? at(k - 1) : -1
    await rest()
    const around = from < 0 ? null : finder.find(x[from], y[from], z[from], x[to], z[to], room, DETOUR)
    if (around) now.push(...dense(around).slice(1))
    else {
      if (now.length) stretches.push({ path: now, high: base })
      now = []
      cuts++
    }
    k = end - 1
  }
  if (now.length) stretches.push({ path: now, high: base })
  if (loop && !cuts) return { path: stretches[0].path, loop, high: base }
  if (loop && stretches.length > 1) {
    const last = stretches.pop()!
    stretches[0] = { path: [...last.path, ...stretches[0].path], high: last.high }
  }
  const [best] = stretches.sort((a, b) => b.path.length - a.path.length)
  return best && best.path.length > 8 ? { path: best.path, loop: false, high: best.high } : null
}
