import assert from 'node:assert/strict'
import test from 'node:test'
import { hullOf } from '../src/content/motion/hull.ts'
import { plan, wets } from '../src/content/motion/plan.ts'
import { Gales, galeAt, PACE } from '../src/content/motion/gale.ts'
import { Surf, draw } from '../src/content/motion/surf.ts'
import { Bobber, Runner, Still } from '../src/content/motion/units.ts'

const size = { low: { x: -0.7, y: -0.3, z: -2 }, high: { x: 0.7, y: 0.6, z: 2 }, radius: 2.2, rim: 0.45 }
const sizes = new Map([['boat', size], ['lamp', { ...size, rim: undefined }], ['cart', size]])
const calm = { windX: 1, windZ: 0, wind: 1, carX: 0, carY: 0, carZ: 0, carVX: 0, carVZ: 0, carSpeed: 0, calm: false, gales: [], water: () => 0, still: () => 0, ground: () => 0, seconds: 0 }
const wavy = { ...calm, water: (x, z, time) => 0.6 * Math.sin(x * 0.13 - time * 1.1) + 0.2 * Math.sin(z * 0.4 + time * 1.7) }

const sail = (unit, stage, seconds, watch) => {
  const matrices = new Float32Array(16)
  unit.slots.push({ herd: { matrices }, index: 0 })
  for (let time = 0; time < seconds; time += 1 / 60) {
    unit.step(1 / 60, time, stage)
    watch(matrices, time)
  }
}

test('a moored boat rides the waves and keeps its rim dry', () => {
  const [{ unit }] = plan({ movers: [{ name: 'a', kind: 'bob', protos: ['boat'], at: [10, 0, 5], yaw: 0.7 }], instances: {} }, sizes)
  assert.ok(unit instanceof Bobber)
  let low = Infinity
  let high = -Infinity
  let wettest = -Infinity
  sail(unit, wavy, 60, (m, time) => {
    low = Math.min(low, m[13])
    high = Math.max(high, m[13])
    if (time < 1) return
    for (const [x, z] of [[0, -1.44], [0, 1.44], [0.5, 0], [-0.5, 0]]) {
      const at = [m[0] * x + m[4] * 0.45 + m[8] * z + m[12], m[1] * x + m[5] * 0.45 + m[9] * z + m[13], m[2] * x + m[6] * 0.45 + m[10] * z + m[14]]
      wettest = Math.max(wettest, wavy.water(at[0], at[2], time) - at[1])
    }
  })
  assert.ok(high - low > 0.8, `${low} ${high}`)
  assert.ok(wettest < 0, `${wettest}`)
})

test('a boat on a route follows the water and one without water stays on its line', () => {
  const route = { name: 'b', kind: 'path', protos: ['boat'], points: [[0, 0, 0], [40, 0, 0], [40, 0, 30], [0, 0, 30]], closed: true, speed: 3, follow: 'water' }
  const [{ unit }] = plan({ movers: [route], instances: {} }, sizes)
  assert.ok(unit instanceof Runner)
  let worst = 0
  sail(unit, wavy, 40, (m, time) => {
    if (time > 2) worst = Math.max(worst, Math.abs(m[13] - wavy.water(m[12], m[14], time)))
  })
  assert.ok(worst < 0.45, `${worst}`)
  const [{ unit: dry }] = plan({ movers: [route], instances: {} }, sizes)
  sail(dry, { ...calm, water: () => -Infinity }, 5, (m) => assert.ok(Math.abs(m[13]) < 0.2 && Number.isFinite(m[0])))
})

