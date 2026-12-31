import type { World } from '../../world/world.ts'
import { ACTS, DANCES, Performer, type Act } from '../../people/acting/index.ts'
import { makeLook } from '../../people/draw/wardrobe.ts'
import { dice } from '../../people/mind/dice.ts'
import type { Beat, Person } from '../../people/mind/person.ts'
import { perform, type Script } from '../../people/mind/scripts.ts'
import type { BiomeId } from '../../types.ts'
import type { Doubles, Prop, Twin } from './doubles.ts'
import type { Glass } from './glass.ts'
import type { Pane } from './pane.ts'

const { bigWave, cheer, clap, duck, gasp, greet, laugh, lie, lob, look, phone, photo, pick, point, ponder, rise, scold, shrug, snack, startle, stretch } = ACTS

const SCOOP = 0.62
const GRAB = 0.3
const CAST = 0.42
const FLIGHT = 0.13
const PART = 0.3
const CLOSE = 4.4
const AUDIENCE = 24
const FIRST = 5
const REST = [13, 9] as const
const GAP = [3.2, 2.6] as const
const EYES = 1.3
const TAP = 0.32
const LAUGH = 1.8
const SNOWBALL: Prop = { name: 'item:snowball', size: 1.7, up: 0.03, pitch: 0, left: false }

interface Move {
  at: number
  act: Act
  span: number
  turn?: number
  feel?: string
}

interface Gag {
  long: number
  moves: Move[]
  wait: number
  script: Script
  throws: number[]
  taps: number[]
}

const beat = (act: Act, low: number, high = low): Beat => ({ act, low, high, face: true })

export const GAGS: Record<Exclude<BiomeId, 'mistico'>, Gag> = {
  natal: {
    long: 8.8,
    moves: [
      { at: 0, act: pick, span: SCOOP },
      { at: SCOOP, act: lob, span: 0.95 },
      { at: 1.6, act: laugh, span: 1.9 },
      { at: 3.5, act: pick, span: SCOOP },
      { at: 3.5 + SCOOP, act: lob, span: 0.95 },
      { at: 5.1, act: cheer, span: 1.8 },
      { at: 6.9, act: laugh, span: 2 }
    ],
    wait: 1,
    script: [beat(startle, 1.1), beat(ponder, 1.3), beat(point, 1), beat(duck, 1), beat(scold, 1.4), beat(laugh, 2.2)],
    throws: [0, 3.5],
    taps: [3.7, 4]
  },
  praia: {
    long: 9,
    moves: [
      { at: 0, act: snack, span: 1.8 },
      { at: 1.8, act: lie, span: 4.4, turn: 1.35, feel: 'sleep' },
      { at: 6.2, act: rise, span: 0.78 },
      { at: 7, act: laugh, span: 2 }
    ],
    wait: 1.6,
    script: [beat(look, 1), beat(gasp, 1), beat(point, 1.6), beat(shrug, 1.4), beat(laugh, 2.2)],
    throws: [],
    taps: [4, 4.3, 4.6]
  },
  serra: {
    long: 8.9,
    moves: [
      { at: 0, act: look, span: 0.6, turn: Math.PI },
      { at: 0.6, act: photo, span: 4.6, turn: Math.PI },
      { at: 5.2, act: bigWave, span: 1.7 },
      { at: 6.9, act: laugh, span: 2 }
    ],
    wait: 0.7,
    script: [beat(gasp, 1), beat(ponder, 1.4), beat(point, 1.6), beat(scold, 1.4), beat(laugh, 2.6)],
    throws: [],
    taps: [3.4, 3.7]
  },
  lucas: {
    long: 8.6,
    moves: [
      { at: 0, act: phone, span: 1.4 },
      { at: 1.4, act: DANCES[1], span: 5 },
      { at: 6.4, act: laugh, span: 2.2 }
    ],
    wait: 1.8,
    script: [beat(gasp, 1), beat(point, 1.2), beat(DANCES[1], 2.6), beat(laugh, 2)],
    throws: [],
    taps: [3.2]
  }
}

