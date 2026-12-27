import type { Collider, RigidBody } from '@dimforge/rapier3d-compat'
import type { Solid } from '../draw/pack.ts'
import type { Puppet } from '../draw/puppet.ts'
import { GROUPS } from '../../physics/groups.ts'
import type { Physics } from '../../physics/world.ts'

interface Hull {
  puppet: Puppet
  body: RigidBody
  colliders: Collider[]
  from: Float32Array
  to: Float32Array
  near: boolean
  fresh: boolean
  solid: () => boolean
}

const SPAN = 7
const NEAR = 95

export function turned(yaw: number, pitch: number, roll: number) {
  const c1 = Math.cos(pitch / 2)
  const c2 = Math.cos(yaw / 2)
  const c3 = Math.cos(roll / 2)
  const s1 = Math.sin(pitch / 2)
  const s2 = Math.sin(yaw / 2)
  const s3 = Math.sin(roll / 2)
  return { x: s1 * c2 * c3 + c1 * s2 * s3, y: c1 * s2 * c3 - s1 * c2 * s3, z: c1 * c2 * s3 - s1 * s2 * c3, w: c1 * c2 * c3 + s1 * s2 * s3 }
}

export class Hulls {
  readonly #physics: Physics
  readonly #hulls: Hull[] = []
  readonly #detach: () => void
  readonly #spot = { x: 0, y: 0, z: 0 }
  readonly #turn = { x: 0, y: 0, z: 0, w: 1 }
  #done = 0

  constructor(physics: Physics) {
    this.#physics = physics
    this.#detach = physics.attach({ before: () => this.#drive() })
  }

  get count() {
    return this.#hulls.length
  }

  add(puppet: Puppet, solids: readonly Solid[], solid: () => boolean, friction = 0.35) {
    const { R, world } = this.#physics
    const body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(puppet.x, -200, puppet.z))
    const colliders: Collider[] = []
    for (const part of solids) {
      const desc = part.points ? R.ColliderDesc.convexHull(new Float32Array(part.points)) : R.ColliderDesc.cuboid(part.half![0], part.half![1], part.half![2])
      if (!desc) continue
      if (part.at) desc.setTranslation(part.at[0], part.at[1], part.at[2])
      if (part.turn) desc.setRotation(turned(part.turn[0], part.turn[1], part.turn[2]))
      desc.setFriction(friction).setCollisionGroups(GROUPS.static)
      colliders.push(world.createCollider(desc, body))
    }
    body.setEnabled(false)
    this.#hulls.push({ puppet, body, colliders, from: new Float32Array(SPAN), to: new Float32Array(SPAN), near: false, fresh: true, solid })
  }

  follow() {
    this.#done = 0
    const { focus } = this.#physics
    for (const hull of this.#hulls) {
      const { puppet, from, to } = hull
      const near = hull.solid() && Math.hypot(puppet.x - focus.x, puppet.z - focus.z) < NEAR
      if (near !== hull.near) {
        hull.near = near
        hull.fresh = true
        hull.body.setEnabled(near)
      }
      if (!near) continue
      puppet.aim()
      from.set(to)
      to[0] = puppet.x
      to[1] = puppet.y
      to[2] = puppet.z
      to[3] = puppet.q0
      to[4] = puppet.q1
      to[5] = puppet.q2
      to[6] = puppet.q3
      if (hull.fresh || Math.abs(from[0] - to[0]) + Math.abs(from[1] - to[1]) + Math.abs(from[2] - to[2]) > 2.5) {
        from.set(to)
        this.#aim(hull, 1)
        hull.body.setTranslation(this.#spot, false)
        hull.body.setRotation(this.#turn, false)
        hull.fresh = false
      }
    }
  }

  #aim({ from, to }: Hull, t: number) {
    const spot = this.#spot
    const turn = this.#turn
    spot.x = from[0] + (to[0] - from[0]) * t
    spot.y = from[1] + (to[1] - from[1]) * t
    spot.z = from[2] + (to[2] - from[2]) * t
    const sign = from[3] * to[3] + from[4] * to[4] + from[5] * to[5] + from[6] * to[6] < 0 ? -1 : 1
    const x = from[3] * (1 - t) + to[3] * sign * t
    const y = from[4] * (1 - t) + to[4] * sign * t
    const z = from[5] * (1 - t) + to[5] * sign * t
    const w = from[6] * (1 - t) + to[6] * sign * t
    const size = Math.sqrt(x * x + y * y + z * z + w * w) || 1
    turn.x = x / size
    turn.y = y / size
    turn.z = z / size
    turn.w = w / size
  }

  #drive() {
    this.#done = Math.min(1, this.#done + 1 / Math.max(1, this.#physics.steps))
    for (const hull of this.#hulls) {
      if (!hull.near) continue
      this.#aim(hull, this.#done)
      hull.body.setNextKinematicTranslation(this.#spot)
      hull.body.setNextKinematicRotation(this.#turn)
    }
  }

  dispose() {
    this.#detach()
    for (const { body } of this.#hulls) this.#physics.world.removeRigidBody(body)
    this.#hulls.length = 0
  }
}
