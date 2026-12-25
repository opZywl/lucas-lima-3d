import { Group, type Vector3 } from 'three/webgpu'
import type { Frame } from '../types'
import type { World } from '../world/world'

export interface DropOptions {
  fuse?: number
  fall?: number
  kind?: 'bomb' | 'keg' | 'crate'
}

export class Blast {
  readonly group = new Group()
  readonly world: World

  static async create(world: World) {
    return new Blast(world)
  }

  private constructor(world: World) {
    this.world = world
    this.group.name = 'blast'
  }

  drop(_at: Vector3, _options: DropOptions = {}) {}

  explode(at: Vector3, radius = 7, power = 9, source = 'bomb') {
    const { physics, engine } = this.world
    physics.blast(at, radius, power)
    engine.ctx.events.emit('boom', { position: at, radius, source, car: engine.ctx.car.position.distanceTo(at) < radius })
  }

  update(_frame: Frame) {}
}
