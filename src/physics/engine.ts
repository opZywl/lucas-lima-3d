import RAPIER from '@dimforge/rapier3d-compat'
import type { EventQueue, World } from '@dimforge/rapier3d-compat'

let loading: Promise<typeof RAPIER> | undefined

export const loadRapier = () => (loading ??= RAPIER.init().then(() => RAPIER))

export const stepWorld = (world: World, queue: EventQueue) =>
  world.physicsPipeline.step(
    world.gravity,
    world.integrationParameters,
    world.islands,
    world.broadPhase,
    world.narrowPhase,
    world.bodies,
    world.colliders,
    world.softBodies,
    world.impulseJoints,
    world.multibodyJoints,
    world.ccdSolver,
    queue
  )
