import type { Cry } from '../../life/prey/prey.ts'
import type { Goat } from '../../life/prey/goat.ts'
import type { World } from '../../world/world.ts'
import type { Troupe } from '../draw/troupe.ts'
import type { Fx } from '../show/fx.ts'
import { Scenery } from './scenery.ts'
import VOICE from './voice.json' with { type: 'json' }

export interface Kit {
  readonly world: World
  readonly troupe: Troupe
  readonly fx: Fx
}

const LOUD: Record<Cry, readonly [volume: number, near: number]> = { bleat: [0.62, 15], clack: [0.9, 18], thud: [0.4, 8] }
const HOOF = 60

export class Peak {
  readonly scenery: Scenery
  readonly #kit: Kit
  #herd = false

  constructor(kit: Kit) {
    this.#kit = kit
    this.scenery = new Scenery(kit.world, kit.troupe)
    kit.world.audio.learn?.({ ...VOICE, file: `../sky/${VOICE.file}` })
  }

  step() {
    const { prey } = this.#kit.world.life ?? {}
    if (this.#herd || !prey) return
    this.#herd = true
    prey.cry = (goat, name, volume, rate) => this.#cry(goat, name, volume, rate)
  }

  #cry({ x, y, z, scale }: Goat, name: Cry, volume: number, rate: number) {
    const { fx } = this.#kit
    const [loud, near] = LOUD[name]
    if (name !== 'thud') return fx.sound(name, x, y + 1.3 * scale, z, loud * volume, rate, near)
    if (fx.away(x, z) > HOOF) return
    fx.sound('snow', x, y, z, loud * volume, 1.25 * rate, near)
    for (let i = 0; i < 2; i++) fx.puff('steam', x + (i - 0.5) * 0.7, y + 0.15, z, 0.35 + volume * 0.2, 0.5, (i - 0.5) * 1.6, 0.7, 0)
  }

  dispose() {
    this.scenery.dispose()
  }
}
