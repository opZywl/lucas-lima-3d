import type { RigidBody } from '@dimforge/rapier3d-compat'
import { GROUPS } from '../physics/groups.ts'
import type { Physics } from '../physics/world.ts'
import type { Pose } from './pose.ts'
import { TRAIN, type CarKind } from './timetable.ts'

type Block = readonly [x: number, y: number, z: number, wide: number, tall: number, long: number]

const CABIN: readonly Block[] = [[0, 2.35, 0, 1.46, 1.72, 4.6]]
export const BLOCKS: Record<CarKind, readonly Block[]> = {
  engine: [[0, 2.15, -0.1, 1.42, 1.85, 3.95]],
  tender: [[0, 1.95, 0, 1.45, 1.55, 2.15]],
  wagon: [[0, 0.82, 0, 1.48, 0.28, 4.7], [-1.46, 1.26, 0, 0.06, 0.17, 4.45], [1.46, 1.26, 0, 0.06, 0.17, 4.45], [0, 1.6, -4.6, 1.2, 0.5, 0.08], [0, 1.6, 4.6, 1.2, 0.5, 0.08]],
  coach: CABIN,
  diner: CABIN,
  lounge: CABIN,
  last: [[0, 2.35, -0.85, 1.46, 1.72, 3.75], [0, 1.5, 3.75, 1.35, 0.6, 0.9]]
}

const NEAR = 46

export const turnOf = ({ yaw, pitch, roll }: { yaw: number; pitch: number; roll: number }, out: { x: number; y: number; z: number; w: number }) => {
  const c1 = Math.cos(pitch / 2)
  const c2 = Math.cos(yaw / 2)
  const c3 = Math.cos(roll / 2)
  const s1 = Math.sin(pitch / 2)
  const s2 = Math.sin(yaw / 2)
  const s3 = Math.sin(roll / 2)
  out.x = s1 * c2 * c3 + c1 * s2 * s3
  out.y = c1 * s2 * c3 - s1 * c2 * s3
  out.z = c1 * c2 * s3 - s1 * s2 * c3
  out.w = c1 * c2 * c3 + s1 * s2 * s3
  return out
}

export class Hull {
  open = false
  #physics: Physics
  #bodies: RigidBody[]
  #awake: boolean[] = TRAIN.map(() => false)
  #turn = { x: 0, y: 0, z: 0, w: 1 }

  constructor(physics: Physics) {
    this.#physics = physics
    const { R, world } = physics
    this.#bodies = TRAIN.map(({ kind }) => {
      const body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -300, 0))
      for (const [x, y, z, wide, tall, long] of BLOCKS[kind]) world.createCollider(R.ColliderDesc.cuboid(wide, tall, long).setTranslation(x, y, z).setFriction(0.25).setRestitution(0.1).setCollisionGroups(GROUPS.slender), body)
      body.setEnabled(false)
      return body
    })
  }

  get awake() {
    return this.#awake.some(Boolean)
  }

  move(poses: readonly Pose[]) {
    const { focus } = this.#physics
    for (let i = 0; i < poses.length; i++) {
      const pose = poses[i]
      const body = this.#bodies[i]
      const near = !this.open && Math.hypot(pose.x - focus.x, pose.z - focus.z) < NEAR
      if (!near) {
        if (this.#awake[i]) body.setEnabled(false)
        this.#awake[i] = false
        continue
      }
      turnOf(pose, this.#turn)
      if (this.#awake[i]) {
        body.setNextKinematicTranslation(pose)
        body.setNextKinematicRotation(this.#turn)
        continue
      }
      this.#awake[i] = true
      body.setEnabled(true)
      body.setTranslation(pose, true)
      body.setRotation(this.#turn, true)
    }
  }

  rest() {
    for (let i = 0; i < this.#bodies.length; i++) {
      if (this.#awake[i]) this.#bodies[i].setEnabled(false)
      this.#awake[i] = false
    }
  }

  dispose() {
    for (const body of this.#bodies) this.#physics.world.removeRigidBody(body)
  }
}
