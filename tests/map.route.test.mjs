import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Planner, follow } from '../src/ui/map/planner.ts'
import { Search } from '../src/ui/map/search.ts'
import { CELL, HALF, Ways, cellOf, isRoad, isSea, pack, unpack } from '../src/ui/map/ways.ts'

const root = new URL('../', import.meta.url)
const bytes = readFileSync(new URL('public/assets/terrain/map_ways.bin', root))
const arrivals = JSON.parse(readFileSync(new URL('shared/arrivals.json', root), 'utf8'))
const roads = Object.values(JSON.parse(readFileSync(new URL('shared/layout.json', root), 'utf8')).roads)
const ways = new Ways(bytes)
const search = new Search(ways, roads)
const starts = { plaza: [0, 62], village: [0, -300], beach: [20, 290], mountains: [-318, 5], sea: [30, 470] }

const find = ([ax, az], { x, z }) => {
  search.begin(ax, az, x, z)
  while (!search.step(5));
  return search.route()
}

const samples = ({ points, count }) => {
  const out = []
  for (let i = 1; i < count; i++) {
    const [ax, az, bx, bz] = points.slice(i * 2 - 2, i * 2 + 2)
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2))
    for (let s = 0; s < steps; s++) out.push([ax + ((bx - ax) * s) / steps, az + ((bz - az) * s) / steps])
  }
  return out
}

const free = (x, z) => {
  for (let dz = -CELL; dz <= CELL; dz += CELL) for (let dx = -CELL; dx <= CELL; dx += CELL) if (ways.loose(cellOf(x + dx, z + dz))) return true
  return false
}

test('the packed grid survives the trip', () => {
  const { cells, lanes } = unpack(pack(ways.cells, ways.lanes))
  assert.deepEqual(cells, ways.cells)
  assert.deepEqual(lanes, ways.lanes)
  assert.ok(lanes.length > 8, 'the ramps and the pier are in it')
  assert.deepEqual(unpack(pack(ways.cells, [[[-606.5, -40.25], [71.3, 392]]])).lanes, [[[-606.5, -40.25], [71.3, 392]]])
})

for (const [name, start] of Object.entries(starts)) {
  test(`from the ${name} there is a way to every arrival`, () => {
    const lost = []
    const blocked = []
    const silly = []
    for (const spot of arrivals) {
      const route = find(start, spot)
      if (!route || !search.found) {
        lost.push(spot.id)
        continue
      }
      const { points, count, length } = route
      const straight = Math.hypot(spot.x - start[0], spot.z - start[1])
      assert.ok(Math.hypot(points[count * 2 - 2] - spot.x, points[count * 2 - 1] - spot.z) < 1.5, spot.id)
      if (length < straight - 1 || length > straight * 4 + 1500) silly.push(`${spot.id} ${length.toFixed(0)} of ${straight.toFixed(0)}`)
      const shut = samples(route).filter(([x, z]) => !free(x, z)).length
      if (shut > 2) blocked.push(`${spot.id} ${shut}`)
    }
    assert.deepEqual({ lost, blocked, silly }, { lost: [], blocked: [], silly: [] })
  })
}

test('a way over the island keeps to the roads', () => {
  const share = (start, end) => {
    const list = samples(find(start, { x: end[0], z: end[1] })).filter(([x, z]) => Math.hypot(x, z) > 115 && Math.hypot(x - end[0], z - end[1]) > 90)
    return list.filter(([x, z]) => isRoad(ways.kind(cellOf(x, z)))).length / list.length
  }
  assert.ok(share([0, 62], [0, -300]) > 0.8)
  assert.ok(share([0, 62], [-318, 5]) > 0.8)
  assert.ok(share([20, 290], [240, 322]) > 0.7)
})

test('a boat stays at sea and a car on land', () => {
  const kinds = (start, end) => samples(find(start, { x: end[0], z: end[1] })).map(([x, z]) => isSea(ways.kind(cellOf(x, z))))
  assert.ok(kinds([30, 470], [-518, -34]).every(Boolean))
  assert.ok(!kinds([0, 62], [-318, 5]).some(Boolean))
  const crossing = kinds([0, 62], [-518, -34])
  assert.equal(crossing[0], false)
  assert.equal(crossing.at(-1), true)
  assert.ok(crossing.filter((wet, i) => i && wet !== crossing[i - 1]).length <= 3)
})

test('the search is cut in slices that no frame feels', () => {
  let looks = 0
  let most = 0
  const times = []
  for (const { x, z } of arrivals) {
    search.begin(0, 62, x, z)
    for (let done = false; !done; ) {
      const before = looks
      const start = performance.now()
      done = search.step(0.7, () => looks++ * 0.1)
      times.push(performance.now() - start)
      most = Math.max(most, looks - before)
    }
  }
  times.sort((a, b) => a - b)
  const middle = times[times.length >> 1]
  assert.ok(most <= 9, `a slice went on for ${most} looks at the clock`)
  assert.ok(times.length > arrivals.length * 2, `${times.length} slices for ${arrivals.length} places`)
  assert.ok(middle < 4, `the usual slice takes ${middle.toFixed(2)} ms`)
})

test('the planner follows the car, plans again when it leaves and goes when told', async () => {
  const planner = new Planner(roads, async () => new Uint8Array(bytes))
  let changes = 0
  planner.onChange = () => changes++
  const run = (x, z, frames = 400) => {
    for (let i = 0; i < frames; i++) planner.update(1 / 60, x, z)
  }
  planner.aim({ x: 0, z: -306, endX: 0, endZ: -330 })
  await planner.ready()
  run(0, 62)
  const first = planner.route
  assert.ok(first && first.count > 10)
  assert.deepEqual([first.points[first.count * 2 - 2], first.points[first.count * 2 - 1]], [0, -330])
  const middle = Math.floor(first.count / 2)
  for (let i = 1; i <= middle; i++) planner.update(1 / 60, first.points[i * 2], first.points[i * 2 + 1])
  assert.ok(Math.abs(first.first - middle) <= 1)
  assert.equal(planner.route, first)
  run(first.points[middle * 2] + 60, first.points[middle * 2 + 1], 40)
  assert.equal(planner.route, first)
  run(first.points[middle * 2] + 60, first.points[middle * 2 + 1], 900)
  assert.notEqual(planner.route, first)
  assert.equal(changes, 2)
  planner.aim(null)
  assert.equal(planner.route, null)
})

test('a car that turns round finds its place on the line again', () => {
  const points = Float32Array.from(Array.from({ length: 60 }, (_, i) => [i * 5, 0]).flat())
  const route = { points, count: 60, first: 1, length: 295 }
  for (let x = 0; x < 150; x += 1.5) follow(route, x, 2)
  assert.equal(route.first, 30)
  for (let x = 150; x > 90; x -= 1.5) follow(route, x, 2)
  assert.ok(route.first <= 20)
  assert.ok(Math.abs(follow(route, 92, 7) - 7) < 1e-4)
  assert.ok(HALF > 700)
})
