import { clamp } from '../random.ts'

export type Triple = [number, number, number]

export interface Ask {
  at: ArrayLike<number>
  yaw: number
  pitch: number
  from: number
  to: number
  height: number
  cell: number
  most?: number
}

export interface Axes {
  right: Triple
  up: Triple
  front: Triple
}

export interface Seat {
  origin: Triple
  axes: Axes
  flipped: boolean
  found: boolean
  baked: boolean
  matter: Matter
  pale: boolean
  span: [number, number] | null
  columns: number
  rows: number
  width: number
  height: number
  relief: number
  top: number
  peak: number
  lift: Float32Array
  light: Float32Array
}

export type Matter = 'plain' | 'wood' | 'stone' | 'metal'
export const MATTERS: Matter[] = ['plain', 'wood', 'stone', 'metal']
export const BRIGHT = 8

export const REACH = 0.34
const WINDOW = 0.09
const DEEPEST = 0.17
const FACING = 0.25
const MOST = 4200

export function looseSeat(at: ArrayLike<number>, yaw = 0, pitch = 0, baked = false): Seat {
  return {
    origin: [at[0], at[1], at[2]],
    axes: axesOf(yaw, pitch),
    flipped: false,
    found: false,
    baked,
    matter: 'wood',
    pale: false,
    span: null,
    columns: 2,
    rows: 2,
    width: 1,
    height: 1,
    relief: 0,
    top: 0,
    peak: 0,
    lift: new Float32Array(4),
    light: new Float32Array(16).fill(1)
  }
}

export function axesOf(yaw: number, pitch: number): Axes {
  const cy = Math.cos(yaw)
  const sy = Math.sin(yaw)
  const cp = Math.cos(pitch)
  const sp = Math.sin(pitch)
  const up: Triple = [sy * sp, cp, cy * sp]
  const front: Triple = [-sy * cp, sp, -cy * cp]
  const right: Triple = [up[1] * front[2] - up[2] * front[1], up[2] * front[0] - up[0] * front[2], up[0] * front[1] - up[1] * front[0]]
  return { right, up, front }
}

export const turned = ({ right, up, front }: Axes): Axes => ({ right: [-right[0], -right[1], -right[2]], up: [...up], front: [-front[0], -front[1], -front[2]] })

interface Side {
  height: Float32Array
  light: Float32Array
  matter: Uint8Array
  baked: Uint8Array
}

const blank = (cells: number): Side => ({ height: new Float32Array(cells).fill(NaN), light: new Float32Array(cells * 4), matter: new Uint8Array(cells), baked: new Uint8Array(cells) })

export class Field {
  readonly ask: Ask
  readonly axes: Axes
  readonly origin: Triple
  readonly width: number
  readonly columns: number
  readonly rows: number
  readonly low: Triple
  readonly high: Triple
  #fore: Side
  #back: Side
  #spot = new Float32Array(9)

  constructor(ask: Ask) {
    this.ask = ask
    this.axes = axesOf(ask.yaw, ask.pitch)
    const { right, up, front } = this.axes
    this.width = Math.max(Math.abs(ask.from), Math.abs(ask.to), 0.02) * 2
    const cell = Math.max(ask.cell, Math.sqrt((this.width * ask.height) / (ask.most ?? MOST)))
    this.columns = Math.max(2, Math.round(this.width / cell) + 1)
    this.rows = Math.max(2, Math.round(ask.height / cell) + 1)
    this.origin = [ask.at[0], ask.at[1], ask.at[2]]
    this.low = [0, 0, 0]
    this.high = [0, 0, 0]
    for (let k = 0; k < 3; k++) {
      const reach = (Math.abs(right[k]) * this.width) / 2 + (Math.abs(up[k]) * ask.height) / 2 + Math.abs(front[k]) * REACH + 0.02
      this.low[k] = this.origin[k] - reach
      this.high[k] = this.origin[k] + reach
    }
    this.#fore = blank(this.columns * this.rows)
    this.#back = blank(this.columns * this.rows)
  }

