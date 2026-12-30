import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import '../dev/santuario.hook.mjs'

const { openRig, FLOOR, outward } = await import('../dev/lair.rig.ts')
const { CENTRE, MIDDLE, SPAN, inward, footprint } = await import('../src/lair/plan.ts')
const { openCrate } = await import('../src/sanctuary/crate.ts')
const { peakHeight } = await import('../src/lair/bulk.ts')
const { clearPeak } = await import('../src/lair/woods.ts')
const { Field } = await import('../src/wings/beasts/field.ts')

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url))
const lair = JSON.parse(read('shared/lair.json'))

const BED = [0, -5]
let opened = null
const room = async () => {
  opened ??= openRig().then(async (rig) => (assert.equal(await rig.ready(), true), rig))
  return opened
}
const go = (rig, seconds, wish = {}, each) => {
  for (let i = 0; i < seconds * 60; i++) {
    rig.input(typeof wish === 'function' ? wish(i / 60) : wish)
    rig.step()
    each?.(i / 60)
  }
}
const local = ({ state }) => [...inward(state.position.x, state.position.z), state.position.y]

test('the ledge and the cave are one flat floor from the lip to the back wall', async () => {
  const { physics } = await room()
  const down = { x: 0, y: -1, z: 0 }
  for (let v = -20; v <= 56; v += 2) for (const u of [-8, 0, 8]) {
    if (Math.hypot(u - BED[0], v - BED[1]) < 12.5) continue
    const [x, z] = outward(u, v)
    const hit = physics.cast({ x, y: FLOOR + 2, z }, down, 4, 'solid')
    assert.ok(hit && Math.abs(hit.point.y - FLOOR) < 0.03, `${u},${v}: ${hit?.point.y}`)
  }
})

test('the car drives through the teeth, turns round in the cave and comes out again', async () => {
  const rig = await room()
  rig.put(0, FLOOR + 0.6, 50)
  go(rig, 1)
  go(rig, 3, { throttle: 0.5 })
  assert.ok(local(rig)[1] < 12, `still at ${local(rig)[1].toFixed(1)}`)
  rig.put(-6, FLOOR + 0.6, 6)
  let [least, most] = [Infinity, -Infinity]
  go(rig, 9, { throttle: 0.4, steer: 1 }, () => {
    const [, , y] = local(rig)
    least = Math.min(least, y)
    most = Math.max(most, y)
  })
  assert.ok(most - least < 1, `the floor is ${(most - least).toFixed(2)} m uneven`)
  rig.put(0, FLOOR + 0.6, 0, Math.PI)
  go(rig, 6, { throttle: 0.6 }, () => {})
  assert.ok(local(rig)[1] > 60 || local(rig)[2] < 70, 'it did not come out')
})

const steer = (rig, [u, v]) => {
  const { position, forward } = rig.state
  const [cu, cv] = inward(position.x, position.z)
  const [fu, fv] = inward(CENTRE.x + forward.x, CENTRE.z + forward.z)
  const [du, dv] = [u - cu, v - cv]
  return { far: Math.hypot(du, dv), turn: Math.atan2(fu * dv - fv * du, fu * du + fv * dv) }
}

test('there is room to drive round the bed both ways', async () => {
  const rig = await room()
  for (const way of [1, -1]) {
    rig.put(way * 4, FLOOR + 0.6, 24)
    go(rig, 0.5)
    const lap = Array.from({ length: 11 }, (_, i) => {
      const a = way * (0.75 + (i / 10) * 4.78)
      return [BED[0] + Math.sin(a) * 12.9, BED[1] + Math.cos(a) * 12.9]
    })
    let at = 0
    let clock = 0
    for (; clock < 70 && at < lap.length; clock += 1 / 60) {
      const { far, turn } = steer(rig, lap[at])
      if (far < 3) at++
      const fast = rig.state.speed > 6
      rig.input({ throttle: fast ? 0 : 0.45, steer: Math.max(-1, Math.min(1, turn * 1.8)) })
      rig.step()
    }
    assert.equal(at, lap.length, `lap ${way} stops at corner ${at}: ${local(rig).map((n) => n.toFixed(1))}`)
  }
})

