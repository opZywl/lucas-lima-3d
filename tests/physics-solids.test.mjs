import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Quaternion, Vector3 } from 'three'
import { createIsland, layout, REGIONS } from '../dev/fisica.island.ts'
import { createRig } from '../dev/fisica.rig.ts'
import { runways } from '../src/physics/runway.ts'
import { rotationOf } from '../src/physics/shapes.ts'
import { bodiesOf, stampOf, unpackSolid } from '../src/physics/solids.ts'

const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url))
const packs = REGIONS.map((name) => JSON.parse(file(`public/assets/biomes/${name}.json`).toString()))
const made = JSON.parse(file('src/physics/solids.json').toString())
const rows = Object.values(made).flatMap(({ rows }) => rows)
const solids = rows.map(unpackSolid)
const AFLOAT = 3
const DEEP = 20
const atSea = rows.map(([kind]) => kind >= AFLOAT)

const cornersOf = (spec) => {
  const out = []
  if (spec.points) for (let i = 0; i < spec.points.length; i += 3) out.push(new Vector3(spec.points[i], spec.points[i + 1], spec.points[i + 2]))
  else {
    const turn = rotationOf(spec, new Quaternion())
    for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) out.push(new Vector3(x * spec.half[0], spec.half[1], z * spec.half[2]).applyQuaternion(turn).add(new Vector3(...spec.at)))
  }
  return out
}

test('every solid is a real body with some thickness, inside the island or among the towers of the sea', async () => {
  const blocks = atSea.filter(Boolean).length
  assert.ok(solids.length - blocks > 300 && solids.length - blocks < 2400, `${solids.length - blocks} solids on land`)
  assert.ok(blocks > 300 && blocks < 1100, `${blocks} blocks at sea`)
  for (const [i, spec] of solids.entries()) {
    const points = cornersOf(spec)
    const edge = atSea[i] ? 1100 : 520
    for (const { x, y, z } of points) assert.ok(Math.abs(x) < edge && Math.abs(z) < edge && y > -10 && y < 200, `solid ${i} at ${x},${y},${z}`)
    if (spec.half) assert.ok(Math.min(...spec.half) > 0.02 && Math.max(...spec.half) < 20, `box ${i} ${spec.half}`)
    else assert.ok(points.length >= 4, `hull ${i} has ${points.length} points`)
  }
  const { physics } = await createRig({ size: 100, cell: 10 })
  const before = physics.world.colliders.len()
  physics.addStatics(solids)
  assert.equal(physics.world.colliders.len() - before, solids.length, 'one collider each')
})

test('a region that changed after its solids were made keeps its own bodies and nothing else', (t) => {
  const quiet = t.mock.method(console, 'warn', () => {})
  const region = structuredClone(packs[0])
  const { rows, cut } = made[region.id]
  const own = region.colliders.length
  const one = { [region.id]: { stamp: stampOf(region), cut, rows } }
  assert.equal(bodiesOf(region, one).length, own - cut.length + rows.length, 'the same region trades the loose ones for the fitted ones')
  assert.equal(quiet.mock.callCount(), 0)
  assert.equal(bodiesOf({ ...region, id: 'elsewhere' }, one).length, own, 'an unknown region has only its own')
  region.colliders.find(({ at }) => at).at[0] += 0.5
  assert.equal(bodiesOf(region, one).length, own, 'half a metre is enough')
  assert.equal(quiet.mock.callCount(), 1, 'and it is told')
  const old = REGIONS.filter((id, i) => made[id]?.stamp !== stampOf(packs[i]))
  if (old.length) t.diagnostic(`solids to make again: node --experimental-strip-types dev/fisica.solids.mjs ${old.join(',')} --write`)
})

test('every solid cut from a region is one it has', () => {
  for (const [i, id] of REGIONS.entries()) {
    const { cut } = made[id]
    assert.equal(new Set(cut).size, cut.length, id)
    for (const index of cut) assert.ok(packs[i].colliders[index], `${id} ${index}`)
  }
})