  add(world: ArrayLike<number>, colors: ArrayLike<number> | null, matter: number, baked: boolean) {
    const { right, up, front } = this.axes
    const { height } = this.ask
    const { columns, rows, origin, width } = this
    const p = this.#spot
    for (let i = 0; i < 3; i++) {
      const x = world[i * 3] - origin[0]
      const y = world[i * 3 + 1] - origin[1]
      const z = world[i * 3 + 2] - origin[2]
      p[i * 3] = ((x * right[0] + y * right[1] + z * right[2]) / width + 0.5) * (columns - 1)
      p[i * 3 + 1] = ((x * up[0] + y * up[1] + z * up[2]) / height + 0.5) * (rows - 1)
      p[i * 3 + 2] = x * front[0] + y * front[1] + z * front[2]
    }
    const du = width / (columns - 1)
    const dv = height / (rows - 1)
    const ax = (p[3] - p[0]) * du
    const ay = (p[4] - p[1]) * dv
    const az = p[5] - p[2]
    const bx = (p[6] - p[0]) * du
    const by = (p[7] - p[1]) * dv
    const bz = p[8] - p[2]
    const nx = ay * bz - az * by
    const ny = az * bx - ax * bz
    const nz = ax * by - ay * bx
    const size = Math.sqrt(nx * nx + ny * ny + nz * nz)
    if (size < 1e-12) return
    const facing = nz / size
    if (Math.abs(facing) < FACING) return
    const ahead = facing > 0
    const side = ahead ? this.#fore : this.#back
    const sign = ahead ? 1 : -1
    const area = (p[3] - p[0]) * (p[7] - p[1]) - (p[4] - p[1]) * (p[6] - p[0])
    if (Math.abs(area) < 1e-9) return
    const c0 = Math.max(0, Math.ceil(Math.min(p[0], p[3], p[6]) - 1e-4))
    const c1 = Math.min(columns - 1, Math.floor(Math.max(p[0], p[3], p[6]) + 1e-4))
    const r0 = Math.max(0, Math.ceil(Math.min(p[1], p[4], p[7]) - 1e-4))
    const r1 = Math.min(rows - 1, Math.floor(Math.max(p[1], p[4], p[7]) + 1e-4))
    for (let row = r0; row <= r1; row++) {
      for (let column = c0; column <= c1; column++) {
        const wb = ((column - p[0]) * (p[7] - p[1]) - (row - p[1]) * (p[6] - p[0])) / area
        const wc = ((p[3] - p[0]) * (row - p[1]) - (p[4] - p[1]) * (column - p[0])) / area
        const wa = 1 - wb - wc
        if (wa < -1e-4 || wb < -1e-4 || wc < -1e-4) continue
        const lift = (wa * p[2] + wb * p[5] + wc * p[8]) * sign
        if (lift > WINDOW || lift < -REACH) continue
        const cell = row * columns + column
        if (side.height[cell] >= lift) continue
        side.height[cell] = lift
        side.matter[cell] = matter
        side.baked[cell] = baked ? 1 : 0
        for (let k = 0; k < 4; k++) side.light[cell * 4 + k] = colors ? wa * colors[k] + wb * colors[4 + k] + wc * colors[8 + k] : k === 3 ? 1 : 0
      }
    }
  }