test('the bed can be entered from the front and left again', async () => {
  const rig = await room()
  rig.put(0, FLOOR + 0.6, 18)
  go(rig, 5, () => ({ throttle: steer(rig, BED).far > 5 && rig.state.speed < 8 ? 0.6 : 0, brake: steer(rig, BED).far < 5 ? 0.6 : 0 }))
  const [u, v, y] = local(rig)
  assert.ok(Math.hypot(u, v + 5) < 8 && y > FLOOR + 0.2 && y < FLOOR + 2.4, `in bed at ${[u, v, y].map((n) => n.toFixed(1))}`)
  rig.put(0, FLOOR + 1.6, -5, Math.PI)
  go(rig, 6, { throttle: 0.7 })
  assert.ok(local(rig)[1] > 14, `still in bed at ${local(rig).map((n) => n.toFixed(1))}`)
})

test('the giant has his way in and his bed to himself', async () => {
  const raw = read('public/assets/lair/near.bin')
  const { solids } = await openCrate(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), CENTRE)
  for (const [i, { points, shape }] of solids.den.entries()) for (let k = 0; k < points.length; k += 3) {
    const [u, v] = inward(points[k], points[k + 2])
    if (shape === 'hull') assert.ok(Math.hypot((u - BED[0]) / 8.5, (v - BED[1]) / 7) > 1, `body ${i} lies in the bed at ${u.toFixed(1)}, ${v.toFixed(1)}`)
    if (points[k + 1] < FLOOR + 9 && v > 0 && shape === 'hull') assert.ok(Math.abs(u) > 3.5, `body ${i} stands in his way at ${u.toFixed(1)}, ${v.toFixed(1)}`)
  }
})

test('whoever goes over the edge lands in the snow and drives on', async () => {
  const rig = await room()
  for (const turn of [Math.PI, Math.PI * 0.82, Math.PI * 1.18]) {
    rig.put(0, FLOOR + 0.6, 34, turn)
    go(rig, 11, { throttle: 0.7 })
    const { state, ground } = rig
    assert.ok(state.position.y - ground.height(state.position.x, state.position.z) < 2, `hangs at ${state.position.y.toFixed(1)}`)
    assert.ok(state.speed > 4, `stands still after the fall with ${turn.toFixed(2)}`)
  }
})

test('nobody stays on the ribs of the mountain', async () => {
  const rig = await room()
  const stuck = []
  for (const ring of [34, 48, 62, 76]) for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + ring
    const [u, v] = [Math.sin(a) * ring, Math.cos(a) * ring]
    if (Math.abs(u) < 24 && v > -28 && v < 62) continue
    const [x, z] = outward(u, v)
    rig.put(u, Math.max(peakHeight(x, z), rig.ground.height(x, z)) + 3, v, a)
    go(rig, 14, (t) => (t < 2 ? {} : { throttle: 1, steer: Math.sin(t) * 0.5 }))
    for (let i = 0; i < 14 && rig.lair.thrill.slide.state !== 'off'; i++) go(rig, 1, { throttle: 1 })
    const { x: ax, y, z: az } = rig.state.position
    const land = Math.max(0, ...[-4, 0, 4].flatMap((i) => [-4, 0, 4].map((j) => rig.ground.height(ax + i, az + j))))
    if (y - land > 2.5) stuck.push(`${ring} ${a.toFixed(1)} at ${y.toFixed(0)}`)
  }
  assert.deepEqual(stuck, [])
})

test('the rescue puts the car back on the ledge and not on the road below', async () => {
  const rig = await room()
  rig.put(3, FLOOR + 0.6, 46)
  go(rig, 2)
  go(rig, 1.2, { throttle: 0.5 })
  const { vehicle, events } = rig
  events.emit('respawn')
  vehicle.respawn(vehicle.safe)
  go(rig, 1)
  assert.ok(Math.abs(local(rig)[2] - FLOOR) < 0.6, `at ${local(rig)[2].toFixed(1)}`)
})

