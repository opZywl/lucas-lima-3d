import type { Ctx } from '../../core/context.ts'
import { rest } from '../../core/rest.ts'
import type { Fleet, Flock } from '../../hunt/pact.ts'
import type { Frame } from '../../types.ts'
import VOICE from '../data/voice.json' with { type: 'json' }
import type { Stage } from '../draw/stage.ts'
import type { Dragons } from '../sky/dragons.ts'
import { Breu } from './breu.ts'
import { Clash } from './clash.ts'
import { Coals } from './coals.ts'
import { Field } from './field.ts'
import { Pack } from './flock.ts'
import type { Rover } from './flyer.ts'
import { Ilheu } from './ilheu.ts'
import { Realm, type Joined, type Mist } from './realm.ts'
import { Trio } from './trio.ts'

export interface BeastsOptions {
  ctx: Ctx
  stage: Stage
  mist: Mist
  roads: Record<string, { points: number[][]; width: number }>
  family: Dragons
}

const FAMILY = [13, 5, 5]
const HULLS = 6
const FEARS = { boom: 5.2, crash: 26 }

export class Beasts {
  readonly realm: Realm
  readonly trio: Trio
  readonly breu: Breu
  readonly coals: Coals
  readonly ilheu: Ilheu
  readonly pack: Pack
  readonly clash: Clash
  readonly #hulls: Rover[]
  readonly #off: (() => void)[]
  #family: Dragons
  #kin

  static async open(options: BeastsOptions) {
    const field = await Field.open(options.ctx.assets, options.ctx.ground)
    await rest()
    return new Beasts(options, field)
  }

  private constructor({ ctx, stage, mist, roads, family }: BeastsOptions, field: Field) {
    this.realm = new Realm(ctx, stage, mist, field, roads)
    this.#family = family
    this.#kin = FAMILY.map((r) => this.realm.rover(r))
    this.#hulls = Array.from({ length: HULLS }, () => this.realm.rover(0))
    this.coals = new Coals(this.realm)
    this.trio = new Trio(this.realm, this.realm.rovers, this.coals)
    this.breu = new Breu(this.realm)
    this.ilheu = new Ilheu(this.realm)
    this.pack = new Pack(this.realm, this.trio, this.breu)
    this.clash = new Clash(this.realm)
    this.#off = [
      ctx.events.on('boom', ({ position, radius }) => this.pack.alarm(position.x, position.z, 26 + radius * FEARS.boom)),
      ctx.events.on('crash', ({ position, speed }) => speed > 9 && this.pack.alarm(position.x, position.z, FEARS.crash)),
      ctx.events.on('happening', ({ id, state, position }) => id === 'tornado' && state === 'start' && position && this.pack.alarm(position.x, position.z, 170))
    ]
  }

  get flock(): Flock {
    return this.pack
  }

  join(world: Joined) {
    this.realm.joined = world
    world.audio.learn?.({ ...VOICE, file: `../sky/${VOICE.file}` })
  }

  meet(fleet: Fleet) {
    this.realm.fleet = fleet
  }

  #sail() {
    const ships = this.realm.fleet?.quarries
    this.#hulls.forEach((hull, i) => {
      const ship = ships?.[i]
      hull.r = ship ? ship.radius * 0.6 + ship.mast * 0.42 : 0
      hull.x = ship?.x ?? 0
      hull.y = ship ? ship.y + ship.mast * 0.4 : -1e4
      hull.z = ship?.z ?? 0
    })
  }

  #trace() {
    const { pilot, children } = this.#family
    this.#kin.forEach((rover, i) => {
      const { spot } = i ? children[i - 1].pilot : pilot
      rover.x = spot[0]
      rover.y = spot[1]
      rover.z = spot[2]
    })
  }

  update({ dt, time }: Frame) {
    if (dt <= 0) return
    this.#trace()
    this.#sail()
    this.realm.update(dt, time)
    this.trio.update(dt, time)
    this.breu.update(dt)
    this.pack.update(dt)
    this.coals.update(dt)
    this.ilheu.update(dt)
    this.clash.update(dt)
  }

  show() {
    this.trio.show()
    this.breu.show()
    this.pack.show()
    this.coals.show()
    this.ilheu.show()
    this.clash.show()
  }

  dispose() {
    for (const off of this.#off) off()
    this.trio.dispose()
    this.breu.dispose()
    this.ilheu.dispose()
    this.realm.dispose()
  }
}
