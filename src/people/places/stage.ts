import type { BiomeId } from '../../types.ts'
import { TAU, type Luck } from '../mind/dice.ts'
import type { Flat, GamePlan, Point, PoseId, SpotPlan, WalkPlan } from '../types.ts'
import type { Scout } from './scout.ts'

export interface Cast {
  spots: SpotPlan[]
  walks: WalkPlan[]
  games: GamePlan[]
}

export class Stage {
  readonly scout: Scout
  readonly cast: Cast
  readonly biome: BiomeId
  readonly luck: Luck
  pull = 1

  constructor(scout: Scout, cast: Cast, biome: BiomeId, luck: Luck) {
    this.scout = scout
    this.cast = cast
    this.biome = biome
    this.luck = luck
  }

  put(x: number, z: number, yaw: number, pose: PoseId, extra: Partial<SpotPlan> = {}) {
    const { scout, biome, pull } = this
    this.cast.spots.push({ at: [x, scout.floor(x, z), z], yaw, pose, biome, pull, ...extra })
  }

  play(kind: GamePlan['kind'], at: Flat, players: Flat[], extra: Partial<GamePlan> = {}) {
    this.cast.games.push({ kind, at, players, biome: this.biome, pull: this.pull, ...extra })
  }

  walk(path: Flat[], count: number, extra: Partial<WalkPlan> = {}) {
    this.cast.walks.push({ path, count, loop: true, biome: this.biome, pull: this.pull, ...extra })
  }

  view(x: number, z: number, high: number): Point {
    return [x, this.scout.floor(x, z) + high, z]
  }

  chance(share: number) {
    return this.luck() < share
  }

  pick<T>(list: readonly T[]) {
    return list[Math.floor(this.luck() * list.length)]
  }

  between(low: number, high: number) {
    return low + (high - low) * this.luck()
  }
}

export const circle = (x: number, z: number, radius: number, count: number, turn = 0): Flat[] => Array.from({ length: count }, (_, i) => [x + Math.sin(turn + (i / count) * TAU) * radius, z + Math.cos(turn + (i / count) * TAU) * radius])
