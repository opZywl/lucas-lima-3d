import { BIOMES, type BiomeId } from '../types.ts'
import bank from './bank.json' with { type: 'json' }
import { Loop } from './loop.ts'
import { WALL } from './place.ts'
import type { Shelf } from './shelf.ts'

const NEAR = 0.04

const steep = (weight: number) => {
  const t = Math.min(1, Math.max(0, (weight - 0.34) / 0.32))
  return t * t * (3 - 2 * t)
}

const loudest = (loops: Loop[]) => {
  let best = 0
  for (let i = 1; i < loops.length; i++) if (loops[i].level > loops[best].level) best = i
  return best
}

export class Decks {
  #music: Loop[]
  #air: Loop[]
  #tunnel: Loop
  #share = new Float64Array(BIOMES.length)

  constructor(context: BaseAudioContext, shelf: Shelf, music: AudioNode, air: AudioNode) {
    const place = (id: keyof typeof bank.air) => new Loop(context, shelf, { ...bank.air[id], out: air, ease: 0.7, begin: Math.random() * bank.air[id].seconds * 0.9 })
    this.#music = BIOMES.map((id) => new Loop(context, shelf, { ...bank.music[id], out: music, ease: 1.3, begin: bank.lead * 0.5 }))
    this.#air = BIOMES.map(place)
    this.#tunnel = place('tunnel')
  }

  levels(out: Record<BiomeId, number>) {
    for (let i = 0; i < BIOMES.length; i++) out[BIOMES[i]] = this.#music[i].level
    return out
  }

  prepare(id: BiomeId) {
    const i = BIOMES.indexOf(id)
    this.#music[i].prepare()
    this.#air[i].prepare()
  }

  update(weights: Record<BiomeId, number>, tunnel: number, shut: number, dt: number) {
    const share = this.#share
    for (let i = 0; i < BIOMES.length; i++) {
      const weight = weights[BIOMES[i]]
      share[i] = steep(weight)
      if (weight > NEAR) this.#music[i].prepare()
    }
    this.#blend(this.#music, 1, dt)
    for (let i = 0; i < BIOMES.length; i++) share[i] = weights[BIOMES[i]] > NEAR ? weights[BIOMES[i]] : 0
    this.#blend(this.#air, 1 - shut * WALL.tone, dt)
    this.#tunnel.update(tunnel, dt)
  }

  dispose() {
    for (const loop of [...this.#music, ...this.#air, this.#tunnel]) loop.dispose()
  }

  #blend(loops: Loop[], level: number, dt: number) {
    const share = this.#share
    let missing = 0
    for (let i = 0; i < loops.length; i++) {
      if (share[i] === 0 || loops[i].ready) continue
      loops[i].prepare()
      missing += share[i]
      share[i] = 0
    }
    if (missing > 0) share[loudest(loops)] += missing
    for (let i = 0; i < loops.length; i++) loops[i].update(loops[i].ready ? Math.sqrt(share[i]) * level : 0, dt)
  }
}
