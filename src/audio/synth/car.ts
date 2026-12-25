import { EngineSynth } from './engine.ts'
import { FEEL } from './feel.ts'
import { RoadSynth } from './road.ts'

const ENGINE_DIALS = ['rpm', 'load', 'throttle', 'boost', 'gear', 'power'] as const
const ROAD_DIALS = ['speed', 'spin', 'squeal', 'scrape', 'wind', ...FEEL] as const

export const DIALS = [...ENGINE_DIALS, ...ROAD_DIALS] as const
export const STEMS = 5

export type Dial = (typeof DIALS)[number]

export class CarSynth {
  engine: EngineSynth
  road: RoadSynth

  constructor(rate: number) {
    this.engine = new EngineSynth(rate)
    this.road = new RoadSynth(rate)
  }

  set(index: number, value: number) {
    if (index < ENGINE_DIALS.length) this.engine[ENGINE_DIALS[index]] = value
    else this.road[ROAD_DIALS[index - ENGINE_DIALS.length]] = value
  }

  render(rear: Float32Array, front: Float32Array, road: Float32Array, left: Float32Array, right: Float32Array) {
    this.engine.render(rear, front)
    this.road.render(road, left, right)
  }
}
