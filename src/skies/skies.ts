import { Group } from 'three/webgpu'
import { magic } from '../audio/magic.ts'
import type { Frame } from '../types.ts'
import type { World } from '../world/world.ts'
import { Fleet } from './brooms/fleet.ts'
import { Race } from './brooms/race.ts'
import { Caravan } from './carpets/caravan.ts'
import { createCloth } from './carpets/cloth.ts'
import { Taxi } from './carpets/taxi.ts'
import { Crew } from './draw/crew.ts'
import { Stage } from './draw/stage.ts'
import { Roost, type Scene } from './owls/roost.ts'
import { Post } from './post/post.ts'
import { span } from './ways.ts'

const LAND = { west: 134, east: 368, north: -216, south: 206 }
const REACH = 380
const DOOR = { x: 193, z: 5.4, near: 24 }
const LEAP = 40

export class Skies {
  readonly group = new Group()
  readonly stage: Stage
  readonly crew: Crew
  readonly roost: Roost
  readonly fleet: Fleet
  readonly race: Race | null
  readonly caravan: Caravan
  readonly taxi: Taxi | null
  readonly post: Post
  readonly scene: Scene
  milliseconds = 0
  awake = false
  #world: World
  #train = { x: 0, y: 0, z: 0 }
  #gate = { x: 0, y: 0, z: 0, shut: false }
  #was = { x: 1e5, z: 1e5 }
  #off: (() => void)[] = []

  static async create(world: World) {
    const { ctx } = world.engine
    const group = new Group()
    group.name = 'skies'
    const [stage, crew] = [await Stage.open(ctx, group), await Crew.open(ctx, group, world.people?.crowd ?? null)]
    return new Skies(world, group, stage, crew)
  }

  private constructor(world: World, group: Group, stage: Stage, crew: Crew) {
    this.#world = world
    this.group = group
    this.stage = stage
    this.crew = crew
    this.roost = new Roost(world.regions.points('perch'), stage)
    this.fleet = new Fleet(stage)
    this.race = Race.open(stage)
    const cloth = createCloth()
    this.caravan = new Caravan(stage, cloth, group)
    this.taxi = Taxi.open(world, cloth, group)
    this.post = new Post(world, stage, group)
    const { car, camera, events } = world.engine.ctx
    this.scene = { car: car.position, pace: 0, eye: camera.position, train: null, gate: null, calm: false, here: world.regions.ready, say: (name, options) => magic.play(name, options) }
    stage.warm()
    crew.crowd.warm()
    this.#off = [
      events.on('horn', () => {
        if (!this.awake) return
        const { x, y, z } = car.position
        this.roost.horn(x, y, z)
        this.fleet.horn(x, y, z, this.scene.calm)
        this.race?.horn(x, y, z)
        this.caravan.horn(x, y, z)
        this.taxi?.honk(x, y, z)
        this.post.horn(x, y, z)
      }),
      events.on('boom', ({ position: { x, y, z } }) => {
        if (!this.awake) return
        this.roost.startle(x, y, z, 48)
        this.fleet.boom(x, y, z, this.scene.calm)
        this.caravan.boom(x, y, z)
        this.post.boom(x, y, z)
      })
    ]
  }

  #rail() {
    const { rails } = this.#world
    if (!rails) return null
    const { heart, shut } = rails.gates
    const gate = (this.scene.gate = this.#gate)
    gate.x = heart.x
    gate.y = heart.y
    gate.z = heart.z
    gate.shut = shut
    if (rails.table.waiting) return null
    rails.line.at(rails.table.s - 6, this.#train, 0, 0)
    return this.#train
  }

  #arrive() {
    const { x, z } = this.scene.car
    const jump = span(x - this.#was.x, z - this.#was.z)
    this.#was.x = x
    this.#was.z = z
    if (jump < LEAP || span(x - DOOR.x, z - DOOR.z) > DOOR.near) return
    this.fleet.welcome()
    this.caravan.welcome()
    this.post.welcome()
  }

  update(frame: Frame) {
    const began = performance.now()
    const { x, z } = this.scene.eye
    const gap = span(Math.max(0, LAND.west - x, x - LAND.east), Math.max(0, LAND.north - z, z - LAND.south))
    this.awake = gap < REACH
    this.group.visible = this.awake
    if (!this.awake) return
    const dt = Math.min(frame.dt, 0.1)
    const { stage, crew, scene } = this
    scene.pace = Math.abs(this.#world.engine.ctx.car.speed)
    scene.calm = this.#world.ui.settings.reduced
    scene.train = this.#rail()
    this.#arrive()
    this.taxi?.update(dt, scene)
    this.roost.update(dt, scene)
    this.fleet.update(dt, scene)
    this.race?.update(dt, scene)
    this.caravan.update(dt, scene)
    this.post.update(dt, scene)
    stage.begin()
    crew.begin()
    this.roost.paint(stage, scene.here)
    this.race?.paint(stage, crew, dt)
    this.fleet.paint(stage, crew, dt)
    this.caravan.paint(stage, crew, dt)
    this.post.paint(stage)
    crew.end()
    stage.end()
    this.milliseconds += (performance.now() - began - this.milliseconds) * 0.04
  }

  dispose() {
    for (const off of this.#off) off()
    this.caravan.dispose()
    this.taxi?.dispose()
    this.post.dispose()
    this.crew.dispose()
    this.stage.dispose()
    this.group.removeFromParent()
  }
}
