import assert from 'node:assert/strict'
import test from 'node:test'
import '../dev/happenings.hook.mjs'
import { appetite } from '../dev/apetite.mjs'
import { withRegions } from '../dev/magia.points.mjs'
const { createIsland } = await import('../dev/fisica.island.ts')
const { Flock } = await import('../src/spells/aloft/flock.ts')
const { Ledges } = await import('../src/spells/aloft/ledges.ts')
const { seeded } = await import('../src/happenings/ease.ts')

const DT = 1 / 60
const LEVEL = { x: 0, y: 0, z: 0, w: 1 }
const NEST = { x: 0, y: 14, z: 0, radius: 8.5, height: 9 }
const nobody = { x: 900, y: 0, z: 900, pace: 0 }
const SEEDS = [1, 2, 3, 4, 5, 6]
const seat = (x, z, raised = false) => ({ x, y: 0, z, yaw: 0, raised, taken: false })
const flying = (seed, count = 9) => {
  const flock = new Flock(NEST, count, seed % 2 ? 1 : -1, seeded(seed))
  for (const [x, z] of [[11, 0], [-9, 9], [0, -13], [12, 8]]) flock.settle(seat(x, z))
  return flock
}
const run = (flock, seconds, guest = nobody, each = () => {}) => {
  for (let t = 0; t < seconds; t += DT) {
    flock.step(DT, guest)
    each(t)
  }
}

test('aloft: books fly round the tower, never through it, and never higher than their place', () => {
  for (const seed of SEEDS) {
    const flock = flying(seed)
    run(flock, 90, nobody, () => {
      for (const { mood, at } of flock.birds) {
        if (mood !== 'wing') continue
        const far = Math.hypot(at.x, at.z)
        assert.ok(far > NEST.radius * 0.6 && far < NEST.radius * 2.2, `${far.toFixed(1)} m from the middle`)
        assert.ok(at.y < NEST.y + NEST.height + 0.6 && at.y > -0.1)
      }
    })
  }
})

test('aloft: some come down to rest, one seat each, and go up again', () => {
  for (const seed of SEEDS) {
    const flock = flying(seed)
    const rested = new Set()
    let most = 0
    run(flock, 120, nobody, () => {
      const down = flock.birds.filter(({ mood }) => mood === 'rest')
      most = Math.max(most, down.length)
      assert.equal(new Set(down.map((bird) => bird.seat)).size, down.length)
      for (const bird of down) rested.add(bird)
      assert.equal(flock.seats.filter(({ taken }) => taken).length, flock.birds.filter((bird) => bird.seat).length)
    })
    assert.ok(rested.size >= 3, `${rested.size} rested`)
    assert.ok(most >= 2 && most <= 4)
  }
})

test('aloft: they scatter when the car comes, and a car that stands still scares nobody', () => {
  for (const seed of SEEDS) {
    const flock = flying(seed)
    run(flock, 20)
    const car = { x: 14, y: 0, z: 4, pace: 0 }
    const bonnet = seat(14, 4, true)
    assert.ok(flock.invite(bonnet))
    run(flock, 5, car)
    assert.ok(flock.birds.some((bird) => bird.seat === bonnet && bird.mood === 'rest'), 'one sits on the bonnet of the resting car')
    car.pace = 6
    flock.step(DT, car)
    assert.ok(!bonnet.taken)
    run(flock, 1, car)
    for (const { at } of flock.birds) assert.ok(Math.hypot(at.x - car.x, at.y - car.y, at.z - car.z) > 3)
  }
})

test('aloft: the horn turns every book in earshot to the car with its pages open, then they fly on', () => {
  for (const seed of SEEDS) {
    const flock = flying(seed)
    run(flock, 25)
    const car = { x: 14, y: 0, z: 3, pace: 0 }
    assert.equal(flock.honk(car, 60), 9)
    assert.ok(flock.seats.every(({ taken }) => !taken))
    run(flock, 1.9, car)
    for (const { mood, yaw, at } of flock.birds) {
      assert.equal(mood, 'page')
      assert.ok(Math.cos(Math.atan2(car.x - at.x, car.z - at.z) - yaw) > 0.97)
    }
    run(flock, 2, car)
    assert.ok(flock.birds.every(({ mood }) => mood !== 'page'))
  }
})

test('aloft: the hunter snaps at the butterfly and never gets it', () => {
  const flock = flying(3)
  flock.birds[0].turn('hunt', 60)
  let snaps = 0
  let last = 9
  run(flock, 50, nobody, () => {
    const { snap } = flock.birds[0]
    if (snap < last) snaps++
    last = snap
  })
  assert.ok(snaps >= 4, `${snaps} snaps`)
})

test('aloft: a frame leaves next to nothing behind', () => {
  const flock = flying(5, 14)
  const each = appetite(() => flock.step(DT, nobody), 600, 6000)
  assert.ok(each < 6000, `${each.toFixed(0)} bytes a frame`)
})

test('aloft: on the island every flock has dry flat places to rest and an open sky', async () => {
  const island = await createIsland()
  const world = { engine: { ctx: {} } }
  await withRegions(world)
  const points = world.regions.points('books')
  assert.ok(points.length >= 5)
  for (const [i, { at: [x, y, z], radius, height, count }] of points.entries()) {
    const flock = new Flock({ x, y, z, radius, height }, count, i % 2 ? -1 : 1, seeded(i + 1))
    const ledges = new Ledges(flock, island.physics, island.ground)
    while (!ledges.done) ledges.look(8)
    assert.ok(flock.seats.length >= 3, `${flock.seats.length} places at ${x}, ${z}`)
    for (const spot of flock.seats) assert.ok(island.ground.water(spot.x, spot.z) < spot.y)
    let shut = 0
    let all = 0
    run(flock, 60, nobody, (t) => {
      if (Math.round(t / DT) % 12) return
      for (const { mood, at } of flock.birds) {
        if (mood !== 'wing') continue
        all++
        if (island.physics.occupied(at, LEVEL, { x: 0.3, y: 0.2, z: 0.3 })) shut++
      }
    })
    assert.ok(shut / all < 0.03, `${((shut / all) * 100).toFixed(1)}% inside a wall at ${x}, ${z}`)
  }
})
