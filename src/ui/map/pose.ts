import type { Mark } from './marks'

type Any = Mark['kind']

export const TEMPLE = 'sanctuary'
export const AIR = 3

const SIZES: Record<Any, number> = { crest: 28, project: 24, contact: 24, found: 20, unknown: 16, balloon: 21, ramp: 18, alive: 40, region: 0 }
const GREAT = 46
const DROP = 0.7
const TALL = 0.2
const TAILED: readonly Any[] = ['crest', 'project', 'contact', 'balloon']

export interface Thing {
  id: string
  kind: Any
  tip?: number
}

export const tailed = (kind: Any) => TAILED.includes(kind)
export const sideOf = ({ id, kind }: Thing) => (id === TEMPLE ? GREAT : SIZES[kind])
export const gapOf = (thing: Thing) => sideOf(thing) / 2 + AIR
export const footOf = (thing: Thing) => (tailed(thing.kind) ? Math.round(sideOf(thing) * (DROP - 0.5)) : 0)
export const riseOf = ({ tip }: Thing, unit: number, high: number) => (tip ? Math.min(tip * unit, high * TALL) : 0)
export const liftOf = (thing: Thing, unit: number, high: number, grow: number) => riseOf(thing, unit, high) + (tailed(thing.kind) ? sideOf(thing) * DROP * grow : 0)
