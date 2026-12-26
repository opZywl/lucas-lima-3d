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

const PARTS: [string, string[]][] = [
  ['walkers', ['drive']],
  ['dynamics', ['scan', 'prepare', 'float', 'lull', 'finish', 'patrol', 'interpolate', 'sync']],
  ['impacts', ['collect', 'flush']],
  ['scope', ['follow']]
]

const clockParts = (physics: any, vehicle: any) => {
  const spent: Record<string, number> = {}
  const undo: (() => void)[] = []
  const wrap = (owner: any, name: string, label: string) => {
    const own = owner[name]
    if (typeof own !== 'function') return
    const mine = Object.prototype.hasOwnProperty.call(owner, name)
    spent[label] = 0
    owner[name] = function (...args: unknown[]) {
      const t = performance.now()
      const out = own.apply(owner, args)
      spent[label] += performance.now() - t
      return out
    }
    undo.push(() => (mine ? (owner[name] = own) : delete owner[name]))
  }
  for (const [part, names] of PARTS) for (const name of names) wrap(physics[part], name, `${part}.${name}`)
  for (const name of ['before', 'after', 'frame']) wrap(vehicle, name, `car.${name}`)
  return { spent, undo: () => undo.forEach((back) => back()) }
}

export async function parts(name = 'plaza', seconds = 3) {
  const w = world()
  const { physics, vehicle, input, engine } = w
  const [x, z, yaw] = PLACES[name]
  vehicle.respawn({ x, z, yaw: (yaw * Math.PI) / 180 })
  engine.climate.settle(x, z)
  w.rig.snap(engine.ctx.car)
  const { spent, undo } = clockParts(physics, vehicle)
  const own = { input: input.update, update: physics.update }
  const start = performance.now()
  let frames = 0
  let total = 0
  physics.update = function (dt: number) {
    const t = performance.now()
    own.update.call(physics, dt)
    total += performance.now() - t
    frames++
  }
  input.update = () => Object.assign(input, { throttle: 1, brake: 0, steer: Math.sin((performance.now() - start) / 600) * 0.8, handbrake: 0, boost: false, hop: 0, lookX: 0, lookY: 0, zoom: 1 })
  await new Promise((done) => setTimeout(done, seconds * 1000))
  input.update = own.input
  physics.update = own.update
  undo()
  return { frames, total: round(total / frames), people: physics.walkers.count, ...Object.fromEntries(Object.entries(spent).map(([key, value]) => [key, round(value / frames, 3)]).sort((a: any, b: any) => b[1] - a[1])) }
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

export async function why(name: string, seconds = 1.5, match = /./, from = 0) {
  const w = world()
  const { physics, vehicle, engine } = w
  const { dynamics, world: sim } = physics
  const [x, z, yaw] = PLACES[name]
  const seen = new Map<number, string>()
  const start = performance.now()
  const own = physics.update
  const owner = new Map<number, string>()
  dynamics.bodies.forEach((body, i) => {
    for (let k = 0; k < body.numColliders(); k++) owner.set(body.collider(k).handle, dynamics.ids[i])
  })
  physics.update = function (dt: number) {
    own.call(physics, dt)
    dynamics.bodies.forEach((body, i) => {
      if (performance.now() - start < from * 1000 || seen.has(i) || !match.test(dynamics.ids[i]) || !body.isEnabled() || body.isSleeping()) return
      const with_: string[] = []
      for (let k = 0; k < body.numColliders(); k++)
        sim.contactPairsWith(body.collider(k), (other) => {
          const p = other.translation()
          with_.push(owner.get(other.handle) ?? `${other.parent() ? 'body' : 'fixed'} shape ${other.shape.type} at ${[p.x, p.y, p.z].map((n) => n.toFixed(1))} groups ${(other.collisionGroups() >>> 16).toString(16)}`)
        })
      const p = body.translation()
      const v = body.linvel()
      seen.set(i, `${((performance.now() - start) / 1000).toFixed(2)}s ${dynamics.ids[i]} at ${[p.x, p.y, p.z].map((n) => n.toFixed(1))} v ${Math.hypot(v.x, v.y, v.z).toFixed(2)}: ${with_.slice(0, 8).join(' | ')}`)
    })
  }
  vehicle.respawn({ x, z, yaw: (yaw * Math.PI) / 180 })
  engine.climate.settle(x, z)
  w.rig.snap(engine.ctx.car)
  await new Promise((done) => setTimeout(done, seconds * 1000))
  physics.update = own
  return [...seen.values()]
}

export async function rouse(name: string, frames = 24) {
  const w = world()
  const { physics, vehicle, engine } = w
  const { dynamics } = physics
  const [x, z, yaw] = PLACES[name]
  const own = physics.update
  const counts: string[] = []
  const tell = () => {
    let awake = 0
    let on = 0
    let fast = 0
    dynamics.bodies.forEach((body) => {
      if (!body.isEnabled()) return
      on++
      if (body.isSleeping()) return
      awake++
      const v = body.linvel()
      fast = Math.max(fast, Math.hypot(v.x, v.y, v.z))
    })
    return `${awake}/${on}/${fast.toFixed(1)}`
  }
  physics.update = function (dt: number) {
    own.call(physics, dt)
    if (counts.length < frames) counts.push(`${tell()}(${physics.steps})`)
  }
  const before = tell()
  vehicle.respawn({ x, z, yaw: (yaw * Math.PI) / 180 })
  engine.climate.settle(x, z)
  w.rig.snap(engine.ctx.car)
  const placed = tell()
  while (counts.length < frames) await new Promise((done) => setTimeout(done, 30))
  await new Promise((done) => setTimeout(done, 1500))
  physics.update = own
  return { before, placed, counts: counts.join(' '), end: tell() }
}

export async function callers(name = 'plaza', seconds = 1) {
  const w = world()
  const { physics, vehicle, engine } = w
  const [x, z, yaw] = PLACES[name]
  vehicle.respawn({ x, z, yaw: (yaw * Math.PI) / 180 })
  engine.climate.settle(x, z)
  w.rig.snap(engine.ctx.car)
  await new Promise((done) => setTimeout(done, 600))
  const broad = physics.world.broadPhase as any
  const own = broad.castRayAndGetNormal
  const seen = new Map<string, number>()
  let frames = 0
  const update = physics.update
  physics.update = function (dt: number) {
    frames++
    update.call(physics, dt)
  }
  broad.castRayAndGetNormal = function (...args: unknown[]) {
    const line = (new Error().stack ?? '').split('\n').slice(4, 7).map((text) => text.replace(/^.*\/src\//, '').replace(/\?.*?:(\d+):\d+\)?$/, ':$1').trim())
    const key = line.join(' < ')
    seen.set(key, (seen.get(key) ?? 0) + 1)
    return own.apply(broad, args)
  }
  await new Promise((done) => setTimeout(done, seconds * 1000))
  broad.castRayAndGetNormal = own
  physics.update = update
  return { frames, casts: [...seen].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([key, count]) => `${round(count / frames, 1)} ${key}`) }
}

export async function crowd(match = /lata|barril|caixa/, speed = 15) {
  const w = world() as any
  const { physics, vehicle, engine } = w
  const { dynamics, walkers } = physics
  vehicle.respawn({ x: 0, z: 62, yaw: 0 })
  engine.climate.settle(0, 62)
  await new Promise((done) => setTimeout(done, 1500))
  const quiet = { solid: walkers.solid, awake: dynamics.awake }
  const people = w.people.bodies() as { x: number; y: number; z: number }[]
  const { x: cx, z: cz } = engine.ctx.car.position
  const near = [...people.keys()].filter((i) => Math.hypot(people[i].x - cx, people[i].z - cz) < 40).sort((a, b) => Math.hypot(people[a].x - cx, people[a].z - cz) - Math.hypot(people[b].x - cx, people[b].z - cz))
  const told: unknown[] = []
  const at = new Map<number, number[]>()
  const things = dynamics.ids.flatMap((id: string, i: number) => (match.test(id) && dynamics.masses[i] < 60 ? [i] : [])).slice(0, 4)
  for (const [k, index] of (things as number[]).entries()) {
    const who = near[k * 2]
    if (who === undefined) break
    const person = people[who]
    const body = dynamics.bodies[index]
    at.set(index, [person.x, person.z])
    body.setTranslation({ x: person.x + 5, y: engine.ctx.ground.height(person.x + 5, person.z) + 0.3, z: person.z }, true)
    body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true)
    physics.kick(index, -dynamics.masses[index] * speed, 0, 0)
    let least = 9
    let most = 0
    const start = performance.now()
    while (performance.now() - start < 1400) {
      await new Promise((done) => requestAnimationFrame(done))
      const p = body.translation()
      least = Math.min(least, Math.hypot(p.x - person.x, p.z - person.z))
      most = Math.max(most, walkers.solid)
    }
    const p = body.translation()
    told.push({ thing: dynamics.ids[index], kg: round(dynamics.masses[index], 0), closest: round(least), rests: round(p.x - person.x, 1), solid: most })
  }
  return { quiet, near: near.length, told }
}
