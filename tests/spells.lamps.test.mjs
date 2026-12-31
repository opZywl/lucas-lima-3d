import assert from 'node:assert/strict'
import test from 'node:test'
import '../dev/happenings.hook.mjs'
import { appetite } from '../dev/apetite.mjs'
import { withRegions } from '../dev/magia.points.mjs'
const { createIsland } = await import('../dev/fisica.island.ts')
const { Lamps } = await import('../src/spells/aloft/lamps.ts')
const { DOWN, roomy } = await import('../src/spells/aloft/room.ts')

const DT = 1 / 60
const nobody = { x: 900, y: 0, z: 900, pace: 0 }
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
const open = () => {
  const lamps = new Lamps({ x: 0, y: 3, z: 0, radius: 12, height: 9 }, 14)
  while (!lamps.done) lamps.hang(4, () => 0, () => true)
  return lamps
}
const run = (lamps, seconds, guest = nobody, each = () => {}) => {
  for (let t = 0; t < seconds; t += DT) {
    each(t)
    lamps.step(DT, guest, nobody)
  }
}

test('lamps: every lantern of the six places finds free air, high over the ground', async () => {
  const { physics, ground } = await createIsland()
  const world = { engine: { ctx: {} } }
  await withRegions(world)
  const floor = (x, y, z) => Math.max(ground.height(x, z), physics.water.still(x, z), physics.cast({ x, y, z }, DOWN, 80, 'solid')?.point.y ?? -Infinity)
  const points = world.regions.points('lights')
  assert.ok(points.length >= 6)
  for (const { at: [x, y, z], radius, height, count } of points) {
    const lamps = new Lamps({ x, y, z, radius, height }, count)
    while (!lamps.done) lamps.hang(8, floor, (px, py, pz, reach) => roomy(physics, { x: px, y: py, z: pz }, reach))
    assert.ok(lamps.all.length > count * 0.75, `${lamps.all.length} of ${count} at ${x}, ${z}`)
    for (const { home } of lamps.all) assert.ok(home.y - floor(home.x, home.y, home.z) > 4.5)
    run(lamps, 40)
    for (const { at } of lamps.all) assert.ok(!physics.occupied(at, { x: 0, y: 0, z: 0, w: 1 }, { x: 0.3, y: 0.4, z: 0.3 }))
  }
})

test('lamps: they make room for a car that drives below, light up and come home', () => {
  const lamps = open()
  run(lamps, 5)
  const car = { x: 0, y: 0, z: -40, pace: 14 }
  const rest = lamps.all.map(({ glow }) => glow)
  let least = Infinity
  let brightest = 0
  run(lamps, 6, car, () => {
    car.z += 14 * DT
    for (const { at, glow } of lamps.all) {
      least = Math.min(least, distance(at, { ...car, y: 1.6 }))
      brightest = Math.max(brightest, glow)
    }
  })
  assert.ok(least > 2.6, `${least.toFixed(1)} m`)
  assert.ok(brightest > Math.max(...rest) * 1.5)
  run(lamps, 14)
  for (const { at, home, glow } of lamps.all) {
    assert.ok(distance(at, home) < 1.4)
    assert.ok(glow < 1)
  }
})

test('lamps: the horn runs through them as a wave, the near ones first', () => {
  const lamps = open()
  run(lamps, 3)
  const from = { x: -12, y: 0, z: 0 }
  lamps.blink(from, 60)
  const lit = new Map()
  run(lamps, 1.5, nobody, (t) => lamps.all.forEach((lamp) => lamp.glow > 1.6 && !lit.has(lamp) && lit.set(lamp, t)))
  assert.equal(lit.size, 14)
  const order = [...lit].sort((a, b) => a[1] - b[1]).map(([{ home }]) => Math.hypot(home.x - from.x, home.z - from.z))
  assert.ok(order[0] < order.at(-1) - 8)
})

test('lamps: a bomb throws them about, and nothing is left of it a little later', () => {
  const lamps = open()
  run(lamps, 3)
  lamps.jolt({ x: 0, y: 1, z: 0 }, 16)
  let far = 0
  run(lamps, 2, nobody, () => lamps.all.forEach(({ at, home }) => (far = Math.max(far, distance(at, home)))))
  assert.ok(far > 1.5 && far < 9, `${far.toFixed(1)} m`)
  run(lamps, 14)
  for (const { at, home } of lamps.all) assert.ok(distance(at, home) < 1.4)
})

test('lamps: a frame leaves next to nothing behind', () => {
  const lamps = open()
  const each = appetite(() => lamps.step(DT, nobody, nobody), 600, 3000)
  assert.ok(each < 3000, `${each.toFixed(0)} bytes a frame`)
})
