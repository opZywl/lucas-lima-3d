import { makeLook, ZONES, type Look } from '../../people/draw/wardrobe.ts'
import { dice } from '../../people/mind/dice.ts'
import type { BiomeId } from '../../types.ts'

const SKIN = 0
const HAIR = 1
const TRIES = 132
const EACH = 4
const KNOWN: Record<BiomeId, Record<string, number>> = {
  natal: { 'hat:gorro': 2, 'hat:beanie': 2, 'hat:flaps': 2, 'gear:scarf': 1, 'torso:puffer': 1 },
  praia: { 'hat:straw': 2, 'hat:bucket': 1, 'hat:flower': 1, 'eyes:shades': 2, 'torso:swimsuit': 1, 'torso:bare': 1, 'torso:buttoned': 1, 'gear:float': 2 },
  serra: { 'hat:ranger': 2, 'hat:bucket': 1, 'gear:backpack': 2, 'torso:buttoned': 1 },
  lucas: { hood: 3, 'hat:muffs': 2, 'hat:cap': 1, 'hat:band': 1, 'gear:backpack': 1 },
  mistico: { 'hat:pointed': 2, 'gear:cloak': 2 }
}
const ENOUGH = 3
const GOWNS = new Set(['torso:dress', 'torso:swimsuit', 'torso:robe', 'skirt'])
const OWN = /^(nose|hair|beard):/

const find = (parts: readonly string[], start: string) => parts.find((part) => part.startsWith(start)) ?? ''

export const bearded = ({ parts }: Look) => !!find(parts, 'beard:') || parts.includes('hair:ring')

export const worth = (own: Look, other: Look, biome: BiomeId) => {
  if (find(own.parts, 'hair:') !== find(other.parts, 'hair:')) return -1
  const rough = bearded(own)
  if (rough && other.parts.some((part) => GOWNS.has(part))) return -1
  if (!rough && own.parts.includes('hat:hood') && other.parts.includes('torso:bare')) return -1
  let sum = 0
  for (const part of other.parts) sum += KNOWN[biome][part] ?? 0
  return sum
}

export const blended = (own: Look, other: Look): Look => {
  const eyes = other.parts.includes('eyes:shades') ? 'eyes:shades' : find(own.parts, 'eyes:')
  const parts = [...other.parts.filter((part) => !OWN.test(part) && !part.startsWith('eyes:')), ...own.parts.filter((part) => OWN.test(part))]
  if (eyes) parts.push(eyes)
  const tones = other.tones.slice()
  const same = (zone: number) => [0, 1, 2].every((i) => other.tones[zone * 3 + i] === other.tones[SKIN * 3 + i])
  for (let zone = 0; zone < ZONES; zone++) if (same(zone)) tones.set(own.tones.subarray(SKIN * 3, SKIN * 3 + 3), zone * 3)
  tones.set(own.tones.subarray(HAIR * 3, HAIR * 3 + 3), HAIR * 3)
  return { ...other, shape: own.shape, build: own.build, age: own.age, tuft: own.tuft, skates: false, parts, tones }
}

export class Fitting {
  look: Look | null = null
  readonly own: Look
  readonly biome: BiomeId
  #luck: number
  #best: Look | null = null
  #score = -1
  #tries = 0

  constructor(own: Look, biome: BiomeId, luck: number) {
    this.own = own
    this.biome = biome
    this.#luck = luck
  }

  step() {
    if (this.look) return true
    for (let i = 0; i < EACH && this.#tries < TRIES && this.#score < ENOUGH; i++) {
      const other = makeLook({ biome: this.biome, age: this.own.age }, dice(this.#luck + this.#tries++ * 7919))
      const score = worth(this.own, other, this.biome)
      if (score > this.#score) {
        this.#score = score
        this.#best = other
      }
    }
    if (this.#score < ENOUGH && this.#tries < TRIES) return false
    this.look = this.#best ? blended(this.own, this.#best) : this.own
    this.#best = null
    return true
  }
}

const racks = new WeakMap<Look, Partial<Record<BiomeId, Fitting>>>()

export const fitting = (own: Look, biome: BiomeId, luck: number) => {
  let rack = racks.get(own)
  if (!rack) racks.set(own, (rack = {}))
  return (rack[biome] ??= new Fitting(own, biome, luck))
}
