import { Way, type Step } from '../way.ts'
import { LEAD, LOOP, OUT, RING, ROUND, STANDS, TOUR } from './plan.ts'

export type Route = 'loop' | 'tour' | 'ring'
export type Stand = keyof typeof STANDS

export class Path {
  readonly ways: Record<Route, Way> = { loop: new Way(LOOP, 1), tour: new Way(TOUR, LEAD), ring: new Way(RING) }
  readonly stands: Record<Stand, number>
  route: Route = 'loop'
  along = 0
  eager = false
  #out: [from: number, to: number]
  #round: [tour: number, ring: number]

  constructor() {
    const { loop, tour, ring } = this.ways
    this.stands = { south: tour.near(...STANDS.south.at), north: tour.near(...STANDS.north.at) }
    this.#out = [loop.near(...OUT), tour.near(...OUT)]
    this.#round = [tour.near(...ROUND), ring.near(...ROUND)]
  }

  reset() {
    this.route = 'loop'
    this.along = 0
    this.eager = false
  }

  at(far: number, out: Step) {
    return this.ways[this.route].at(this.along + far, out)
  }

  get stand(): Stand {
    return this.along < this.stands.south + 1 ? 'south' : 'north'
  }

  get left() {
    if (this.route !== 'tour') return Infinity
    const { along } = this
    const { south, north } = this.stands
    const { length, loop } = this.ways.tour
    if (along < south + 1) return south - along
    return along < north + 1 ? north - along : length - along + south - loop
  }

  #turn(route: Route, from: number, to: number) {
    this.route = route
    this.along += to - from
    return true
  }

  go(by: number) {
    const before = this.along
    this.along += by
    const { along, route, eager } = this
    const [out, start] = this.#out
    const [round, ring] = this.#round
    if (route === 'loop' && eager && before < out && along >= out) return this.#turn('tour', out, start)
    if (route === 'ring' && eager && before < ring && along >= ring) return this.#turn('tour', ring, round)
    if (route === 'tour' && before < round && along >= round) return this.#turn('ring', round, ring)
    const { length, loop } = this.ways[route]
    if (along >= length) this.along -= length - loop
    return false
  }
}
