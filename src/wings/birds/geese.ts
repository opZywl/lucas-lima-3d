import type { Ctx } from '../../core/context.ts'
import type { Frame } from '../../types.ts'
import { Route } from '../sky/route.ts'
import type { Bird } from './bird.ts'

const PACE = 9.5
const FAR = 640
const CLEAR = 26

const spot = [0, 0, 0]
const next = [0, 0, 0]

export class Geese {
  readonly route: Route
  along = 0
  #ctx: Ctx
  #birds: Bird[]
  #near = true

  constructor(ctx: Ctx, birds: Bird[], path: number[][]) {
    const { ground } = ctx
    this.#ctx = ctx
    this.#birds = birds
    const rough = new Route(path, true)
    const points: number[][] = []
    const count = Math.round(rough.length / 60)
    for (let i = 0; i < count; i++) {
      rough.at((i / count) * rough.length, spot)
      let top = -1e3
      for (let k = -2; k <= 2; k++) {
        rough.at((i / count) * rough.length + k * 18, next)
        for (const side of [-14, 0, 14]) top = Math.max(top, ground.height(next[0] + side, next[2] + side))
      }
      points.push([spot[0], Math.max(spot[1], top + CLEAR), spot[2]])
    }
    this.route = new Route(points, true)
    birds.forEach((bird) => bird.soar(points[0][0], points[0][1], points[0][2], 0))
  }

  update({ dt, time }: Frame) {
    this.along = (this.along + PACE * dt) % this.route.length
    if (dt <= 0) return
    const { position } = this.#ctx.camera
    this.route.at(this.along, spot)
    this.#near = Math.hypot(spot[0] - position.x, spot[2] - position.z) < FAR
    if (!this.#near) return
    this.#birds.forEach((bird, i) => {
      const rank = Math.ceil(i / 2)
      const side = i % 2 ? 1 : -1
      const lag = this.along - rank * 3.1 + Math.sin(time * 0.5 + i * 1.7) * 0.35
      this.route.at(lag, spot)
      this.route.at(lag + 3, next)
      const run = Math.hypot(next[0] - spot[0], next[2] - spot[2]) || 1
      const tx = (next[0] - spot[0]) / run
      const tz = (next[2] - spot[2]) / run
      const off = side * rank * 2.7 + Math.sin(time * 0.37 + i * 2.3) * 0.4
      const beat = 0.62 + 0.38 * Math.sin(time * 0.21 - rank * 0.5)
      bird.drift(spot[0] - tz * off, spot[1] + Math.sin(time * 0.6 + i) * 0.4 + rank * 0.25, spot[2] + tx * off, beat > 0.42 ? beat : 0.06, dt)
      bird.update(dt)
    })
  }

  show(draw: (bird: Bird) => void) {
    if (this.#near) for (const bird of this.#birds) draw(bird)
  }
}
