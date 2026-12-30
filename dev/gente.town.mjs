import { readFileSync } from 'node:fs'
import { furnish } from '../src/people/places/index.ts'
import { Homes } from '../src/people/mind/homes.ts'
import { Mind } from '../src/people/mind/mind.ts'
import { Person } from '../src/people/mind/person.ts'
import { Stream } from '../src/people/mind/stream.ts'
import { girthOf, survey } from '../src/people/surroundings.ts'

const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const POSES = { sit_ground: 'sitGround', laptop: 'sit', lean: 'idle', sweep: 'idle' }
export const PLACES = ['caminhos', 'costa', 'lucas', 'natal', 'praia', 'serra']

export const packsOf = (ids = PLACES) => ids.map((id) => JSON.parse(file(`public/assets/biomes/${id}.json`)))
export const planOf = (packs) => ({ walks: packs.flatMap((pack) => pack.walks), spots: packs.flatMap((pack) => pack.spots.map((spot) => ({ ...spot, pose: POSES[spot.pose] ?? spot.pose }))) })
export const girths = () => girthOf(JSON.parse(file('shared/vegetation.json')).species)

const bombs = JSON.parse(file('shared/blast.json')).seats.map((seat) => [seat[1], seat[3]])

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

export const createTown = async ({ capacity = 60, ground, packs, ids = PLACES, plan, x = 0, z = 62, seed = 7, chairs = true, solids: blocks = [], heaps: seats = bombs, state, things } = {}) => {
  let island = null
  if (!ground) {
    const { createIsland } = await import('./fisica.island.ts')
    island = await createIsland({ regions: [] })
    ground = island.ground
    packs ??= packsOf(ids)
  }
  packs ??= []
  const { solids, fires, heaps } = await survey(ground, packs, packs.length ? girths() : () => null, () => null, packs.length ? seats : [])
  solids.add(blocks)
  const homes = new Homes(11)
  await homes.settle(plan ? { floor: (x, z) => solids.floor(x, z, ground.height(x, z) + 0.3), ...plan, fires: plan.fires ?? fires } : await furnish({ ...planOf(packs), fires }, packs, solids, { chairs, bombs }))
  const people = Array.from({ length: Math.min(capacity, homes.list.length) }, (_, i) => new Person(i, homes.list[i].look, homes.list[i].seed))
  const car = state ?? { position: point(), velocity: point(), forward: point(0, 0, -1) }
  const mind = new Mind(ground, solids, car, people, homes.scenes, seed, homes.list)
  if (things) mind.seat(homes.list, things, heaps)
  const stream = new Stream(homes.list, mind, (person, home) => person.actor.dress(home.look, home.seed))
  const nowhere = { x: 0, z: 0, toX: 0, toZ: 0, sees: () => false }
  const put = (px, pz, yaw = 0) => {
    car.position.set(px, ground.height(px, pz), pz)
    car.forward.set(-Math.sin(yaw), 0, -Math.cos(yaw))
    car.velocity.set(0, 0, 0)
  }
  const drive = (speed, dt) => {
    car.velocity.set(car.forward.x * speed, 0, car.forward.z * speed)
    car.position.x += car.velocity.x * dt
    car.position.z += car.velocity.z * dt
    car.position.y = ground.height(car.position.x, car.position.z)
  }
  if (!state) put(x, z)
  const step = (dt, view = nowhere) => {
    if (view === nowhere) {
      view.x = car.position.x
      view.z = car.position.z
    }
    stream.update(dt, view)
    mind.update(dt)
    for (const person of people) {
      if (person.mode === 'off') continue
      person.actor.scale = 1
      person.actor.update(dt, mind.floor)
    }
  }
  return { ground, solids, homes, people, mind, stream, car, put, drive, step, packs, fires, heaps }
}
