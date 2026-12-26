import type { RigidBody } from '@dimforge/rapier3d-compat'
import { CENTRE, INERTIA, MASS, SEATS } from './car.ts'
import { GROUPS } from './groups.ts'
import type { Physics } from './world.ts'

const LOWER = { x: 0.9, bottom: 0.49, top: 1.11, z: 2.075, cutX: 0.2, cutZ: 0.3, lift: 0.1 }

const CABIN = { x: 0.775, y: 0.31, z: 1.3, height: 1.42, back: 0.48 }

const BELLY = { x: 0.78, low: 0.52, high: 1.05, flat: 1.15, nose: 1.95, roof: CABIN.height + CABIN.y }

const BOUNCE = 0.36
const LISTEN = 30
const FORESEE = 1

const bellyHull = () => {
  const { x, low, high, flat, nose, roof } = BELLY
  const points: number[] = []
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) points.push(sx * x, low, sz * flat, sx * x, high, sz * nose, sx * x * 0.95, roof, CABIN.back + sz * (CABIN.z - 0.05))
  return new Float32Array(points)
}

const lowerHull = () => {
  const { x, bottom, top, z, cutX, cutZ, lift } = LOWER
  const points: number[] = []
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      points.push(sx * x, top, sz * (z - cutZ), sx * (x - cutX), top, sz * z)
      points.push(sx * x, bottom, sz * (z - cutZ - 0.1), sx * x, bottom + lift, sz * (z - cutZ), sx * (x - cutX), bottom + lift, sz * z)
    }
  return new Float32Array(points)
}

export const createChassis = (physics: Physics): { body: RigidBody; colliders: number[] } => {
  const { R, world } = physics
  const body = world.createRigidBody(
    R.RigidBodyDesc.dynamic().setAdditionalMassProperties(MASS, CENTRE, INERTIA, { x: 0, y: 0, z: 0, w: 1 }).setGravityScale(0).setCcdEnabled(true).setSoftCcdPrediction(FORESEE).setAdditionalSolverIterations(2)
  )
  const lower = R.ColliderDesc.convexHull(lowerHull())
  const belly = R.ColliderDesc.convexHull(bellyHull())
  if (!lower || !belly) throw new Error('chassis hull failed')
  const shells = [
    lower.setCollisionGroups(GROUPS.car).setRestitution(BOUNCE),
    belly.setCollisionGroups(GROUPS.belly).setRestitution(0.12),
    R.ColliderDesc.cuboid(CABIN.x, CABIN.y, CABIN.z).setTranslation(0, CABIN.height, CABIN.back).setCollisionGroups(GROUPS.car).setRestitution(BOUNCE),
    R.ColliderDesc.cuboid(0.86, 0.2, 1.98).setTranslation(0, 0.31, 0).setCollisionGroups(GROUPS.skirt).setRestitution(BOUNCE),
    ...SEATS.map((seat) => R.ColliderDesc.cuboid(0.1, 0.12, 0.3).setTranslation(seat.x, 0.56, seat.z).setCollisionGroups(GROUPS.wheel).setRestitution(0.1))
  ]
  const colliders = shells.map((desc) =>
    world.createCollider(
      desc
        .setDensity(0)
        .setFriction(0.2)
        .setFrictionCombineRule(R.CoefficientCombineRule.Min)
        .setRestitutionCombineRule(R.CoefficientCombineRule.Max)
        .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS)
        .setContactForceEventThreshold(MASS * LISTEN),
      body
    ).handle
  )
  physics.claim(colliders)
  return { body, colliders }
}
