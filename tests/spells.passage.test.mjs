import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import '../dev/santuario.hook.mjs'

globalThis.self ??= globalThis
const { idle, openPilot, STEP } = await import('../dev/magia.pilot.mjs')
const { Pane } = await import('../src/spells/mirrors/pane.ts')
const { Passage, promptOf } = await import('../src/spells/mirrors/passage.ts')

const island = await openPilot()
const { vehicle, state, events, news } = island
const { points } = JSON.parse(readFileSync('public/assets/biomes/mistico.json'))
const panes = points.filter(({ name }) => name === 'mirror').map((point) => new Pane(point))
const doors = panes.filter(({ biome }) => biome)

const visit = () => {
  const log = { trips: [], prompts: [], wonders: [], shares: [], rings: 0 }
  let ask = null
  const world = {
    vehicle,
    started: true,
    paused: false,
    input: { mode: 'drive', on: (_, fn) => ((ask = fn), () => (ask = null)) },
    ui: { prompt: (prompt) => log.prompts.push(prompt?.label.pt ?? null), travel: (biome) => log.trips.push(biome) },
    audio: { play() {} },
    rig: { kick() {} },
    engine: { ctx: { car: state, events } }
  }
  const off = events.on('wonder', (wonder) => log.wonders.push(wonder))
  const passage = new Passage(world, panes, { ripple: () => log.rings++, greet() {} }, { dress() {}, show: (share) => log.shares.push(share) })
  const live = (seconds, input = idle, calm = false) => {
    for (let t = 0; t < seconds; t += STEP) {
      island.drive(input, STEP)
      passage.update(STEP, calm)
    }
  }
  const stand = (pane, far, aside = 0) => {
    const [x, , z] = pane.at
    vehicle.respawn({ x: x + pane.nx * far + pane.nz * aside, y: pane.at[1], z: z + pane.nz * far - pane.nx * aside, yaw: pane.yaw + Math.PI, speed: 0 })
    live(0.5)
  }
  return { log, passage, live, stand, press: () => ask(), close: () => { passage.dispose(); off() } }
}

test('mirrors: every door says where it leads, short and in two languages', () => {
  assert.equal(doors.length, 4)
  for (const { en, pt } of doors.map((pane) => promptOf(pane).label)) for (const line of [en, pt]) assert.ok(line === line.toUpperCase() && line.endsWith('.') && line.length < 34, line)
})

test('mirrors: a car that drives into the glass goes through and comes out whole', () => {
  for (const pane of doors) {
    const { log, passage, live, stand, close } = visit()
    stand(pane, 8, 0.8)
    news.crash = news.wreck = 0
    assert.equal(passage.stage, 'open')
    live(0.4)
    assert.ok(log.prompts.at(-1)?.startsWith('ATRAVESSAR.'), pane.biome)
    for (let t = 0; t < 6 && passage.stage === 'open'; t += STEP) live(STEP, { ...idle, throttle: 0.7 })
    assert.equal(passage.stage, 'dive', pane.biome)
    live(1.6)
    assert.deepEqual(log.trips, [pane.biome])
    assert.deepEqual(log.wonders.map(({ id, part }) => `${id} ${part}`), [`otherside ${pane.biome}`])
    assert.equal(log.prompts.at(-1), null)
    const { x, z } = state.position
    assert.ok(pane.ahead(x, z) < 0 && pane.ahead(x, z) > -pane.deep, 'the car waits in the room behind the glass')
    assert.ok(Math.max(...log.shares) === 1 && log.shares.every((share) => share >= 0 && share <= 1))
    vehicle.respawn({ x: 193, z: 5.4, yaw: -2.443 })
    live(0.6)
    assert.equal(passage.stage, 'open')
    assert.equal(log.shares.at(-1), 0, 'the tunnel is gone')
    assert.equal(vehicle.ride, null)
    assert.equal(vehicle.wrecked, false)
    assert.equal(news.wreck, 0)
    assert.equal(vehicle.damage, 0)
    close()
  }
})

test('mirrors: the button works from a few metres and only in front of the glass', () => {
  const { log, passage, stand, press, close, live } = visit()
  const [pane] = doors
  stand(pane, 6)
  press()
  assert.equal(passage.stage, 'dive')
  vehicle.respawn({ x: 193, z: 5.4, yaw: -2.443 })
  live(0.5)
  press()
  assert.equal(passage.stage, 'open')
  assert.equal(log.prompts.at(-1), null)
  close()
})

test('mirrors: with reduced motion there is no tunnel', () => {
  const { log, stand, press, live, close } = visit()
  stand(doors[1], 6)
  press()
  live(1.6, idle, true)
  assert.equal(log.trips.length, 1)
  assert.ok(log.shares.every((share) => share === 0))
  vehicle.respawn({ x: 193, z: 5.4, yaw: -2.443 })
  close()
})

test('mirrors: when nobody takes the car away it gets its wheels back', () => {
  const { passage, stand, press, live, close } = visit()
  stand(doors[2], 6)
  press()
  live(17)
  assert.equal(passage.stage, 'open')
  assert.equal(vehicle.ride, null)
  live(3, { ...idle, brake: 1 })
  assert.ok(doors[2].ahead(state.position.x, state.position.z) > 2, 'it backs out of the room')
  close()
})
