export class Beat {
  index = -1
  time = 0
  readonly long: number

  constructor(perMinute = 118) {
    this.long = 60 / perMinute
  }

  step(dt: number) {
    this.time += dt
    const now = Math.floor(this.time / this.long)
    if (now === this.index) return false
    this.index = now
    return true
  }

  get phase() {
    return this.time / this.long - Math.floor(this.time / this.long)
  }

  get punch() {
    return (1 - this.phase) ** 2.4
  }
}

export interface Tile {
  x: number
  y: number
  z: number
}

export function nextTile(tiles: readonly Tile[], busy: readonly number[], x: number, z: number, random: () => number) {
  let best = -1
  let score = -Infinity
  tiles.forEach((tile, i) => {
    if (busy.includes(i)) return
    const away = Math.hypot(tile.x - x, tile.z - z)
    const value = -Math.abs(away - 13) + random() * 9 - (away < 6 ? 30 : 0)
    if (value > score) [score, best] = [value, i]
  })
  return best
}

const TUNE = [0, 7, 12, 7, 9, 7, 4, 2, 0, 4, 7, 12, 14, 12, 9, 7]
export const melody = (index: number) => TUNE[index % TUNE.length]
