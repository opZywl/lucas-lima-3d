import type { World } from '../src/world/world.ts'

const world = () => (window as any).__world as World
const round = (value: number, digits = 2) => +value.toFixed(digits)

export const PLACES: Record<string, [number, number, number]> = {
  plaza: [0, 62, 0],
  natal: [0, -282, 0],
  praia: [20, 276, 180],
  serra: [-282, 8, 90],
  road: [120, 120, 0]
}

export async function cost(names = Object.keys(PLACES), seconds = 3) {
  const w = world()
  const { physics, vehicle, input, engine } = w
  const { world: sim } = physics
  const pipeline = sim.physicsPipeline as any
  const broad = sim.broadPhase as any
  const own = { update: physics.update, step: pipeline.step, cast: broad.castRayAndGetNormal, input: input.update }
  const spent = { update: 0, step: 0, steps: 0, cast: 0, casts: 0, frames: 0, awake: 0, worst: 0 }
  physics.update = function (dt: number) {
    const t = performance.now()
    own.update.call(physics, dt)
    const took = performance.now() - t
    spent.update += took
    spent.worst = Math.max(spent.worst, took)
    spent.frames++
    spent.awake = Math.max(spent.awake, physics.dynamics.awake)
  }
  pipeline.step = function (...args: unknown[]) {
    const t = performance.now()
    own.step.apply(pipeline, args)
    spent.step += performance.now() - t
    spent.steps++
  }
  broad.castRayAndGetNormal = function (...args: unknown[]) {
    const t = performance.now()
    const hit = own.cast.apply(broad, args)
    spent.cast += performance.now() - t
    spent.casts++
    return hit
  }
  const out: Record<string, unknown> = { bodies: sim.bodies.len(), colliders: sim.colliders.len() }
  for (const name of names) {
    const [x, z, yaw] = PLACES[name]
    vehicle.respawn({ x, z, yaw: (yaw * Math.PI) / 180 })
    engine.climate.settle(x, z)
    w.rig.snap(engine.ctx.car)
    await new Promise((done) => setTimeout(done, 700))
    for (const key in spent) spent[key as keyof typeof spent] = 0
    const start = performance.now()
    input.update = () => Object.assign(input, { throttle: 1, brake: 0, steer: Math.sin((performance.now() - start) / 600) * 0.8, handbrake: 0, boost: false, hop: 0, lookX: 0, lookY: 0, zoom: 1 })
    await new Promise((done) => setTimeout(done, seconds * 1000))
    const n = spent.frames || 1
    out[name] = { fps: round((n / (performance.now() - start)) * 1000, 0), ms: round(spent.update / n), worst: round(spent.worst, 1), step: round(spent.step / n), steps: round(spent.steps / n, 1), casts: round(spent.casts / n, 0), cast: round(spent.cast / n), awake: spent.awake }
  }
  physics.update = own.update
  pipeline.step = own.step
  broad.castRayAndGetNormal = own.cast
  input.update = own.input
  return out
}

export async function awake(name: string, seconds = 2, go = false) {
  const w = world()
  const { physics, vehicle, input, engine } = w
  const own = input.update
  const [x, z, yaw] = PLACES[name]
  vehicle.respawn({ x, z, yaw: (yaw * Math.PI) / 180 })
  engine.climate.settle(x, z)
  w.rig.snap(engine.ctx.car)
  if (go) input.update = () => Object.assign(input, { throttle: 1, brake: 0, steer: 0, handbrake: 0, boost: false, hop: 0, lookX: 0, lookY: 0, zoom: 1 })
  await new Promise((done) => setTimeout(done, seconds * 1000))
  input.update = own
  const { dynamics } = physics
  const groups: Record<string, { count: number; speed: number; at: string; wet: number }> = {}
  dynamics.bodies.forEach((body, i) => {
    if (!body.isEnabled() || body.isSleeping()) return
    const v = body.linvel()
    const s = body.angvel()
    const p = body.translation()
    const key = dynamics.ids[i].replace(/[0-9]+/g, '#')
    const group = (groups[key] ??= { count: 0, speed: 0, at: [p.x, p.y, p.z].map((n) => n.toFixed(0)).join(','), wet: 0 })
    group.count++
    if (engine.ctx.ground.water(p.x, p.z) > p.y - 0.3) group.wet++
    group.speed = Math.max(group.speed, Math.hypot(v.x, v.y, v.z) + Math.hypot(s.x, s.y, s.z))
  })
  for (const key in groups) groups[key].speed = round(groups[key].speed)
  return groups
}

export function near(x: number, z: number, radius = 12) {
  const { physics } = world()
  const { dynamics, world: sim } = physics
  const loose = dynamics.bodies.flatMap((body, i) => {
    const p = body.translation()
    return Math.hypot(p.x - x, p.z - z) < radius ? [`${dynamics.ids[i]} ${[p.x, p.y, p.z].map((n) => n.toFixed(1))} ${body.isEnabled() ? (body.isSleeping() ? 'asleep' : 'awake') : 'off'} ${body.mass().toFixed(0)}kg`] : []
  })
  let fixed = 0
  sim.colliders.forEach((collider) => {
    const p = collider.translation()
    if (!collider.parent()?.isDynamic() && Math.hypot(p.x - x, p.z - z) < radius) fixed++
  })
  return { loose, fixed }
}
