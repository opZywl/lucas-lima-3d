import { mashText } from '../../content/random.ts'
import { Track } from '../../content/motion/track.ts'

export interface Mover {
  name?: string
  kind?: string
  follow?: string
  speed?: number
  phase?: number
  closed?: boolean
  points?: ArrayLike<number>[]
}

export class Traffic {
  #ships: { track: Track; speed: number; start: number }[]

  constructor(movers: readonly Mover[], which = (mover: Mover) => mover.follow === 'water') {
    this.#ships = movers.flatMap((mover, order) => {
      if (mover.kind !== 'path' || !which(mover) || !mover.points || mover.points.length < 3) return []
      const track = new Track(mover.points, mover.closed)
      return [{ track, speed: mover.speed ?? 2, start: (mover.phase ?? mashText(`${mover.name}|${order}`)) * track.length }]
    })
  }

  get count() {
    return this.#ships.length
  }

  clear(x: number, z: number, reach: number, from: number, long: number) {
    const spot = [0, 0, 0]
    for (const { track, speed, start } of this.#ships) {
      for (let t = 0; t <= long; t += Math.min(6, reach / speed)) {
        track.at(start + speed * (from + t), spot)
        if (Math.hypot(spot[0] - x, spot[2] - z) < reach) return false
      }
    }
    return true
  }
}
