import type { Physics } from '../../physics/world.ts'

const BESIDE = 6.5
const LOST = 13
const LEVEL = 2.4
const AGAIN = 0.4
const REACH = 3
const ROOM = 46
const JOINS = 15
const STUB = 6
const GRIP = 24
const TIGHT = 9
const BRAKES = 24
const LEAST = 3

interface Join {
  road: number
  at: number
}

export class Lane {
  on = false
  turn = 0
  cap = Infinity
  #physics: Physics
  #road = -1
  #at = 0
  #wait = 0
  #way = 0
  #filled = -1
  #count = 0
  #route = new Float32Array(ROOM * 2)
  #joins = new Map<number, Join | null>()

  constructor(physics: Physics) {
    this.#physics = physics
  }

  #seek(x: number, y: number, z: number) {
    this.#road = -1
    const found = this.#closest(x, y, z, BESIDE, -1)
    if (!found) return
    this.#road = found.road
    this.#at = found.at
    this.#filled = -1
  }

  #closest(x: number, y: number, z: number, reach: number, except: number): Join | null {
    const { roads } = this.#physics
    let best = reach * reach
    let found: Join | null = null
    for (let road = 0; road < roads.length; road++) {
      if (road === except) continue
      const points = roads[road]
      for (let at = 0; at < points.length; at++) {
        const [px, py, pz] = points[at]
        const far = (px - x) ** 2 + (pz - z) ** 2
        if (far >= best || Math.abs(py - y) > LEVEL) continue
        best = far
        if (found) {
          found.road = road
          found.at = at
        } else found = { road, at }
      }
    }
    return found
  }

  #join(road: number, end: boolean) {
    const key = road * 2 + (end ? 1 : 0)
    if (!this.#joins.has(key)) {
      const [x, y, z] = this.#physics.roads[road].at(end ? -1 : 0)!
      this.#joins.set(key, this.#closest(x, y, z, JOINS, road))
    }
    return this.#joins.get(key)
  }

  #fill() {
    const { roads } = this.#physics
    const route = this.#route
    let road = this.#road
    let at = this.#at
    let way = this.#way
    let turns = 0
    this.#count = 0
    while (this.#count < ROOM) {
      const points = roads[road]
      if (at < 0 || at >= points.length) {
        const next = turns++ < 2 ? this.#join(road, way > 0) : null
        if (!next || this.#count < 2) return
        const list = roads[next.road]
        const n = this.#count * 2
        const dx = route[n - 2] - route[n - 4]
        const dz = route[n - 1] - route[n - 3]
        const [ax, , az] = list[Math.max(0, next.at - 3)]
        const [bx, , bz] = list[Math.min(list.length - 1, next.at + 3)]
        const along = dx * (bx - ax) + dz * (bz - az)
        const room = way > 0 ? 1 : -1
        way = along > 0 ? 1 : along < 0 ? -1 : room
        if ((way > 0 ? list.length - next.at : next.at) < STUB) way = -way
        road = next.road
        at = next.at + way * 3
        continue
      }
      route[this.#count * 2] = points[at][0]
      route[this.#count * 2 + 1] = points[at][2]
      this.#count++
      at += way
    }
  }

  #bends() {
    const route = this.#route
    let cap = Infinity
    let run = 0
    for (let i = 4; i + 4 < this.#count * 2; i += 2) {
      const ax = route[i] - route[i - 4]
      const az = route[i + 1] - route[i - 3]
      const bx = route[i + 4] - route[i]
      const bz = route[i + 5] - route[i + 1]
      const long = Math.max(1, (Math.hypot(ax, az) + Math.hypot(bx, bz)) / 2)
      const twist = Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz))
      run += Math.hypot(route[i] - route[i - 2], route[i + 1] - route[i - 1])
      const slow = Math.max(TIGHT * TIGHT, (GRIP * long) / Math.max(1e-3, twist))
      cap = Math.min(cap, slow + 2 * BRAKES * Math.max(0, run - 4))
    }
    this.cap = Math.sqrt(cap)
  }

  step(x: number, y: number, z: number, yaw: number, pace: number, real: number) {
    this.#wait -= real
    if (this.#road < 0 && this.#wait <= 0) {
      this.#wait = AGAIN
      this.#seek(x, y, z)
    }
    this.on = false
    this.turn = 0
    this.cap = Infinity
    if (this.#road < 0) return
    const points = this.#physics.roads[this.#road]
    const gap = (i: number) => (points[i][0] - x) ** 2 + (points[i][2] - z) ** 2
    const from = this.#at
    for (let i = Math.max(0, from - REACH); i <= Math.min(points.length - 1, from + REACH); i++) if (gap(i) < gap(this.#at)) this.#at = i
    const at = this.#at
    const last = at === 0 || at === points.length - 1
    if (gap(at) > LOST * LOST || Math.abs(points[at][1] - y) > LEVEL * 2) {
      this.#road = -1
      if (last) this.#wait = 0
      return
    }
    const before = points[Math.max(0, at - 1)]
    const after = points[Math.min(points.length - 1, at + 1)]
    const way = (after[0] - before[0]) * -Math.sin(yaw) + (after[2] - before[2]) * -Math.cos(yaw) < 0 ? -1 : 1
    if (at !== this.#filled || way !== this.#way) {
      this.#way = way
      this.#filled = at
      this.#fill()
    }
    if (this.#count <= LEAST) return
    const ahead = Math.min(this.#count - 1, LEAST + Math.round(pace * 0.22)) * 2
    const off = Math.atan2(x - this.#route[ahead], z - this.#route[ahead + 1]) - yaw
    this.on = true
    this.turn = Math.atan2(Math.sin(off), Math.cos(off))
    this.#bends()
  }
}