const TURNS: Script[] = [
  [beat(bigWave, 1.9)],
  [beat(greet, 1.9), beat(laugh, 1.4)],
  [beat(cheer, 1.86)],
  [beat(stretch, 3)],
  [beat(DANCES[2], 3.2)],
  [beat(ponder, 1.8), beat(gasp, 1), beat(laugh, 1.8)],
  [beat(clap, 1.8), beat(bigWave, 1.9)]
]
const CROOKED: Script[] = [
  [beat(gasp, 1.1), beat(laugh, 2.2)],
  [beat(point, 1.5), beat(laugh, 2.4)],
  [beat(DANCES[2], 3.2), beat(laugh, 1.6)],
  [beat(ponder, 1.6), beat(stretch, 2.6)]
]

export class Antics {
  gag: Gag | null = null
  twin: Twin | null = null
  #world: World
  #panes: readonly Pane[]
  #doubles: Doubles
  #glass: Glass
  #luck = dice(4021)
  #own = new Performer(makeLook({ biome: 'mistico' }, dice(5)), 0.3)
  #person: Person | null = null
  #age = 0
  #line = 0
  #shot = 0
  #tap = 0
  #turn = 0
  #told = false
  #wait: number = FIRST
  #gap: number = GAP[0]
  #spot = { x: 0, y: 0, z: 0 }

  constructor(world: World, panes: readonly Pane[], doubles: Doubles, glass: Glass) {
    this.#world = world
    this.#panes = panes
    this.#doubles = doubles
    this.#glass = glass
  }

