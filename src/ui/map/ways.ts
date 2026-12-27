export const CELL = 4
export const SIDE = 365
export const HALF = (CELL * SIDE) / 2
const UNIT = 40

export const GROUND = { none: 0, asphalt: 1, dirt: 2, open: 3, sand: 4, meadow: 5, light: 6, wood: 7, thick: 8, sea: 9, shoal: 10, current: 11 } as const
export const COSTS = [9, 1, 1.12, 1.55, 1.9, 2.5, 3.4, 4.8, 7, 1.25, 1.9, 7]
export const STEPS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]] as const
export const OFFSETS = STEPS.map(([dx, dz]) => dz * SIDE + dx)
export const LENGTHS = STEPS.map(([dx, dz]) => Math.hypot(dx, dz) * CELL)

export const cellOf = (x: number, z: number) => {
  const i = Math.floor((x + HALF) / CELL)
  const j = Math.floor((z + HALF) / CELL)
  return i < 0 || j < 0 || i >= SIDE || j >= SIDE ? -1 : j * SIDE + i
}
export const xOf = (cell: number) => ((cell % SIDE) + 0.5) * CELL - HALF
export const zOf = (cell: number) => (Math.floor(cell / SIDE) + 0.5) * CELL - HALF

export const isRoad = (kind: number) => kind === GROUND.asphalt || kind === GROUND.dirt
export const isSea = (kind: number) => kind >= GROUND.sea

export type Lane = readonly (readonly number[])[]

export function pack(cells: Uint8Array, lanes: readonly Lane[] = []): Uint8Array {
  const out: number[] = []
  for (let i = 0; i < cells.length; ) {
    let run = 1
    while (run < 255 && i + run < cells.length && cells[i + run] === cells[i]) run++
    out.push(run, cells[i])
    i += run
  }
  const word = (value: number) => out.push(Math.round(value * UNIT) & 255, (Math.round(value * UNIT) >> 8) & 255)
  for (const lane of lanes) {
    out.push(lane.length)
    for (const [x, z] of lane) word(x), word(z)
  }
  return Uint8Array.from(out)
}

export function unpack(bytes: Uint8Array): { cells: Uint8Array; lanes: number[][][] } {
  const cells = new Uint8Array(SIDE * SIDE)
  let at = 0
  let to = 0
  for (; to < cells.length && at < bytes.length; at += 2) {
    const value = bytes[at + 1]
    const end = to + bytes[at]
    while (to < end) cells[to++] = value
  }
  if (to !== cells.length) throw new Error(`ways: ${to} cells`)
  const lanes: number[][][] = []
  const word = () => (((bytes[at++] | (bytes[at++] << 8)) << 16) >> 16) / UNIT
  while (at < bytes.length) lanes.push(Array.from({ length: bytes[at++] }, () => [word(), word()]))
  return { cells, lanes }
}

export class Ways {
  readonly cells: Uint8Array
  readonly lanes: number[][][]
  readonly #tight = new Uint8Array(SIDE * SIDE)

  constructor(bytes: Uint8Array) {
    const { cells, lanes } = unpack(bytes)
    this.cells = cells
    this.lanes = lanes
    const tight = this.#tight
    const north = SIDE
    for (let i = SIDE + 1; i < cells.length; i++) {
      const own = cells[i]
      const kind = own & 15
      if (kind === GROUND.asphalt || kind === GROUND.dirt) continue
      if ((own & 240) !== 240 || !(cells[i - 1] & 16) || !(cells[i - north - 1] & 32) || !(cells[i - north] & 64) || !(cells[i - north + 1] & 128)) tight[i] = 1
    }
  }

  kind(cell: number) {
    return this.cells[cell] & 15
  }

  tight(cell: number) {
    return this.#tight[cell] === 1
  }

  open(cell: number, step: number) {
    if (step < 4) return (this.cells[cell] >> (4 + step)) & 1
    const other = cell + OFFSETS[step]
    return other < 0 || other >= this.cells.length ? 0 : (this.cells[other] >> step) & 1
  }

  loose(cell: number) {
    for (let step = 0; step < 8; step++) if (this.open(cell, step)) return true
    return false
  }

  near(x: number, z: number, reach = 160): number {
    const own = cellOf(x, z)
    if (own >= 0 && this.loose(own)) return own
    let best = -1
    let gap = reach
    const span = Math.ceil(reach / CELL)
    const i = Math.floor((x + HALF) / CELL)
    const j = Math.floor((z + HALF) / CELL)
    for (let b = Math.max(0, j - span); b <= Math.min(SIDE - 1, j + span); b++) {
      for (let a = Math.max(0, i - span); a <= Math.min(SIDE - 1, i + span); a++) {
        const cell = b * SIDE + a
        const away = Math.hypot(xOf(cell) - x, zOf(cell) - z)
        if (away >= gap || !this.loose(cell)) continue
        gap = away
        best = cell
      }
    }
    return best
  }
}