test('no tree stands in the mountain, on the meadow or between the village and the jaw', () => {
  const species = JSON.parse(read('shared/vegetation.json')).species
  const { species: kinds, size } = JSON.parse(read('public/assets/terrain/plants.json'))
  const bytes = read('public/assets/terrain/plants.bin')
  const placed = {}
  let at = 0
  for (const [name, count] of kinds) {
    const rows = new Float32Array(count * 6)
    for (let i = 0; i < count; i++, at += 8) rows.set([(bytes.readUInt16LE(at) / 65535 - 0.5) * size, 45, (bytes.readUInt16LE(at + 2) / 65535 - 0.5) * size, 0, bytes[at + 5] / 128, 1], i * 6)
    placed[name] = rows
  }
  const felled = clearPeak(placed, species)
  assert.ok(felled > 200 && felled < 700, `${felled} plants went`)
  for (const [name, rows] of Object.entries(placed)) for (let i = 0; i < rows.length; i += 6) {
    assert.ok(!footprint(rows[i], rows[i + 2], 1), `${name} inside the mountain`)
    if (species[name].kind === 'tree') assert.ok(Math.hypot(rows[i] - lair.meadow.at[0], rows[i + 2] - lair.meadow.at[2]) > 27, `${name} on the meadow`)
  }
})

test('flyers find rock where the mountain is and air on the way in', async () => {
  const { Lair } = await import('../src/lair/lair.ts')
  const { stamp } = await import('../src/lair/bulk.ts')
  assert.ok(Lair)
  const ground = { height: () => 0, water: () => -100 }
  const field = await Field.open({ binary: async (path) => { const raw = read(`public/assets/${path}`); return raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) } }, ground)
  const raw = read('public/assets/lair/far.bin')
  const { meta } = await openCrate(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), { x: 0, y: 0, z: 0 })
  stamp(field, meta)
  for (const [u, y, v] of [[0, 130, -8], [40, 90, -20], [-34, 100, 0], [0, 105, 20], [0, 150, -20]]) {
    const [x, z] = outward(u, v)
    assert.ok(field.hits(x, y, z, 1, 1), `${u},${y},${v} should be rock`)
  }
  for (const [x, y, z] of lair.corridor) assert.ok(!field.hits(x, y + 4.5, z, 2.5, 3), `${x},${y},${z} should be free`)
})

test('the meshes stay light', async () => {
  const many = async (name) => {
    const raw = read(`public/assets/lair/${name}.bin`)
    const { meshes } = await openCrate(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), CENTRE)
    return Object.values(meshes).reduce((sum, { geometry }) => sum + geometry.index.count / 3, 0)
  }
  assert.ok((await many('far')) <= 3500)
  assert.ok((await many('near')) <= 32_000)
})

test('no triangle runs loose through the mountain or across the nest', async () => {
  for (const [name, reach] of [['far', 41], ['near', 31]]) {
    const raw = read(`public/assets/lair/${name}.bin`)
    const { meshes } = await openCrate(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), CENTRE)
    for (const [part, { geometry, ranges }] of Object.entries(meshes)) {
      const at = geometry.getAttribute('position')
      const list = geometry.getIndex().array
      const spot = (i) => [at.getX(i) * SPAN, at.getY(i) * SPAN + MIDDLE, at.getZ(i) * SPAN]
      for (let i = 0; i < list.length; i += 3) {
        const corners = [0, 1, 2].map((k) => spot(list[i + k]))
        const long = Math.max(...corners.map((c, k) => Math.hypot(...c.map((value, axis) => value - corners[(k + 1) % 3][axis]))))
        const flat = corners.every((c) => c[1] < FLOOR + 0.3)
        const most = part === 'den' ? (flat ? 20 : 11) : reach
        assert.ok(long < most, `${name} ${part} ${i / 3}: ${long.toFixed(1)} m at ${corners.map((c) => c.map((value) => value.toFixed(1)))}`)
      }
      for (let i = ranges.open?.[1] ?? list.length; i < list.length; i++) {
        const [u, y, v] = spot(list[i])
        assert.ok(Math.abs(u) < 27 && y > FLOOR - 5 && y < 112 && v > 8 && v < 32, `the gate leaves the mouth at ${u.toFixed(1)},${y.toFixed(1)},${v.toFixed(1)}`)
      }
    }
  }
})

test('the files stay small', () => {
  const far = read('public/assets/lair/far.bin').length
  const near = read('public/assets/lair/near.bin').length
  assert.ok(far < 60_000, `far ${far}`)
  assert.ok(far + near < 500_000, `both ${far + near}`)
})
