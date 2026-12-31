import assert from 'node:assert/strict'
import test from 'node:test'
import '../dev/happenings.hook.mjs'
import { appetite } from '../dev/apetite.mjs'
import { withRegions } from '../dev/magia.points.mjs'
const { createIsland } = await import('../dev/fisica.island.ts')
const { Garden } = await import('../src/spells/dome/garden.ts')
const { LASTS, Shell, TOUCHES } = await import('../src/spells/dome/shell.ts')
const { FALL, surprise } = await import('../src/spells/dome/surprise.ts')
const { seeded } = await import('../src/happenings/ease.ts')

const DT = 1 / 60
const SEEDS = [1, 2, 3, 4, 5, 6]
const stay = () => false
const shell = () => new Shell({ x: 10, y: 5, z: -20 }, 27, 28)
const run = (garden, seconds, gone = stay, each = () => {}) => {
  for (let t = 0; t < seconds; t += DT) {
    garden.step(DT, gone)
    each(t)
  }
}

test('dome: it knows what is inside, also under the floor of the yard', () => {
  const dome = shell()
  assert.ok(dome.holds({ x: 10, y: 5, z: -20 }))
  assert.ok(dome.holds({ x: 36, y: 3, z: -20 }))
  assert.ok(dome.holds({ x: 10, y: 32, z: -20 }))
  assert.ok(!dome.holds({ x: 38, y: 5, z: -20 }))
  assert.ok(!dome.holds({ x: 10, y: 34, z: -20 }))
  assert.ok(!dome.holds({ x: 32, y: 25, z: -20 }))
  assert.ok(Math.abs(dome.away({ x: 41, y: 5, z: -20 }) - 4) < 1e-9)
})

test('dome: a touch always lands on the shell, wherever it comes from', () => {
  for (const seed of SEEDS) {
    const random = seeded(seed)
    const dome = shell()
    for (let i = 0; i < 60; i++) {
      dome.touch({ x: 10 + (random() - 0.5) * 90, y: 5 + (random() - 0.2) * 60, z: -20 + (random() - 0.5) * 90 }, 1, 9)
      const touch = dome.touches[i % TOUCHES]
      assert.ok(Math.abs(dome.away(touch)) < 1e-6)
      assert.equal(touch.age, 0)
    }
    dome.touch(dome.at, 1, 9)
    dome.step(LASTS)
    for (const { x, y, z, age } of dome.touches) assert.ok(Number.isFinite(x + y + z) && age >= LASTS)
  }
})

test('dome: a bomb becomes a bed of flowers and soap bubbles, and all of it goes away again', async () => {
  const { physics, ground } = await createIsland()
  const world = { engine: { ctx: {} } }
  await withRegions(world)
  const [{ at: [x, y, z], radius, height }] = world.regions.points('dome')
  const dome = new Shell({ x, y, z }, radius, height)
  const eye = { x: x + 8, y: y + 4, z }
  let beds = 0
  for (const seed of SEEDS) {
    const garden = new Garden(36, 48, seeded(seed))
    const angle = seed * 1.1
    const at = { x: x + Math.sin(angle) * 20, y: 0, z: z + Math.cos(angle) * 20 }
    at.y = ground.height(at.x, at.z) + 0.6
    const floor = (a, b) => physics.cast({ x: a, y: at.y + 1.6, z: b }, { x: 0, y: -1, z: 0 }, 5, 'solid')?.point.y ?? null
    garden.plant(at, 13, floor, eye)
    garden.blow(at, 18, 4)
    const planted = garden.flowers.filter(({ live }) => live)
    if (planted.length > 9) beds++
    for (const { at: spot } of planted) assert.ok(Math.hypot(spot.x - at.x, spot.z - at.z) < 3.4 && Math.abs(spot.y - ground.height(spot.x, spot.z)) < 3)
    run(garden, 2.2, ({ at: spot }) => !dome.holds(spot))
    for (const flower of planted) assert.ok(flower.grown > 0.5 && flower.grown < 1.6)
    assert.ok(garden.bubbles.some(({ live, at: spot }) => live && spot.y > at.y + 1.5))
    run(garden, 24, ({ at: spot }) => !dome.holds(spot), () => garden.bubbles.forEach(({ live, burst, at: spot }) => live && !burst && assert.ok(dome.away(spot) < 0.2)))
    assert.ok(!garden.busy)
    assert.ok(garden.flowers.every(({ grown }) => grown === 0))
  }
  assert.ok(beds >= 5, `${beds} beds`)
})

test('dome: the bomb that proves it falls in front of the car, on open level ground inside', async () => {
  const { physics, ground } = await createIsland()
  const world = { engine: { ctx: {} } }
  await withRegions(world)
  const [{ at: [x, y, z], radius, height }] = world.regions.points('dome')
  const dome = new Shell({ x, y, z }, radius, height)
  const level = { x: 0, y: 0, z: 0, w: 1 }
  for (const [px, pz, yaw, pace] of [[349, -70.4, 52, 0], [349, -70.4, 52, 5], [344, -76, 52, 2], [336, -80, 60, 0], [346, -74, 232, 0], [331, -76, 0, 0], [343.8, -63.4, 100, 0]]) {
    const way = (yaw * Math.PI) / 180
    const forward = { x: -Math.sin(way), z: -Math.cos(way) }
    const car = { x: px, y: ground.height(px, pz), z: pz, pace }
    const spot = surprise(dome, physics, car, forward)
    assert.ok(spot, `nothing at ${px}, ${pz}`)
    assert.ok(dome.holds(spot))
    assert.ok(Math.hypot(spot.x - car.x, spot.z - car.z) > 5)
    assert.ok(!physics.occupied({ ...spot, y: spot.y + 0.1 }, level, { x: 0.5, y: 0.5, z: 0.5 }))
    assert.equal(physics.cast({ ...spot, y: spot.y + FALL }, { x: 0, y: -1, z: 0 }, FALL - 0.5, 'solid'), null)
  }
})

test('dome: twenty bombs in a row never ask for more flowers than there are', () => {
  const garden = new Garden(36, 48, seeded(4))
  for (let i = 0; i < 20; i++) {
    garden.plant({ x: i, y: 0, z: 0 }, 13, () => 0, { x: 0, y: 3, z: 9 })
    garden.blow({ x: i, y: 1, z: 0 }, 18, 4)
    run(garden, 0.4)
  }
  assert.equal(garden.flowers.length, 36)
  assert.equal(garden.flowers.filter(({ live }) => live).length, 36)
})

test('dome: a quiet frame leaves nothing behind', () => {
  const garden = new Garden(36, 48, seeded(2))
  const dome = shell()
  garden.plant(dome.at, 13, () => 5, { x: 0, y: 3, z: 9 })
  garden.blow(dome.at, 18, 4)
  const each = appetite(() => {
    dome.step(DT)
    garden.step(DT, stay)
  }, 600, 2000)
  assert.ok(each < 2000, `${each.toFixed(0)} bytes a frame`)
})
