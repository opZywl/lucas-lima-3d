import { readFileSync } from 'node:fs'
import { enrich } from '../src/people/extras.ts'
import { Homes } from '../src/people/mind/homes.ts'
import { Mind } from '../src/people/mind/mind.ts'
import { Person } from '../src/people/mind/person.ts'
import { Stream } from '../src/people/mind/stream.ts'
import { survey } from '../src/people/surroundings.ts'

const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const POSES = { sit_ground: 'sitGround', laptop: 'sit', lean: 'idle', sweep: 'idle' }
export const PLACES = ['caminhos', 'costa', 'lucas', 'natal', 'praia', 'serra']

export const packsOf = (ids = PLACES) => ids.map((id) => JSON.parse(file(`public/assets/biomes/${id}.json`)))
export const planOf = (packs) => ({ walks: packs.flatMap((pack) => pack.walks), spots: packs.flatMap((pack) => pack.spots.map((spot) => ({ ...spot, pose: POSES[spot.pose] ?? spot.pose }))) })
export const girths = () => {
  const table = JSON.parse(file('shared/vegetation.json')).species
  return (name) => (table[name]?.kind === 'tree' ? table[name].trunkRadius : 0)
}

const point = (x = 0, y = 0, z = 0) => ({ x, y, z, set(a, b, c) { this.x = a; this.y = b; this.z = c } })

export const flatland = (height = () => 0, { water = () => -Infinity, surface = () => 'stone' } = {}) => ({
  height,
  water,
  surface,
  normal: (x, z, out) => {
    const nx = height(x - 0.3, z) - height(x + 0.3, z)
    const nz = height(x, z - 0.3) - height(x, z + 0.3)
    const size = Math.hypot(nx, 0.6, nz)
    out.set(nx / size, 0.6 / size, nz / size)
    return out
  }
})

export const createTown = async ({ capacity = 60, ground, packs, ids = PLACES, plan, x = 0, z = 62, seed = 7, solids: blocks = [] } = {}) => {
  let island = null
  if (!ground) {
    const { createIsland } = await import('./fisica.island.ts')
    island = await createIsland({ regions: [] })
    ground = island.ground
    packs ??= packsOf(ids)
  }
  packs ??= []
  const { solids, fires } = await survey(ground, packs, packs.length ? girths() : () => 0)
  solids.add(blocks)
  const homes = new Homes(11)
  await homes.settle(plan ? { floor: (x, z) => solids.floor(x, z, ground.height(x, z) + 0.3), ...plan, fires: plan.fires ?? fires } : enrich({ ...planOf(packs), fires }, solids))
  const people = Array.from({ length: Math.min(capacity, homes.list.length) }, (_, i) => new Person(i, homes.list[i].look, homes.list[i].seed))
  const car = { position: point(), velocity: point(), forward: point(0, 0, -1) }
  const mind = new Mind(ground, solids, car, people, homes.scenes, seed)
  const stream = new Stream(homes.list, mind, (person, home) => person.actor.dress(home.look, home.seed))
  const nowhere = { sees: () => false }
  const put = (px, pz, yaw = 0) => {
    car.position.set(px, ground.height(px, pz) + 0.35, pz)
    car.forward.set(-Math.sin(yaw), 0, -Math.cos(yaw))
    car.velocity.set(0, 0, 0)
  }
  const drive = (speed, dt) => {
    car.velocity.set(car.forward.x * speed, 0, car.forward.z * speed)
    car.position.x += car.velocity.x * dt
    car.position.z += car.velocity.z * dt
    car.position.y = ground.height(car.position.x, car.position.z) + 0.35
  }
  put(x, z)
  const step = (dt, view = nowhere) => {
    stream.update(dt, car.position.x, car.position.z, view)
    mind.update(dt)
    for (const person of people) {
      if (person.mode === 'off') continue
      person.actor.scale = 1
      person.actor.update(dt, mind.floor)
    }
  }
  return { ground, solids, homes, people, mind, stream, car, put, drive, step, packs, fires }
}
