import { Group, type Vector3 } from 'three/webgpu'
import type { Frame } from '../types'
import type { World } from '../world/world'

export class Progress {
  readonly group = new Group()
  readonly world: World

  static async create(world: World) {
    return new Progress(world)
  }

  private constructor(world: World) {
    this.world = world
    this.group.name = 'progress'
  }

  confetti(_at: Vector3, _power = 1) {}

  update(_frame: Frame) {}
}
