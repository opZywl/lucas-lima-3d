import { Track } from '../../content/motion/track.ts'
import { mashText } from '../../content/random.ts'

interface Mover {
  readonly name?: string
  readonly kind?: string
  readonly follow?: string
  readonly speed?: number
  readonly phase?: number
  readonly closed?: boolean
  readonly points?: ArrayLike<number>[]
}

export class Locals {
  readonly #boats: { readonly track: Track; readonly speed: number; readonly start: number }[]
  readonly #at = [0, 0, 0]

  constructor(movers: readonly Mover[]) {
    this.#boats = movers.flatMap((mover, order) => {
      if (mover.kind !== 'path' || mover.follow !== 'water' || !mover.points || mover.points.length < 3) return []
      const track = new Track(mover.points, mover.closed)
      return [{ track, speed: mover.speed ?? 2, start: (mover.phase ?? mashText(`${mover.name}|${order}`)) * track.length }]
    })
  }

  static of(regions: { readonly data: ReadonlyMap<string, unknown> } | null | undefined) {
    const movers = (regions?.data?.get('costa') as { movers?: Mover[] } | undefined)?.movers
    return movers ? new Locals(movers) : null
  }

  near(x: number, z: number, reach: number, time: number) {
    for (const { track, speed, start } of this.#boats) {
      track.at(start + speed * time, this.#at)
      if (Math.hypot(this.#at[0] - x, this.#at[2] - z) < reach) return true
    }
    return false
  }
}
