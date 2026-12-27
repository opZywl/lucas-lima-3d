export interface Sheet {
  tilt: number
  west: number
  east: number
  north: number
  south: number
}

export type Height = (x: number, z: number) => number

export interface Spot {
  x: number
  z: number
}

const STRIDE = 3
const HALVES = 7
const PACE = 6
const COVERED = 5
const BEHIND = 216

export const TOP: Sheet = { tilt: 90, west: -730, east: 730, north: -730, south: 730 }
export const VIEW: Sheet = { tilt: 50, west: -730, east: 730, north: -570, south: 530 }
export const BOARD: Sheet = { ...VIEW, north: -443, south: 391 }

export class Projection {
  readonly sheet: Sheet
  readonly wide: number
  readonly high: number
  readonly sin: number
  readonly cos: number

  constructor(sheet: Sheet) {
    this.sheet = sheet
    this.wide = sheet.east - sheet.west
    this.high = sheet.south - sheet.north
    const tilt = (sheet.tilt * Math.PI) / 180
    this.sin = Math.sin(tilt)
    this.cos = sheet.tilt === 90 ? 0 : Math.cos(tilt)
  }

  get aspect() {
    return this.wide / this.high
  }

  down(y: number, z: number) {
    return z * this.sin - y * this.cos
  }

  u(x: number) {
    return (x - this.sheet.west) / this.wide
  }

  v(y: number, z: number) {
    return (this.down(y, z) - this.sheet.north) / this.high
  }

  peek(x: number, y: number, z: number, height: Height) {
    const own = this.down(y, z)
    let ridge = own
    if (this.cos) for (let gap = PACE; gap <= BEHIND; gap += PACE) ridge = Math.min(ridge, this.down(Math.max(0, height(x, z + gap)), z + gap))
    return ((own - ridge < COVERED ? own : ridge) - this.sheet.north) / this.high
  }

  x(u: number) {
    return this.sheet.west + u * this.wide
  }

  z(v: number, y: number) {
    return (this.sheet.north + v * this.high + y * this.cos) / this.sin
  }

  ground(u: number, v: number, height: Height, peak = 230, out: Spot = { x: 0, z: 0 }): Spot {
    const x = (out.x = this.x(u))
    let above = peak
    let below = peak
    while (below > 0 && height(x, this.z(v, below)) < below) {
      above = below
      below = Math.max(0, below - STRIDE)
    }
    for (let i = 0; i < HALVES; i++) {
      const middle = (above + below) / 2
      if (height(x, this.z(v, middle)) < middle) above = middle
      else below = middle
    }
    out.z = this.z(v, below)
    return out
  }
}