test('small routes share a herd and long ones do not disturb them', () => {
  const ring = (name, x, z, r) => ({ name, kind: 'path', protos: ['cart'], closed: true, points: Array.from({ length: 8 }, (_, i) => [x + Math.cos((i / 8) * 6.2832) * r, 0, z + Math.sin((i / 8) * 6.2832) * r]) })
  const planned = plan({ movers: [ring('a', 20, 20, 6), ring('b', 40, 30, 8), ring('c', 20, 20, 160)], instances: {} }, sizes)
  assert.equal(planned.length, 3)
  assert.equal(planned[0].group, planned[1].group)
  assert.notEqual(planned[0].group, planned[2].group)
  const [x, , z, reach] = planned[2].unit.range(2)
  assert.ok(Math.hypot(x - 20, z - 20) < 3 && reach > 160 && reach < 240)
})

test('a mover without a place takes over the placed copies and the rest stand still', () => {
  const instances = { lamp: [[0, 1, 0, 0.3, 1, 0.8], [90, 1, 0, 0, 1, 1]], cart: [[5, 0, 5, 0, 2, 1]], tree: [[1, 1, 1, 0, 1, 1]] }
  const movers = [
    { name: 'a', kind: 'swing', protos: ['lamp'] },
    { name: 'b', kind: 'path', protos: ['cart'], points: [[0, 0, 0], [20, 0, 0]], count: 2, speed: 2 }
  ]
  const planned = plan({ movers, instances }, sizes)
  assert.equal(planned.length, 5)
  assert.equal(planned.filter(({ unit }) => unit instanceof Still).length, 1)
  assert.notEqual(planned[0].group, planned[1].group)
  assert.equal(planned[0].tint, 0.8)
})

test('strange movers are survived', () => {
  const movers = [
    { name: 'a', kind: 'dance', protos: ['lamp'], at: [0, 0, 0] },
    { name: 'b', kind: 'path', protos: ['cart'], points: 'nowhere' },
    { name: 'c', kind: 'swing', protos: ['unknown'], at: [0, 0, 0] },
    { name: 'd', kind: 'swing', protos: null },
    { name: 'e', kind: 'path', protos: ['cart'], points: [[0, 0, 0], [0, 0, 0]] }
  ]
  const planned = plan({ movers, instances: {} }, sizes)
  for (const { unit } of planned) sail(unit, calm, 1, (m) => assert.ok(m.every(Number.isFinite)))
  assert.equal(wets({ name: '', protos: [], kind: 'bob' }), true)
  assert.equal(wets({ name: '', protos: [], kind: 'path' }), false)
})

const shell = (rows) => {
  const spots = rows.flat()
  return { positions: { count: spots.length, getX: (i) => spots[i][0], getY: (i) => spots[i][1], getZ: (i) => spots[i][2] }, index: null }
}

function tub(deck) {
  const rows = []
  const n = 40
  const at = (i, k, y) => [Math.cos((i / n) * Math.PI * 2) * 0.7 * k, y, Math.sin((i / n) * Math.PI * 2) * 2 * k]
  for (let i = 0; i < n; i++) {
    rows.push([at(i, 0.7, -0.2), at(i + 1, 0.7, -0.2), at(i + 1, 1, 0.5)], [at(i, 0.7, -0.2), at(i + 1, 1, 0.5), at(i, 1, 0.5)])
    rows.push([[0, deck, 0], at(i, deck > 0.4 ? 1 : 0.7, deck), at(i + 1, deck > 0.4 ? 1 : 0.7, deck)])
  }
  return shell(rows)
}

test('an open hull gets a rim and a lid, a closed one only the rim', () => {
  const open = hullOf([tub(-0.2)], 2, 0.7, -0.2)
  assert.ok(Math.abs(open.rim - 0.5) < 0.05)
  assert.ok(open.lid && open.lid.length % 9 === 0)
  const closed = hullOf([tub(0.5)], 2, 0.7, -0.2)
  assert.equal(closed.lid, null)
  assert.equal(hullOf([shell([[[0, 0, 0], [0.1, 0, 0], [0, 0.1, 0]]])], 2, 0.7, 0).lid, null)
})

