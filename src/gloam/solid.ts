import type { Collider, RigidBody } from '@dimforge/rapier3d-compat'
import { GROUPS } from '../physics/groups.ts'
import type { Physics } from '../physics/world.ts'

export type Shape = { ball: number } | { box: [number, number, number] }

export class Solid {
  readonly spots: Float32Array
  readonly #physics: Physics
  readonly #body: RigidBody
  readonly #colliders: Collider[]
  readonly #spot = { x: 0, y: 0, z: 0 }
  readonly #part = { x: 0, y: 0, z: 0 }
  readonly #turn = { x: 0, y: 0, z: 0, w: 1 }
  #on = false

  constructor(physics: Physics, shapes: readonly Shape[]) {
    this.#physics = physics
    const { R, world } = physics
    this.spots = new Float32Array(shapes.length * 3)
    this.#body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -300, 0))
    this.#colliders = shapes.map((shape) => {
      const desc = 'ball' in shape ? R.ColliderDesc.ball(shape.ball) : R.ColliderDesc.roundCuboid(shape.box[0] - 0.12, shape.box[1] - 0.12, shape.box[2] - 0.12, 0.12)
      return world.createCollider(desc.setFriction(0.2).setRestitution(0.25).setCollisionGroups(GROUPS.static), this.#body)
    })
    this.#body.setEnabled(false)
  }

  set(on: boolean) {
    if (on === this.#on) return
    this.#on = on
    this.#body.setEnabled(on)
    this.#fresh = true
  }

  #fresh = true

  move(x: number, y: number, z: number, yaw: number) {
    if (!this.#on) return
    const { spots } = this
    this.#colliders.forEach((collider, i) => {
      this.#part.x = spots[i * 3]
      this.#part.y = spots[i * 3 + 1]
      this.#part.z = spots[i * 3 + 2]
      collider.setTranslationWrtParent(this.#part)
    })
    this.#spot.x = x
    this.#spot.y = y
    this.#spot.z = z
    this.#turn.y = Math.sin(yaw / 2)
    this.#turn.w = Math.cos(yaw / 2)
    if (this.#fresh) {
      this.#fresh = false
      this.#body.setTranslation(this.#spot, false)
      this.#body.setRotation(this.#turn, false)
      return
    }
    this.#body.setNextKinematicTranslation(this.#spot)
    this.#body.setNextKinematicRotation(this.#turn)
  }

  dispose() {
    this.#physics.world.removeRigidBody(this.#body)
  }
}
