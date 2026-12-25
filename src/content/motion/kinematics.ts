import type { RigidBody } from '@dimforge/rapier3d-compat'
import type { BodyData } from '../../biomes/data'
import { GROUPS } from '../../physics/groups'
import type { Physics } from '../../physics/world'
import { poseTurn } from './pose'
import type { Unit } from './units'

interface Puppet {
  unit: Unit
  body: RigidBody
  from: Float32Array
  to: Float32Array
  near: boolean
  fresh: boolean
}

const SPAN = 7
const NEAR = 70

const slerpish = (a: number, b: number, t: number, sign: number) => a * (1 - t) + b * sign * t

export class Kinematics {
  readonly #physics: Physics
  readonly #puppets: Puppet[] = []
  readonly #detach: () => void
  readonly #spot = { x: 0, y: 0, z: 0 }
  readonly #turn = { x: 0, y: 0, z: 0, w: 1 }
  #done = 0

  constructor(physics: Physics) {
    this.#physics = physics
    this.#detach = physics.attach({ before: () => this.#drive() })
  }

  get count() {
    return this.#puppets.length
  }

  add(unit: Unit, parts: BodyData['parts'], scale: number) {
    const { R, world } = this.#physics
    const { x, y, z } = unit.home
    const body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z))
    for (const part of parts) {
      const half = part.half ?? [0.3, 0.3, 0.3]
      const radius = (part.radius ?? 0.3) * scale
      const desc =
        part.shape === 'ball'
          ? R.ColliderDesc.ball(radius)
          : part.shape === 'cylinder'
            ? R.ColliderDesc.cylinder(((part.height ?? 1) / 2) * scale, radius)
            : part.shape === 'hull' && part.points
              ? (R.ColliderDesc.convexHull(new Float32Array(part.points.map((value) => value * scale))) ?? R.ColliderDesc.ball(radius))
              : R.ColliderDesc.cuboid(half[0] * scale, half[1] * scale, half[2] * scale)
      const at = part.at ?? [0, 0, 0]
      desc.setTranslation(at[0] * scale, at[1] * scale, at[2] * scale).setFriction(0.6).setCollisionGroups(GROUPS.static)
      if (part.quat) desc.setRotation({ x: part.quat[0], y: part.quat[1], z: part.quat[2], w: part.quat[3] })
      world.createCollider(desc, body)
    }
    this.#puppets.push({ unit, body, from: new Float32Array(SPAN), to: new Float32Array(SPAN), near: false, fresh: true })
  }

  follow() {
    this.#done = 0
    const { focus } = this.#physics
    for (const puppet of this.#puppets) {
      const { pose, shown } = puppet.unit
      const dx = pose[0] - focus.x
      const dz = pose[2] - focus.z
      const near = shown && dx * dx + dz * dz < NEAR * NEAR
      const { to, from } = puppet
      from.set(to)
      to[0] = pose[0]
      to[1] = pose[1]
      to[2] = pose[2]
      const turn = poseTurn(pose[3], pose[4], pose[5], this.#turn)
      to[3] = turn.x
      to[4] = turn.y
      to[5] = turn.z
      to[6] = turn.w
      const leap = Math.abs(from[0] - to[0]) + Math.abs(from[1] - to[1]) + Math.abs(from[2] - to[2]) > 1.5
      if (near && (!puppet.near || puppet.fresh || leap)) {
        from.set(to)
        this.#aim(puppet, 1)
        puppet.body.setTranslation(this.#spot, false)
        puppet.body.setRotation(this.#turn, false)
        puppet.fresh = false
      }
      puppet.near = near
    }
  }

  #aim({ from, to }: Puppet, t: number) {
    this.#spot.x = from[0] + (to[0] - from[0]) * t
    this.#spot.y = from[1] + (to[1] - from[1]) * t
    this.#spot.z = from[2] + (to[2] - from[2]) * t
    const sign = from[3] * to[3] + from[4] * to[4] + from[5] * to[5] + from[6] * to[6] < 0 ? -1 : 1
    const x = slerpish(from[3], to[3], t, sign)
    const y = slerpish(from[4], to[4], t, sign)
    const z = slerpish(from[5], to[5], t, sign)
    const w = slerpish(from[6], to[6], t, sign)
    const size = Math.sqrt(x * x + y * y + z * z + w * w) || 1
    this.#turn.x = x / size
    this.#turn.y = y / size
    this.#turn.z = z / size
    this.#turn.w = w / size
  }

  #drive() {
    this.#done = Math.min(1, this.#done + 1 / Math.max(1, this.#physics.steps))
    for (const puppet of this.#puppets) {
      if (!puppet.near) continue
      this.#aim(puppet, this.#done)
      puppet.body.setNextKinematicTranslation(this.#spot)
      puppet.body.setNextKinematicRotation(this.#turn)
    }
  }

  dispose() {
    this.#detach()
    for (const { body } of this.#puppets) this.#physics.world.removeRigidBody(body)
    this.#puppets.length = 0
  }
}
