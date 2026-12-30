import { Group } from 'three/webgpu'
import type { BiomeId, Text } from '../types'
import type { Kit } from './kit'
import type { Spot3 } from './reach'
import type { Entry } from './roster'

export type Verdict = 'won' | 'lost'
export type Words = readonly [title: Text, detail?: Text]

export abstract class Play {
  readonly group = new Group()
  readonly kit: Kit
  readonly entry: Entry
  biome: BiomeId = 'lucas'
  goal: number
  seconds: number
  within = 150
  left = 0
  done = 0
  time = 0
  place: Spot3 | null = null

  constructor(kit: Kit, entry: Entry) {
    this.kit = kit
    this.entry = entry
    this.goal = entry.goal
    this.seconds = entry.seconds
    this.group.name = `happening ${entry.id}`
  }

  abstract build(): Promise<void>

  abstract open(): boolean

  soon(_dt: number, _left: number) {}

  go() {}

  abstract step(dt: number): Verdict | null

  timeUp(): Verdict {
    return 'lost'
  }

  leave(_verdict: Verdict | null) {}

  fade(_dt: number): boolean {
    return true
  }

  words(_verdict: Verdict): Words | null {
    return null
  }

  get score(): string {
    return `${Math.floor(this.done)}/${this.goal}`
  }

  peek(): Spot3[] {
    return []
  }

  shut() {
    this.group.visible = false
  }

  protected count(times = 1): Verdict | null {
    this.done = Math.min(this.goal, this.done + times)
    return this.done >= this.goal ? 'won' : null
  }
}
