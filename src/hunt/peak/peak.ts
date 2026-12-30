import type { Group } from 'three/webgpu'
import type { Rest } from '../../core/rest.ts'
import type { Cry } from '../../life/prey/prey.ts'
import type { Goat } from '../../life/prey/goat.ts'
import type { World } from '../../world/world.ts'
import type { Crew } from '../crew/hand.ts'
import type { Glow } from '../draw/glow.ts'
import type { Troupe } from '../draw/troupe.ts'
import type { Mover, Random } from '../maths.ts'
import type { Fx } from '../show/fx.ts'
import { Dread, type Beast } from './dread.ts'
import { Gate } from './gate.ts'
import { Patrol } from './patrol.ts'
import { PEAK } from './plan.ts'
import { Scenery } from './scenery.ts'
import VOICE from './voice.json' with { type: 'json' }

export interface Kit {
  readonly world: World
  readonly troupe: Troupe
  readonly fx: Fx
  readonly crew: Crew
  readonly glow: Glow
  readonly random: Random
  readonly brake: (keep: number) => void
}

const LOUD: Record<Cry, readonly [volume: number, near: number]> = { bleat: [0.62, 15], clack: [0.9, 18], thud: [0.4, 8] }
const HOOF = 60

export class Peak {
  readonly scenery: Scenery
  readonly dread: Dread
  readonly patrol: Patrol
  readonly gate: Gate
  readonly #kit: Kit
  #herd = false
  #folk = false

  constructor(kit: Kit) {
    this.#kit = kit
    const { world, troupe, crew, fx, random } = kit
    this.scenery = new Scenery(world, troupe)
    this.dread = new Dread(world.engine.ctx.events, PEAK, () => (world.wings as { beasts?: { breu?: Beast } } | null)?.beasts?.breu)
    this.patrol = new Patrol(world, crew, fx, this.dread, random)
    this.gate = new Gate(kit, this.scenery, this.dread)
    world.audio.learn?.({ ...VOICE, file: `../sky/${VOICE.file}` })
  }

  write(group: Group, rest: Rest) {
    return this.gate.write(group, rest)
  }

  honk(car: { readonly x: number; readonly y: number; readonly z: number }) {
    this.patrol.honk(car)
  }

  step(dt: number, time: number, car: Mover & { readonly y: number; readonly speed: number }, eye: { readonly x: number; readonly y: number; readonly z: number }) {
    this.dread.step(dt)
    this.patrol.step(dt, time, car, eye)
    this.gate.step(dt, time, car, eye)
    this.scenery.shine(this.#kit.glow, this.patrol.away)
    this.#listen()
  }

  #listen() {
    const { life, people } = this.#kit.world
    if (!this.#folk && people) {
      this.#folk = true
      people.mind.dread = this.dread
    }
    const { prey } = life ?? {}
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
    this.dread.dispose()
    this.gate.dispose()
    this.scenery.dispose()
  }
}
