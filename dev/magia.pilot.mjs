import { readFileSync } from 'node:fs'
import { createIsland, layout } from './fisica.island.ts'
import { Charm } from '../src/spells/rules/charm.ts'
import { Footing } from '../src/spells/rules/footing.ts'

export const STEP = 1 / 60
export const idle = { throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false, hop: 0 }
export const dice = (seed) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296

const inside = ([x, , z]) => x > 134 && x < 368 && z > -216 && z < 206

export async function openPilot() {
  const island = await createIsland()
  const { physics, vehicle, state, events } = island
  const wands = ['mistico', 'vesper', 'arcano'].flatMap((pack) => JSON.parse(readFileSync(`public/assets/biomes/${pack}.json`)).points.filter(({ name, spell }) => name === 'wand' && spell !== 'storm'))
  const lanes = ['east', 'castle', 'row', 'haven', 'shore', 'grove'].map((name) => layout.roads[name]).filter(Boolean)
  const news = { wreck: 0, respawn: 0, crash: 0 }
  for (const name of Object.keys(news)) events.on(name, () => news[name]++)

  const startOf = (random) => {
    if (random() < 0.45) {
      const [x, y, z] = wands[Math.floor(random() * wands.length)].at
      const a = random() * Math.PI * 2
      return { x: x + Math.cos(a) * 4.5, y: y - 0.55, z: z + Math.sin(a) * 4.5, yaw: random() * Math.PI * 2, speed: random() * 8 }
    }
    for (;;) {
      const { points } = lanes[Math.floor(random() * lanes.length)]
      const i = 2 + Math.floor(random() * (points.length - 4))
      if (!inside(points[i])) continue
      const [x, y, z] = points[i]
      const [ax, , az] = points[i - 1]
      return { x, y, z, yaw: Math.atan2(ax - x, az - z) + (random() < 0.5 ? Math.PI : 0) + (random() - 0.5) * 0.6, speed: random() * 25 }
    }
  }

  const drive = (input, seconds, charm = null) => {
    for (let t = 0; t < seconds - 1e-6; t += STEP) {
      vehicle.setInput(input)
      charm?.steer(vehicle.input)
      physics.update(STEP)
    }
  }

  const upright = () => 1 - 2 * (state.quaternion.x ** 2 + state.quaternion.z ** 2)
  const touching = () => vehicle.wheels.filter(({ contact }) => contact).length

  const leaves = (seconds = 2.4) => {
    const { x, z } = state.position
    for (const [throttle, brake, steer] of [[1, 0, 0], [0, 1, 0], [1, 0, 1], [0, 1, -1], [1, 0, -1], [0, 1, 1]]) {
      drive({ ...idle, throttle, brake, steer }, seconds)
      if (Math.hypot(state.position.x - x, state.position.z - z) > 6) return true
    }
    return false
  }

  const run = (id, random, tell = null) => {
    const spot = startOf(random)
    vehicle.respawn(spot)
    drive({ ...idle, throttle: spot.speed > 2 ? 0.5 : 0 }, 0.67)
    const from = `(${spot.x.toFixed(1)}, ${spot.z.toFixed(1)})`
    if (vehicle.wrecked) return { from, bad: null, skipped: true }
    for (const name of Object.keys(news)) news[name] = 0
    let homes = 0
    const charm = new Charm(vehicle, { fetched: () => homes++ })
    charm.cast(id)
    let [steer, throttle, hop, t, top] = [0, 1, 0, 0, 0]
    const floor = state.position.y
    while ((charm.id || charm.watching || vehicle.ride) && t < 60) {
      if (random() < STEP * 1.2) steer = (random() * 2 - 1) * (random() < 0.4 ? 0.2 : 1)
      if (random() < STEP * 0.6) throttle = random() < 0.25 ? 0 : 1
      hop = (id === 'jump' || id === 'feather') && random() < STEP * 1.5 ? 12 : hop - 1
      const brake = random() < 0.02 ? 1 : 0
      const boost = random() < 0.3 && id !== 'turbo'
      drive(charm.watching ? { ...idle, brake: state.speed > 3 ? 0.6 : 0 } : { throttle, brake, steer, handbrake: 0, boost, hop: hop > 0 ? 1 : 0 }, STEP, charm)
      top = Math.max(top, state.position.y - floor)
      t += STEP
      tell?.(t, charm)
    }
    charm.dispose()
    const end = { x: state.position.x, y: state.position.y, z: state.position.z, up: upright(), touching: touching(), seconds: t }
    for (let still = 0; still < 0.3 && t < 90; t += STEP) {
      drive(idle, STEP)
      still = vehicle.airTime > 0 ? 0 : still + STEP
    }
    drive({ ...idle, handbrake: 1 }, 1.8)
    const { x, y, z } = state.position
    const ground = new Footing(vehicle)
    const firm = upright() > 0.75 && (touching() > 2 || state.afloat === true)
    const why = []
    if (vehicle.wrecked || news.wreck) why.push('wrecked')
    if (end.seconds >= 60) why.push('never ends')
    if (upright() < 0.35) why.push(`lies on its side ${upright().toFixed(2)}`)
    if (!state.afloat && physics.water.still(x, z) - y > 1.2) why.push('under water')
    const open = ground.leads(x, ground.floor(x, y + 0.8, z), z)
    const damage = vehicle.damage
    if (!why.length && !(firm && open) && !leaves()) why.push(`cannot leave, ${end.touching} wheels, up ${end.up.toFixed(2)}`)
    return { from, bad: why.length ? `from ${from} to (${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}): ${why.join(', ')}` : null, homes, damage, top, seconds: end.seconds, end, ...news }
  }

  return { ...island, news, drive, upright, touching, leaves, run }
}