  #free({ person, pane, worn, veil }: Twin) {
    if (!person || !worn || veil < 1 || person.mode !== 'spot' || person.seated || person.actor.act.low || person.cue) return false
    return this.#panes[pane].faces(person.actor.x, person.actor.y + 0.5, person.actor.z, CLOSE, 0)
  }

  #pick(able: (twin: Twin) => boolean) {
    const { twins } = this.#doubles
    const from = Math.floor(this.#luck() * twins.length)
    for (let i = 0; i < twins.length; i++) {
      const twin = twins[(from + i) % twins.length]
      if (this.#free(twin) && able(twin)) return twin
    }
    return null
  }

  #tell({ person, pane }: Twin, script: Script) {
    const { nx, nz } = this.#panes[pane]
    const { mind } = this.#world.people!
    const { x, z } = person!.actor
    perform(mind, person!, script)
    person!.aimed = true
    person!.aimX = x - nx * 9
    person!.aimZ = z - nz * 9
  }

  begin(twin: Twin) {
    const { biome } = this.#panes[twin.pane]
    if (!biome || biome === 'mistico') return false
    const { x, y, z, yaw, seed } = twin.person!.actor
    const own = this.#own
    own.dress(twin.worn!, seed)
    own.settle()
    own.x = x
    own.y = y
    own.z = z
    own.yaw = yaw
    this.gag = GAGS[biome]
    this.twin = twin
    this.#person = twin.person
    this.#age = this.#line = this.#shot = this.#tap = this.#turn = 0
    this.#told = false
    twin.own = own
    twin.free = 0
    twin.held = null
    return true
  }

  #end() {
    if (this.twin && this.twin.own === this.#own) {
      this.twin.own = this.twin.held = null
      this.twin.free = 0
    }
    this.gag = this.twin = this.#person = null
    this.#wait = REST[0] + REST[1] * this.#luck()
  }

  #throw(age: number, twin: Twin, gag: Gag) {
    const { actor } = twin.person!
    if (this.#shot >= gag.throws.length) return
    const since = age - gag.throws[this.#shot]
    twin.held = since > GRAB && since < SCOOP + CAST ? SNOWBALL : null
    if (since < SCOOP + CAST + FLIGHT) return
    this.#shot++
    const pane = this.#panes[twin.pane]
    const { events } = this.#world.engine.ctx
    const { show } = this.#world.blast ?? {}
    const aside = pane.aside(actor.x, actor.z) + (this.#luck() - 0.5) * 0.5
    const high = actor.y - pane.at[1] + 1.35 + this.#luck() * 0.4
    this.#glass.splash(twin.pane, aside, high)
    const x = pane.at[0] + pane.nz * aside + pane.nx * 0.2
    const y = pane.at[1] + high
    const z = pane.at[2] - pane.nx * aside + pane.nz * 0.2
    const spot = this.#world.engine.ctx.car.position.clone().set(x, y, z)
    events.emit('impact', { kind: 'snow', force: 0.22, position: spot })
    for (let i = 0; i < 3; i++) show?.puff(x, y + i * 0.08, z, 0.16 + 0.07 * i, { vx: pane.nx * 0.5 + pane.nz * (i - 1) * 0.5, vy: 0.3, vz: pane.nz * 0.5 - pane.nx * (i - 1) * 0.5, life: 0.5, tone: [0.92, 0.96, 1] })
  }

  #play(dt: number) {
    const { gag, twin } = this
    if (!gag || !twin) return
    const person = this.#person!
    const pane = this.#panes[twin.pane]
    const lost = twin.person !== person || twin.own !== this.#own
    const upset = this.#told ? person.mode !== 'react' && this.#age < gag.long - LAUGH : person.mode !== 'spot'
    if (lost) return this.#end()
    if (upset) this.#age = Math.max(this.#age, gag.long - PART)
    const age = (this.#age += dt)
    const { actor } = person
    const own = this.#own
    const rest = gag.long - age
    twin.free = Math.max(0, Math.min(1, age / PART, rest / PART))
    if (rest <= 0) return this.#end()
    while (this.#line < gag.moves.length && gag.moves[this.#line].at <= age) {
      const { act, span, turn = 0, feel } = gag.moves[this.#line++]
      own.again(act, span)
      if (feel) own.feel(feel, span)
      this.#turn = turn
    }
    if (!this.#told && !upset && age >= gag.wait) {
      this.#told = true
      this.#tell(twin, gag.script)
    }
    if (this.#tap < gag.taps.length && age > gag.taps[this.#tap]) {
      this.#tap++
      this.#glass.ripple(twin.pane, pane.aside(actor.x, actor.z), actor.y - pane.at[1] + 1.2, TAP)
    }
    this.#throw(age, twin, gag)
    const { x, y, z } = pane.spot(actor.x, actor.y + EYES * actor.look.shape.tall, actor.z, this.#spot)
    own.watch(x, y, z, this.#turn ? 0 : 1)
    if (person.mode === 'react') person.lookAt(x, y, z, 0.3)
    own.yaw += (actor.yaw + this.#turn - own.yaw) * Math.min(1, dt * 6)
    own.beat = actor.beat
    own.update(dt, this.#world.people!.mind.floor)
  }

  update(dt: number) {
    const { position } = this.#world.engine.ctx.car
    this.#play(dt)
    const near = ({ pane }: Twin) => Math.hypot(this.#panes[pane].at[0] - position.x, this.#panes[pane].at[2] - position.z) < AUDIENCE
    if (!this.gag && (this.#wait -= dt) <= 0) {
      const twin = this.#pick((one) => !!this.#panes[one.pane].biome && near(one))
      if (!twin || !this.begin(twin)) this.#wait = 1.5
    }
    if ((this.#gap -= dt) > 0) return
    this.#gap = GAP[0] + GAP[1] * this.#luck()
    const twin = this.#pick((one) => one !== this.twin && near(one))
    if (!twin) return
    const list = this.#panes[twin.pane].quirk ? CROOKED : TURNS
    this.#tell(twin, list[Math.floor(this.#luck() * list.length)])
  }

  clear() {
    if (this.gag) this.#end()
  }
}