  settle(): Seat {
    const { columns, rows, ask, width } = this
    const cells = columns * rows
    const slack = 0.5 / (columns - 1)
    const inside = (column: number) => {
      const x = column / (columns - 1) - 0.5
      return x >= ask.from / width - slack && x <= ask.to / width + slack
    }
    let ahead = 0
    let behind = 0
    let asked = 0
    for (let i = 0; i < cells; i++) {
      const column = i % columns
      const here = inside(column)
      if (here) asked++
      const a = Math.abs(this.#fore.height[i])
      const b = Math.abs(this.#back.height[i])
      const near = Math.min(Number.isNaN(a) ? Infinity : a, Number.isNaN(b) ? Infinity : b)
      if (near > WINDOW) continue
      if (near === a) ahead += here ? 1 : 0
      else behind += inside(columns - 1 - column) ? 1 : 0
    }
    const flipped = behind > ahead && behind > asked * 0.12
    const side = flipped ? this.#back : this.#fore
    const lift = new Float32Array(cells)
    const light = new Float32Array(cells * 4)
    const votes = [0, 0, 0, 0]
    let baked = 0
    let pale = 0
    const levels: number[] = []
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const from = row * columns + (flipped ? columns - 1 - column : column)
        const to = row * columns + column
        const value = side.height[from]
        const valid = value >= -REACH
        lift[to] = valid ? value : NaN
        if (!valid) continue
        for (let k = 0; k < 4; k++) light[to * 4 + k] = side.light[from * 4 + k]
        if (!inside(column)) continue
        votes[side.matter[from] % BRIGHT]++
        if (side.matter[from] >= BRIGHT) pale++
        baked += side.baked[from]
        levels.push(value)
      }
    }
    levels.sort((a, b) => a - b)
    const found = levels.length > asked * 0.12
    const top = found ? levels[Math.min(levels.length - 1, Math.floor(levels.length * 0.97))] : 0
    const floor = top - DEEPEST
    const covered = new Uint16Array(columns)
    if (found) for (let i = 0; i < cells; i++) if (Math.abs(lift[i] - top) < DEEPEST) covered[i % columns]++
    let lowest = top
    if (found) {
      this.#spread(lift, light)
      for (let i = 0; i < cells; i++) {
        lift[i] = clamp(lift[i], floor, top + 0.03)
        if (inside(i % columns)) lowest = Math.min(lowest, lift[i])
      }
    } else {
      lift.fill(0)
      for (let i = 0; i < cells; i++) light[i * 4 + 3] = 1
    }
    const kept = (column: number) => covered[column] > rows * 0.45
    let first = 0
    let last = columns - 1
    if (found) {
      while (first < last && !kept(first)) first++
      while (last > first && !kept(last)) last--
    }
    const place = (column: number) => (column / (columns - 1) - 0.5) * width
    return {
      span: found && last > first ? [place(first), place(last)] : null,
      origin: [...this.origin],
      axes: flipped ? turned(this.axes) : this.axes,
      flipped,
      found,
      baked: found && baked > levels.length / 2,
      matter: MATTERS[votes.indexOf(Math.max(...votes))],
      pale: found && pale > levels.length / 2,
      columns,
      rows,
      width,
      height: ask.height,
      relief: found ? top - lowest : 0,
      top,
      peak: found ? Math.min(levels[levels.length - 1], top + 0.03) : 0,
      lift,
      light
    }
  }

  #spread(lift: Float32Array, light: Float32Array) {
    const { columns, rows } = this
    let open: number[] = []
    for (let i = 0; i < lift.length; i++) if (Number.isNaN(lift[i])) open.push(i)
    while (open.length) {
      const later: number[] = []
      const filled: [number, number][] = []
      for (const cell of open) {
        const column = cell % columns
        const row = (cell - column) / columns
        let from = -1
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const c = column + dc
          const r = row + dr
          if (c < 0 || r < 0 || c >= columns || r >= rows) continue
          const next = r * columns + c
          if (!Number.isNaN(lift[next]) && (from < 0 || lift[next] > lift[from])) from = next
        }
        if (from < 0) later.push(cell)
        else filled.push([cell, from])
      }
      if (!filled.length) return
      for (const [cell, from] of filled) {
        lift[cell] = lift[from]
        for (let k = 0; k < 4; k++) light[cell * 4 + k] = light[from * 4 + k]
      }
      open = later
    }
  }
}

export function sample(seat: Seat, x: number, y: number, out: Float32Array) {
  const { columns, rows, width, height, lift, light } = seat
  const u = clamp((x / width + 0.5) * (columns - 1), 0, columns - 1.0001)
  const v = clamp((y / height + 0.5) * (rows - 1), 0, rows - 1.0001)
  const c = Math.floor(u)
  const r = Math.floor(v)
  const s = u - c
  const t = v - r
  const a = r * columns + c
  const b = a + 1
  const d = a + columns
  const e = d + 1
  const wa = (1 - s) * (1 - t)
  const wb = s * (1 - t)
  const wd = (1 - s) * t
  const we = s * t
  out[0] = lift[a] * wa + lift[b] * wb + lift[d] * wd + lift[e] * we
  for (let k = 0; k < 4; k++) out[k + 1] = light[a * 4 + k] * wa + light[b * 4 + k] * wb + light[d * 4 + k] * wd + light[e * 4 + k] * we
  return out
}
