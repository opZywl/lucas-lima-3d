import { Group } from 'three/webgpu'
import type { Frame } from '../types'
import type { World } from '../world/world'

export class Happenings {
  readonly group = new Group()
  readonly world: World

  static async create(world: World) {
    return new Happenings(world)
  }

  private constructor(world: World) {
    this.world = world
    this.group.name = 'happenings'
  }

  start(_id: string) {}

  update(_frame: Frame) {}
}
