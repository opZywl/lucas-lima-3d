import type { StaticSpec } from '../../physics/shapes.ts'

const spot = { x: 0, y: 0, z: 0 }
const turn = { x: 0, y: 0, z: 0, w: 1 }

export class Rock {
  readonly handles: number[] = []
  #physics: any
  #parts: any[] = []

  constructor(physics: any) {
    this.#physics = physics
  }

  add(list: StaticSpec[]) {
    const first = this.handles.length
    for (const handle of this.#physics.addStatics(list) as number[]) {
      this.handles.push(handle)
      this.#parts.push(this.#physics.world.getCollider(handle))
    }
    return first
  }

  move(index: number, x: number, y: number, z: number) {
    spot.x = x
    spot.y = y
    spot.z = z
    this.#parts[index].setTranslation(spot)
  }

  turn(index: number, x: number, y: number, z: number, w: number) {
    turn.x = x
    turn.y = y
    turn.z = z
    turn.w = w
    this.#parts[index].setRotation(turn)
  }

  drop() {
    if (this.handles.length) this.#physics.removeStatics([...this.handles])
    this.handles.length = this.#parts.length = 0
  }
}