test('the surf rolls near the coast and is silent far out', () => {
  const flat = (r, g) => ({ width: 4, height: 4, data: new Uint8Array(64).map((_, i) => [r, g, 0, 255][i % 4]), flipped: false })
  const noise = { width: 8, height: 8, data: new Uint8Array(256).fill(120), flipped: false }
  const near = new Surf(flat(100, 255), noise, 1000)
  const heights = Array.from({ length: 300 }, (_, i) => near.height(10, 20, i * 0.1))
  assert.ok(Math.max(...heights) > 0.3 && Math.max(...heights) < 1.1)
  assert.ok(Math.min(...heights) > -0.2)
  assert.equal(new Surf(flat(255, 255), noise, 1000).height(10, 20, 3), 0)
  assert.equal(new Surf(flat(100, 0), noise, 1000).height(10, 20, 3), 0)
  for (let i = 0; i < 50; i++) assert.ok(draw(i) >= 0 && draw(i) <= 1)
})

const steps = (unit, stage, seconds, change = () => {}) => {
  const matrices = new Float32Array(16)
  unit.slots.push({ herd: { matrices }, index: 0 })
  const before = new Float32Array(16)
  let far = 0
  let turned = 0
  for (let time = 0; time < seconds; time += 1 / 60) {
    change(stage, time)
    unit.step(1 / 60, time, stage)
    if (time > 0) {
      far = Math.max(far, Math.hypot(matrices[12] - before[12], matrices[13] - before[13], matrices[14] - before[14]))
      for (const k of [0, 2, 8, 10]) turned = Math.max(turned, Math.abs(matrices[k] - before[k]))
    }
    before.set(matrices)
  }
  return { far, turned }
}

test('a gale travels outwards, pushes away from its middle and dies', () => {
  const gales = new Gales()
  gales.blow(0, 0, 40, 1, 10)
  const push = { x: 0, z: 0, power: 0 }
  const arrive = 20 / PACE
  assert.equal(galeAt(gales.live, 10 + arrive - 0.05, 20, 0, push).power, 0)
  galeAt(gales.live, 10 + arrive + 0.05, 20, 0, push)
  assert.ok(push.x > 0.3 && Math.abs(push.z) < 1e-9)
  assert.equal(galeAt(gales.live, 10 + arrive + 0.05, 60, 0, push).power, 0)
  gales.settle(12)
  assert.equal(gales.live.length, 0)
  for (let i = 0; i < 20; i++) gales.blow(i, 0, 10, 1, 12)
  assert.ok(gales.live.length <= 6)
})

test('nothing leaps when the wind changes late in the game', () => {
  const kinds = [
    { kind: 'drift', radius: 8, height: 2, speed: 0.6 },
    { kind: 'swing' },
    { kind: 'spin', axis: 'z', speed: 0.7 }
  ]
  for (const kind of kinds) {
    const [{ unit }] = plan({ movers: [{ name: 'a', protos: ['lamp'], at: [10, 5, 5], ...kind }], instances: {} }, sizes)
    const { far, turned } = steps(unit, { ...calm }, 1200, (stage, time) => {
      stage.wind = 1 + Math.sin(time * 0.43) * 0.22 + Math.sin(time * 1.31 + 2) * 0.12
      stage.windX = Math.cos(time * 0.07)
      stage.windZ = Math.sin(time * 0.07)
    })
    assert.ok(far < 0.12, `${kind.kind} ${far}`)
    assert.ok(turned < 0.12, `${kind.kind} ${turned}`)
  }
})

test('a shuttle rests at both ends and never flips around', () => {
  const [{ unit }] = plan({ movers: [{ name: 'a', kind: 'path', protos: ['cart'], points: [[0, 0, 0], [60, 10, 0]], bounce: true, speed: 5 }], instances: {} }, sizes)
  const { far, turned } = steps(unit, { ...calm }, 80)
  assert.ok(far > 0.03 && far < 0.35, `${far}`)
  assert.ok(turned < 0.1, `${turned}`)
})
