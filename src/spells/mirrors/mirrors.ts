import { Group, type Vector3 } from 'three/webgpu'
import type { Sight } from '../../core/sight.ts'
import { clamp } from '../../happenings/ease.ts'
import type { FolkMeta } from '../../people/draw/folk.ts'
import type { World } from '../../world/world.ts'
import { Antics } from './antics.ts'
import { Doubles } from './doubles.ts'
import { Glass } from './glass.ts'
import { Likeness } from './likeness.ts'
import { Pane, type PanePoint } from './pane.ts'
import { Passage } from './passage.ts'
import { Portal } from './portal.ts'
import { Tunnel } from './tunnel.ts'

const CROWD = { low: 5, medium: 8, high: 11, ultra: 11 }
const GARDEN = 92
const GLOWS = 13

export class Mirrors {
  readonly group = new Group()
  readonly panes: Pane[]
  readonly glass: Glass
  readonly doubles: Doubles
  readonly likeness: Likeness
  readonly antics: Antics
  readonly passage: Passage
  #world: World
  #tunnel = new Tunnel()
  #x = 0
  #z = 0
  #time = 0

  static async create(world: World) {
    const points = world.regions.points('mirror') as unknown as PanePoint[]
    if (!points.length || !world.people) return null
    const { parts } = await world.engine.ctx.assets.json<FolkMeta>('people/folk.json')
    return new Mirrors(world, points, new Map(parts.map((name, i) => [name, i])))
  }

  private constructor(world: World, points: PanePoint[], parts: Map<string, number>) {
    this.#world = world
    this.panes = points.map((point) => new Pane(point))
    const portal = new Portal(this.panes)
    this.glass = new Glass(this.panes)
    this.doubles = new Doubles(world.people!.crowd, parts, this.panes, portal, CROWD[world.engine.ctx.quality.tier], this.group)
    this.likeness = new Likeness(world.car, this.panes, portal)
    this.antics = new Antics(world, this.panes, this.doubles, this.glass)
    this.passage = new Passage(world, this.panes, this.glass, this.#tunnel)
    for (const { at } of this.panes) {
      this.#x += at[0] / this.panes.length
      this.#z += at[2] / this.panes.length
    }
    this.group.name = 'mirrors'
    this.group.add(this.glass.mesh, this.likeness.group, this.#tunnel.mesh)
  }

  update(dt: number, eye: Vector3, sight: Sight) {
    const { ui, people, engine } = this.#world
    const { position } = engine.ctx.car
    this.#time += dt
    this.passage.update(dt, ui.settings.reduced)
    const near = Math.hypot(eye.x - this.#x, eye.z - this.#z) < GARDEN
    this.glass.mesh.visible = near
    if (!near) {
      this.antics.clear()
      this.doubles.hide()
      this.likeness.clear()
      return
    }
    this.antics.update(dt)
    this.doubles.update(dt, this.#time, eye, sight, people!)
    this.likeness.update(dt, this.doubles.open)
    this.panes.forEach((pane, i) => {
      if (pane.biome) this.glass.charge(i, pane.faces(position.x, position.y, position.z, GLOWS, 1) ? clamp(1.1 - pane.ahead(position.x, position.z) / GLOWS) : 0, dt)
    })
    this.glass.update(dt)
  }

  dispose() {
    this.passage.dispose()
    for (const part of [this.glass, this.doubles, this.likeness, this.#tunnel]) part.dispose()
    this.group.removeFromParent()
  }
}
