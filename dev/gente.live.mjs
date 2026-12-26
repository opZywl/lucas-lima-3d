import { createRig } from './fisica.rig.ts'
import { createTown } from './gente.town.mjs'

export const CRATES = {
  crate: { mass: 24, impact: 'wood', parts: [{ shape: 'box', half: [0.5, 0.5, 0.5], at: [0, 0.5, 0] }] },
  bench: { mass: 45, impact: 'wood', parts: [{ shape: 'box', half: [0.9, 0.22, 0.25], at: [0, 0.22, 0] }, { shape: 'box', half: [0.9, 0.3, 0.05], at: [0, 0.74, 0.22] }] },
  barrel: { mass: 26, impact: 'metal', parts: [{ shape: 'cylinder', radius: 0.35, height: 1, at: [0, 0.5, 0] }] },
  bucket: { mass: 3, impact: 'metal', parts: [{ shape: 'cylinder', radius: 0.2, height: 0.36, at: [0, 0.18, 0] }] },
  letter: { mass: 72, impact: 'wood', parts: [{ shape: 'box', half: [1.25, 1.6, 0.5], at: [0, 1.6, 0] }] }
}

export const createLive = async ({ plan, loose = [], car = [0, 40, 0], seed = 7, solids = [], size = 160, ...more }) => {
  const rig = await createRig({ size, cell: 4 })
  const { physics, vehicle, state } = rig
  const rows = loose.map(([proto, x, z, yaw = 0, y = 0]) => ({ proto, at: [x, rig.ground.height(x, z) + y, z], yaw, scale: 1, tint: 1 }))
  const bodies = CRATES
  const handles = physics.addDynamics(rows.map((row, i) => ({ id: `test/${row.proto}/0_0/${i}`, mass: bodies[row.proto].mass, impact: bodies[row.proto].impact, at: row.at, yaw: row.yaw, parts: bodies[row.proto].parts, sleeping: true })))
  if (solids.length) physics.addStatics(solids.map((one) => ({ surface: 'stone', ...one })))
  const [cx, cz, yaw] = car
  vehicle.respawn({ x: cx, z: cz, yaw, y: rig.ground.height(cx, cz) + 0.5 })
  physics.update(1 / 60)
  const pack = { id: 'test', colliders: [], points: [], plants: {}, walks: [], spots: [], loose: rows, bodies }
  const town = await createTown({ ground: rig.ground, packs: [pack], plan: { walks: [], spots: [], ...plan }, solids, heaps: [], state, things: physics.dynamics, seed, x: cx, z: cz, ...more })
  physics.addWalkers(town.people.length)
  const step = (dt, input) => {
    if (input) vehicle.setInput({ throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false, ...input })
    physics.update(dt)
    town.step(dt)
    town.people.forEach(({ body }, i) => physics.setWalker(i, body.x, body.y, body.z))
  }
  const v = { x: 0, y: 0, z: 0 }
  const throwAt = (i, x, y, z, vx, vy, vz, spin = 0) => {
    const body = physics.dynamics.bodies[handles[i]]
    body.setTranslation({ x, y, z }, true)
    body.setLinvel({ x: vx / 2.4, y: vy / 2.4, z: vz / 2.4 }, true)
    body.setAngvel({ x: spin, y: spin * 0.4, z: 0 }, true)
    return v
  }
  return { ...town, rig, physics, vehicle, handles, throwAt, live: step }
}
