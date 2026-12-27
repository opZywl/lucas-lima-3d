import { spanOf } from './fisica.haunted.mjs'
import { createIsland, REGIONS } from './fisica.island.ts'
import { sourceOf } from './fisica.source.mjs'
import { createWitness } from './fisica.witness.mjs'

const flag = (name, or) => {
  const at = process.argv.indexOf(`--${name}`)
  return at < 0 ? or : process.argv[at + 1]
}
const PITCH = Number(flag('pitch', 18))
const TIME = Number(flag('time', 2.4))
const GAP = Number(flag('gap', 0.6))
const [part, parts] = flag('part', '0/1').split('/').map(Number)
const STEP = 1 / 60
const { physics, vehicle, state, ground } = await createIsland()
const { world } = physics
const witness = createWitness(REGIONS, ground)
const own = new Set()
world.colliders.forEach((collider) => collider.parent()?.handle === vehicle.body.handle && own.add(collider.handle))
const flat = (x, z) => Math.max(...[[4, 0], [-4, 0], [0, 4], [0, -4]].map(([a, b]) => Math.abs(ground.height(x + a, z + b) - ground.height(x, z)))) < 1.7
const dry = (x, z) => ground.height(x, z) > 0.9 && ground.water(x, z) < ground.height(x, z)
const seat = [0, 1, 2, 3].map(() => ({ x: 0, y: 0, z: 0 }))
const free = (x, z) => {
  const y = ground.height(x, z)
  return seat.every((_, i) => !physics.raycast({ x, y: y + 1.1, z }, { x: Math.cos((i * Math.PI) / 2), y: 0, z: Math.sin((i * Math.PI) / 2) }, 3.2, 'solid')) && !physics.raycast({ x, y: y + 9, z }, { x: 0, y: -1, z: 0 }, 7.6, 'solid')
}
let seed = 7
const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647)
const born = performance.now()
const found = new Map()
let [rides, knocks, turn] = [0, 0, 0]
for (let gx = -500; gx <= 500; gx += PITCH)
  for (let gz = -500; gz <= 500; gz += PITCH) {
    const [x, z, yaw] = [gx + random() * PITCH, gz + random() * PITCH, random() * Math.PI * 2]
    if (turn++ % parts !== part || !dry(x, z) || !flat(x, z) || !free(x, z)) continue
    rides++
    vehicle.respawn({ x, y: ground.height(x, z) + 0.4, z, yaw, speed: 11 })
    const met = new Set()
    for (let t = 0; t < TIME; t += STEP) {
      vehicle.setInput({ throttle: 0.8, brake: 0, steer: Math.sin(t * 2 + yaw) * 0.25, handbrake: 0, boost: false })
      physics.update(STEP)
      for (const handle of own) {
        const mine = world.getCollider(handle)
        world.contactPairsWith(mine, (other) => {
          if (met.has(other.handle) || other.shapeType() === 7 || (other.parent() && !other.parent().isFixed())) return
          world.contactPair(mine, other, (manifold) => {
            const normal = manifold.normal()
            if (Math.abs(normal.y) > 0.5 || met.has(other.handle)) return
            for (let i = 0; i < manifold.numSolverContacts(); i++) {
              const p = manifold.solverContactPoint(i)
              if (!p || met.has(other.handle)) continue
              met.add(other.handle)
              knocks++
              const gap = witness.nearest(p.x, p.y, p.z, ground.height(p.x, p.z) + 0.2, GAP)
              const old = found.get(other.handle)
              if (gap > GAP && (!old || old.gap < gap)) found.set(other.handle, { gap, x: p.x, y: p.y, z: p.z, speed: state.speed, from: sourceOf(other.translation(), spanOf(physics.R, other)) })
            }
          })
        })
      }
    }
  }
const list = [...found.values()].sort((a, b) => b.gap - a.gap)
for (const { gap, x, y, z, speed, from } of list.slice(0, 40)) console.log(`${gap.toFixed(2)} m from anything drawn at ${x.toFixed(1)} ${y.toFixed(1)} ${z.toFixed(1)}, ${from}, ${speed.toFixed(0)} m/s`)
console.log(`${rides} blind rides, ${knocks} knocks against still things, ${list.length} of them more than ${GAP} m from anything drawn, ${((performance.now() - born) / 1000).toFixed(0)} s`)