test('nothing stands across a road, seen or unseen', async () => {
  const { physics, ground } = await createIsland()
  const { world, R } = physics
  world.colliders.forEach((collider) => collider.setEnabled(true))
  world.step()
  const ray = new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
  const bumps = []
  for (const [name, { points, width }] of Object.entries(layout.roads))
    for (let i = 1; i < points.length; i++) {
      const [ax, ay, az] = points[i - 1]
      const [bx, by, bz] = points[i]
      const long = Math.hypot(bx - ax, bz - az)
      const half = Math.max(0, width / 2 - 1.6)
      for (let s = 0; s < long; s += 0.4)
        for (let side = -half; side <= half + 0.01; side += Math.max(0.5, half / 4)) {
          const t = s / long
          const x = ax + (bx - ax) * t - ((bz - az) / long) * side
          const z = az + (bz - az) * t + ((bx - ax) / long) * side
          const y = ay + (by - ay) * t
          ray.origin = { x, y: y + 3.4, z }
          const hit = world.castRay(ray, 6, true, undefined, ((0x0100 << 16) | 0x0203) >>> 0)
          if (hit && y + 3.4 - hit.timeOfImpact - Math.max(y, ground.height(x, z)) > 0.3) bumps.push(`${name} ${x.toFixed(1)},${z.toFixed(1)}`)
        }
    }
  assert.deepEqual(bumps, [])
})

test('no new solid stands in the lane of a ramp', () => {
  const was = REGIONS.flatMap((id, i) => made[id].cut.map((index) => packs[i].colliders[index])).map(({ at, half, radius }) => ({ x: at[0], z: at[2], reach: radius ?? Math.hypot(half[0], half[2]) }))
  const ramps = packs.flatMap(({ points }) => points.filter(({ name }) => name === 'ramp'))
  const lanes = ramps.map((ramp) => ({ over: runways([ramp]), low: ramp.at[1] - DEEP }))
  const inside = solids.flatMap((spec, i) => {
    const corners = cornersOf(spec)
    const middle = corners.reduce((sum, corner) => sum.add(corner), new Vector3()).divideScalar(corners.length)
    const top = Math.max(...corners.map(({ y }) => y))
    return lanes.some(({ over, low }) => top > low && over(middle.x, middle.z)) && !was.some(({ x, z, reach }) => Math.hypot(x - middle.x, z - middle.z) < reach + 0.3) ? [i] : []
  })
  assert.deepEqual(inside, [], 'solids in ramp lanes')
})

test('the towers of the sea stop a boat at full boost and never swallow it', async (t) => {
  t.mock.method(console, 'warn', () => {})
  const stale = packs.filter((pack) => made[pack.id]?.stamp !== stampOf(pack)).map(({ id }) => id)
  if (stale.includes('costa')) return t.skip('the solids of costa are older than the region')
  const { physics, vehicle, state, events, ground } = await createIsland()
  physics.setWaves()
  let wrecks = 0
  events.on('wreck', () => wrecks++)
  const wide = (spec) => {
    const corners = cornersOf(spec)
    const span = (axis) => Math.max(...corners.map((p) => p[axis])) - Math.min(...corners.map((p) => p[axis]))
    return { x: corners.reduce((sum, p) => sum + p.x, 0) / corners.length, z: corners.reduce((sum, p) => sum + p.z, 0) / corners.length, size: Math.min(span('x'), span('z')), top: Math.max(...corners.map((p) => p.y)) }
  }
  const towers = []
  for (const tower of solids.filter((_, i) => atSea[i]).map(wide).sort((a, b) => b.size - a.size)) if (tower.top > 6 && towers.length < 8 && !towers.some(({ x, z }) => Math.hypot(x - tower.x, z - tower.z) < 90)) towers.push(tower)
  assert.equal(towers.length, 8, 'eight towers to ram')
  const { cast } = physics
  const clear = (x, y, z) => ground.height(x, z) < -2 && !cast.call(physics, { x, y: 40, z }, { x: 0, y: -1, z: 0 }, 39, 'fixed')
  let rammed = 0
  for (const { x, z, size } of towers) {
    const angle = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => (k * Math.PI) / 4).find((a) => [size + 24, size + 34, size + 44].every((far) => clear(x + Math.cos(a) * far, 0, z + Math.sin(a) * far)))
    if (angle === undefined) continue
    const far = size + 44
    vehicle.respawn({ x: x + Math.cos(angle) * far, y: 0.2, z: z + Math.sin(angle) * far, yaw: Math.atan2(Math.cos(angle), Math.sin(angle)) })
    let nearest = Infinity
    for (let i = 0; i < 300; i++) {
      vehicle.setInput({ throttle: 1, brake: 0, steer: 0, handbrake: 0, boost: true })
      physics.update(1 / 60)
      nearest = Math.min(nearest, Math.hypot(state.position.x - x, state.position.z - z))
    }
    rammed++
    assert.ok(nearest > size * 0.3, `the boat got ${nearest.toFixed(1)} m from the heart of the tower at ${x.toFixed(0)},${z.toFixed(0)}, ${size.toFixed(0)} m wide`)
  }
  assert.ok(rammed >= 5, `only ${rammed} towers had open water in front`)
  assert.equal(wrecks, 0)
})
