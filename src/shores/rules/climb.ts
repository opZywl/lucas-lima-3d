import type { LiftSpec } from './exits.ts'
import { travelled } from './pace.ts'
import { basis, curved, type Course, type Point, type Shot, type Way } from './route.ts'

const CUTS = 240
const FINE = 2400
const RISE = 0.12
const FALL = 0.2
const REACH = 5
const EVEN = 7
const SOFT = 9
const TAU = Math.PI * 2

export class Climb implements Way {
  readonly spec: LiftSpec
  readonly length: number
  readonly time: number
  readonly ux: number
  readonly uz: number
  #x = new Float32Array(CUTS + 1)
  #y = new Float32Array(CUTS + 1)
  #z = new Float32Array(CUTS + 1)
  #flat = new Float32Array(CUTS + 1)
  #turn = new Float32Array(CUTS + 1)
  #bend = new Float32Array(CUTS + 1)
  #run = new Float32Array(FINE + 1)
  #shots: Float32Array[]

  constructor(spec: LiftSpec) {
    this.spec = spec
    this.time = spec.time
    const { dock, pad, knots: control } = spec
    const far = Math.hypot(pad[0] - dock[0], pad[2] - dock[1])
    this.ux = (pad[0] - dock[0]) / far
    this.uz = (pad[2] - dock[1]) / far
    const count = control.length
    const knots = new Float64Array(count + 4)
    for (let i = 0; i < count - 2; i++) knots[i + 3] = i / (count - 3)
    knots.fill(1, count + 1)
    const weights = new Float64Array(4)
    const fine = [0, 1, 2].map(() => new Float64Array(FINE + 1))
    const run = this.#run
    for (let i = 0; i <= FINE; i++) {
      const span = basis(knots, count, Math.min(i / FINE, 1 - 1e-9), weights)
      for (let k = 0; k < 4; k++) for (let axis = 0; axis < 3; axis++) fine[axis][i] += control[span - 3 + k][axis] * weights[k]
      if (i) run[i] = run[i - 1] + Math.hypot(...fine.map((list) => list[i] - list[i - 1]))
    }
    this.length = run[FINE]
    let at = 0
    for (let i = 0; i <= CUTS; i++) {
      const want = (this.length * i) / CUTS
      while (at < FINE - 1 && run[at + 1] < want) at++
      const share = Math.min(1, (want - run[at]) / Math.max(1e-9, run[at + 1] - run[at]))
      for (const [axis, list] of [this.#x, this.#y, this.#z].entries()) list[i] = fine[axis][at] + (fine[axis][at + 1] - fine[axis][at]) * share
      if (i) this.#flat[i] = this.#flat[i - 1] + Math.hypot(this.#x[i] - this.#x[i - 1], this.#z[i] - this.#z[i - 1])
    }
    this.#lean()
    this.#shots = this.#frame()
  }

  #frame() {
    const { shots } = this.spec
    return [1, 2, 3, 4, 5, 6].map((part) => {
      const list = new Float32Array(CUTS + 1)
      let k = 0
      for (let i = 0; i <= CUTS; i++) {
        const place = i / CUTS
        while (k < shots.length - 2 && place > shots[k + 1][0]) k++
        const [a, b] = [shots[k], shots[k + 1]]
        list[i] = a[part] + (b[part] - a[part]) * Math.min(1, Math.max(0, (place - a[0]) / (b[0] - a[0])))
      }
      return evened(list, SOFT, 2)
    })
  }

  #lean() {
    const reach = Math.ceil((REACH / this.length) * CUTS)
    const turn = this.#turn
    let from = -1
    for (let i = 0; i <= CUTS; i++) {
      const [a, b] = [Math.max(0, i - reach), Math.min(CUTS, i + reach)]
      const [dx, dz] = [this.#x[b] - this.#x[a], this.#z[b] - this.#z[a]]
      if (Math.hypot(dx, dz) < REACH * 0.4) {
        turn[i] = i ? turn[i - 1] : 0
        continue
      }
      const angle = Math.atan2(dz, dx)
      turn[i] = from < 0 ? angle : angle - TAU * Math.round((angle - turn[i - 1]) / TAU)
      if (from < 0) turn.fill(angle, 0, i)
      from = i
    }
    evened(turn, EVEN, 3)
    for (let i = 1; i < CUTS; i++) this.#bend[i] = (turn[i + 1] - turn[i - 1]) / Math.max(0.6, this.#flat[i + 1] - this.#flat[i - 1])
  }

  at(distance: number, out: Point) {
    const { i, t } = this.#cut(distance)
    out.x = curved(this.#x, i, t)
    out.y = curved(this.#y, i, t)
    out.z = curved(this.#z, i, t)
    return out
  }

  along(distance: number) {
    const { i, t } = this.#cut(distance)
    return curved(this.#flat, i, t)
  }

  pace(share: number, up: boolean) {
    const gone = travelled(share, RISE, FALL)
    const place = (up ? gone : 1 - gone) * FINE
    const i = Math.min(FINE - 1, Math.floor(place))
    const run = (this.#run[i] + (this.#run[i + 1] - this.#run[i]) * (place - i)) / this.length
    return up ? run : 1 - run
  }

  course(distance: number, out: Course) {
    const { i, t } = this.#cut(distance)
    const turn = this.#turn[i] + (this.#turn[i + 1] - this.#turn[i]) * t
    out.x = Math.cos(turn)
    out.z = Math.sin(turn)
    out.bend = this.#bend[i] + (this.#bend[i + 1] - this.#bend[i]) * t
    return out
  }

  face(distance: number) {
    const { x, z } = this.at(distance, HERE)
    const { gaze } = this.spec
    return Math.atan2(x - gaze[0], z - gaze[1])
  }

  shot(distance: number, out: Shot) {
    const angle = this.face(distance)
    const { i, t } = this.#cut(distance)
    const [turn, side, far, lift, high, fov] = this.#shots
    out.angle = angle + turn[i] + (turn[i + 1] - turn[i]) * t
    out.side = side[i] + (side[i + 1] - side[i]) * t
    out.far = far[i] + (far[i + 1] - far[i]) * t
    out.lift = lift[i] + (lift[i + 1] - lift[i]) * t
    out.high = high[i] + (high[i + 1] - high[i]) * t
    out.fov = fov[i] + (fov[i + 1] - fov[i]) * t
    return out
  }

  #cut(distance: number) {
    const place = Math.min(Math.max(distance / this.length, 0), 1) * CUTS
    CUT.i = Math.min(CUTS - 1, Math.floor(place))
    CUT.t = place - CUT.i
    return CUT
  }
}

const evened = (list: Float32Array, reach: number, passes: number) => {
  for (let pass = 0; pass < passes; pass++) {
    const old = list.slice()
    for (let i = 0; i < list.length; i++) {
      let sum = 0
      for (let k = -reach; k <= reach; k++) sum += old[Math.min(list.length - 1, Math.max(0, i + k))]
      list[i] = sum / (reach * 2 + 1)
    }
  }
  return list
}
const CUT = { i: 0, t: 0 }
const HERE: Point = { x: 0, y: 0, z: 0 }
