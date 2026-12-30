import { Group } from 'three/webgpu'
import type { Frame } from '../types'
import { rest } from '../core/rest'
import type { Chart, MapExit } from '../ui/chart'
import type { World } from '../world/world'
import { Buoys, MARK_VIEWS, SIGN_VIEWS } from './buoys'
import { DASHES, Drift } from './drift'
import { Afloat } from './float'
import { Stage, loadMoulds, type PartName } from './gear'
import { LABELS } from './labels'
import { Leaps } from './leaps'
import { Park } from './park'
import { BEACH, type Door } from './rules/doors'
import { EXITS, LIFT } from './rules/exits'
import { Moorings } from './rules/moorings'
import { PINS, SlalomPark } from './slalom'
import { BLOOD, INKS, Winch } from './winch'

const NEAR = 75
const RAMP = '#ffd23f'

const CAST: readonly (readonly [PartName, number])[] = [
  ['balloon', 3],
  ['winch', 3],
  ['cog', 6],
  ['flame', 3],
  ['cable', 3],
  ['hub', 3],
  ['arm', 12],
  ['dock', 2],
  ['pad', 3],
  ['ramp', 3],
  ['whip', 30],
  ['sign', SIGN_VIEWS],
  ['arrow', SIGN_VIEWS + 1],
  ['marker', MARK_VIEWS],
  ['pin', PINS],
  ['arch', 1],
  ['kicker', 2],
  ['hoop', 2],
  ['sparks', 2],
  ['bouncer', 1],
  ['ball', 2],
  ['tumbler', 3],
  ['donut', 3],
  ['roller', 3],
  ['beast', 1],
  ['lids', 1],
  ['tail', 1],
  ['cap', 1],
  ['bubble', 2],
  ['dash', DASHES]
]

export class Shores {
  readonly group = new Group()
  winch!: Winch
  buoys!: Buoys
  drift!: Drift
  slalom!: SlalomPark
  leaps!: Leaps
  park!: Park
  readonly doors: Door[]
  #world: World
  #stage: Stage
  #float: Afloat
  #flags: MapExit[]
  #chart: Chart | null = null
  #moorings: Moorings

  static async create(world: World) {
    const moulds = await loadMoulds(world.engine.ctx.assets)
    const pause = rest()
    if (pause) await pause
    const shores = new Shores(world, new Stage(moulds, CAST))
    for (const build of shores.#plan()) {
      const pause = rest()
      if (pause) await pause
      build()
    }
    return shores
  }

  private constructor(world: World, stage: Stage) {
    this.#world = world
    this.#stage = stage
    this.group.name = 'shores'
    this.group.add(stage.mesh)
    const landings = world.regions.points('landing') as { id?: string; at: readonly number[]; big?: boolean }[]
    this.doors = [
      ...EXITS.map(({ id, dock }, i): Door => ({ id, kind: 'balloon', x: dock[0], z: dock[1], color: INKS[i % INKS.length] })),
      ...landings.filter(({ big }) => big).map(({ id, at }): Door => ({ id: `ramp ${id ?? at.join()}`, kind: 'ramp', x: at[0], z: at[2], color: RAMP })),
      BEACH
    ]
    this.#flags = [...this.doors.map(({ id, x, z, color, kind }) => ({ id, x, z, color, label: LABELS[kind] })), { id: LIFT.id, x: LIFT.dock[0], z: LIFT.dock[1], color: BLOOD, label: LABELS.lair }]
    this.#float = new Afloat(world)
    this.#moorings = new Moorings(world.physics)
    stage.all()
  }

  #plan() {
    const world = this.#world
    const stage = this.#stage
    const float = this.#float
    const moorings = this.#moorings
    return [
      () => (this.winch = new Winch(world, stage)),
      () => {
        this.buoys = new Buoys(world, stage, float, moorings, this.doors)
        this.drift = new Drift(world, stage, float)
      },
      () => (this.slalom = new SlalomPark(world, stage, float, moorings)),
      () => (this.leaps = new Leaps(world, stage, float)),
      () => (this.park = new Park(world, stage, float, moorings))
    ]
  }

  get triangles() {
    return this.#stage.triangles
  }

  get awake() {
    return this.#moorings.awake
  }

  update(frame: Frame) {
    const { dt } = frame
    this.#float.time += dt
    this.winch.update(frame)
    this.buoys.update(frame)
    this.drift.update(dt)
    this.#mark()
    this.slalom.update(dt)
    this.leaps.update(dt)
    this.park.update(dt)
    this.#stage.flush(this.#world.engine.ctx.camera, NEAR)
  }

  #mark() {
    const { chart } = this.#world.ui
    if (!chart) return
    if (chart !== this.#chart) {
      this.#chart = chart
      chart.setExits(this.#flags)
    }
    const { lost } = this.buoys
    chart.beacon = lost ? this.#flags[this.doors.indexOf(lost)] : null
  }

  dispose() {
    this.#chart?.setExits([])
    this.winch.dispose()
    this.buoys.dispose()
    this.slalom.dispose()
    this.leaps.dispose()
    this.park.dispose()
    this.#moorings.dispose()
    this.#stage.dispose()
    this.group.removeFromParent()
  }
}
