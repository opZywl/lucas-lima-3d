import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import '../dev/dragoes.hook.mjs'

const { inside, openAir, toEdge } = await import('../dev/voo.air.mjs')
const { openPack } = await import('../src/ether/pack.ts')
const { Stag } = await import('../src/ether/stag/stag.ts')
const { LEVEL, STANDS } = await import('../src/ether/stag/plan.ts')
const { AIR, GATHER, REACH } = await import('../src/ether/stag/leap.ts')
const { ready, roomy } = await import('../src/ether/stag/chance.ts')
const { Manners } = await import('../src/ether/stag/manners.ts')
const { Waves } = await import('../src/ether/stag/waves.ts')
const { Shins } = await import('../src/ether/stag/shins.ts')
const { Griffin } = await import('../src/ether/griffin/griffin.ts')
const { Day } = await import('../src/ether/griffin/day.ts')
const { seeded } = await import('../src/wings/math.ts')
const { PACE } = await import('../src/physics/pace.ts')

const read = async (name) => {
  const raw = readFileSync(`public/assets/ether/${name}.bin`)
  return openPack(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))
}
const pack = await read('stag')
const wild = await read('griffin')
const layout = JSON.parse(readFileSync('shared/layout.json'))
const [{ shore }] = layout.meres
const rail = layout.rails[0].points
const DT = 1 / 60
const GAUGE = 4.7
const SPARE = 2
const free = { due: null, flight: null, x: 1e4, y: 0, z: 1e4, carried: false }
const born = () => {
  const stag = new Stag(pack.bones)
  stag.path.eager = true
  return stag
}
const poised = (stand) => {
  const stag = born()
  stag.path.route = 'tour'
  stag.path.along = stag.path.stands[stand]
  stag.path.at(0, stag.here)
  stag.feet.stand(stag.here)
  stag.clear = () => true
  stag.force('ready')
  while (stag.act !== 'leap') stag.step(DT)
  return stag
}
const railNear = (x, z) => {
  let best = [Infinity, 0]
  for (let i = 1; i < rail.length; i++) {
    const [ax, ay, az] = rail[i - 1]
    const [bx, by, bz] = rail[i]
    const [dx, dz] = [bx - ax, bz - az]
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
    const far = Math.hypot(x - ax - dx * t, z - az - dz * t)
    if (far < best[0]) best = [far, ay + (by - ay) * t]
  }
  return best
}
const PARTS = [['hoofR', 2.3, 0, -8.5], ['hoofL', -2.3, 0, -8.5], ['toeR', 2.5, 0, 8], ['toeL', -2.5, 0, 8], ['shankR', 2.35, 8.7, -7.6], ['shankL', -2.35, 8.7, -7.6], ['hockR', 2.55, 9.2, 10.2], ['hockL', -2.55, 9.2, 10.2], ['chest', 0, 15.4, -5], ['loin', 0, 16.4, 2], ['hips', 0, 17, 8], ['tail2', 0, 19, 14], ['head', 0, 29.4, -20.6]]

test('ether leap: the long round and the ring stay in the lake and cross the viaduct only in the air', () => {
  const { path } = born()
  const at = { x: 0, z: 0, yaw: 0 }
  const jumps = Object.values(path.stands).map((from) => [from - 0.5, from + REACH + 0.5])
  for (const route of ['tour', 'ring'])
    for (let s = 0; s < path.ways[route].length; s += 0.5) {
      const leaping = route === 'tour' && jumps.some(([from, to]) => s > from && s < to)
      path.ways[route].at(s, at)
      assert.ok(inside(shore, at.x, at.z), `${route} ${s}: on land`)
      assert.ok(toEdge(shore, at.x, at.z) > 6.4, `${route} ${s}: ${toEdge(shore, at.x, at.z).toFixed(1)} m from the shore`)
      if (leaping) continue
      for (const back of [-11, 0, 12]) assert.ok(railNear(at.x - Math.sin(at.yaw) * back, at.z - Math.cos(at.yaw) * back)[0] > 4.4, `${route} ${s}: ${railNear(at.x, at.z)[0].toFixed(1)} m from the rail`)
    }
})

test('ether leap: he clears the viaduct and the train by two metres and touches nothing', async () => {
  const p = [0, 0, 0]
  const air = await openAir({ fine: Object.values(STANDS).flatMap(({ at, way }) => [0, 14, 28, 42, 56].map((far) => [at[0] + way[0] * far, at[1] + way[1] * far, 15])) })
  for (const stand of ['south', 'north']) {
    const stag = poised(stand)
    const { bones } = stag
    const over = []
    let least = Infinity
    const hits = []
    while (stag.act === 'leap') {
      stag.step(DT)
      const { time } = stag.leap
      for (const [bone, x, y, z] of PARTS) {
        bones.spot(bones.index(bone), x, y, z, p)
        const [far, high] = railNear(p[0], p[2])
        if (time > -0.4 && time < AIR + 0.4 && far < 2.4) {
          least = Math.min(least, p[1] - high - GAUGE)
          over.push(time)
        }
        if (p[1] > LEVEL + 1 && !air.bare(p[0], p[1], p[2], 0.3)) hits.push(`${bone} ${time.toFixed(2)} ${p.map((v) => v.toFixed(1))}`)
      }
    }
    if (process.env.SHOW) console.log(stand, 'over the train by', least.toFixed(2), 'from', Math.min(...over).toFixed(2), 'to', Math.max(...over).toFixed(2), hits.length)
    assert.ok(over.length > 20)
    assert.ok(least > SPARE, `${stand}: ${least.toFixed(2)} m above the train`)
    assert.equal(hits.length, 0, hits.slice(0, 5).join(' | '))
  }
})

test('ether leap: he waits for the train, for the griffin and for whoever is in the way', () => {
  const due = (seconds) => ({ ...free, due: () => seconds })
  assert.ok(ready('south', free, 6))
  assert.ok(ready('south', due(2.7), 6))
  assert.ok(!ready('south', due(20), 6))
  assert.ok(ready('south', due(20), 99))
  assert.ok(ready('south', due(88), 6))
  const { at, way } = STANDS.south
  const land = { x: at[0] + way[0] * REACH, z: at[1] + way[1] * REACH, y: LEVEL }
  assert.ok(!ready('south', { ...due(2.7), ...land }, 200), 'the car is where he lands')
  assert.ok(ready('south', { ...due(2.7), ...land, x: land.x + 24 }, 6))
  const aboard = { ...due(2.7), x: 222, y: 26, z: 115 }
  assert.ok(ready('south', aboard, 6), 'riding the train below him is the best seat')
  assert.ok(!ready('south', { ...aboard, carried: true }, 6), 'nobody is carried through him')
})

test('ether leap: griffin and stag never meet in the air in two hours', () => {
  const stag = born()
  const griffin = new Griffin(wild.bones, wild.fold, wild.quills)
  const day = new Day(griffin, seeded(11))
  const scene = { ...free }
  stag.clear = (waited) => ready(stag.path.stand, scene, waited)
  const guest = { x: 1e4, y: 0, z: 1e4 }
  const p = [0, 0, 0]
  let least = Infinity
  let leaps = 0
  let was = ''
  let longest = 0
  for (let i = 0; i < (120 * 60) / DT; i++) {
    scene.flight = griffin.aloft ? griffin.trip : null
    if (stag.act === 'leap') day.hold = 1
    stag.step(DT)
    day.step(DT, guest)
    if (stag.act === 'leap' && was !== 'leap') leaps++
    was = stag.act
    if (stag.act === 'ready') longest = Math.max(longest, stag.clock)
    if (!griffin.aloft || i % 6) continue
    for (const [name, x, y, z] of [['head', 0, 40, -14], ['head', 9, 44, -8], ['head', -9, 44, -8], ['chest', 0, 21, -3]]) {
      stag.bones.spot(stag.bones.index(name), x, y, z, p)
      least = Math.min(least, Math.hypot(griffin.here.x - p[0], griffin.here.y + 3 - p[1], griffin.here.z - p[2]))
    }
  }
  if (process.env.SHOW) console.log(leaps, 'leaps, nearest', least.toFixed(1), 'm, longest wait', longest.toFixed(0), 's')
  assert.ok(leaps > 30, `${leaps} leaps`)
  assert.ok(least > 11, `${least.toFixed(1)} m between them`)
  assert.ok(longest < 110)
})

test('ether leap: his ring lifts a boat once and pushes it out, the rest stays still', () => {
  const waves = new Waves()
  const v = { x: 0, y: 0, z: 0 }
  const body = { linvel: () => v, setLinvel: (next) => Object.assign(v, next) }
  waves.start(0, 0, 2.6)
  let hits = 0
  for (let i = 0; i < 60 * 5; i++) hits += waves.step(DT, 30, LEVEL, 0, true, body) > 0 ? 1 : 0
  assert.equal(hits, 1)
  assert.ok(v.x > 1 && v.x < 4 && Math.abs(v.z) < 0.01 && v.y > 2 && v.y < 6.5, JSON.stringify(v))
  waves.start(0, 0, 2.6)
  for (let i = 0; i < 60 * 5; i++) assert.equal(waves.step(DT, 30, LEVEL, 0, false, body), 0)
})

test('ether leap: a leg pushes the car aside, never holds it and never throws it', () => {
  const stag = born()
  const { bones, limbs } = stag
  const hoof = limbs[0].ids[3] * 3
  const [hx, hz] = [bones.wp[hoof], bones.wp[hoof + 2]]
  for (const speed of [4, 14, 30])
    for (const miss of [0, 0.8, -1.6]) {
      const shins = new Shins()
      const car = { x: hx - 12, y: LEVEL + 0.6, z: hz + miss }
      const v = { x: speed / PACE, y: 0, z: 0 }
      let spin = 0
      const body = {
        mass: () => 1200,
        linvel: () => v,
        angvel: () => ({ x: 0, y: spin, z: 0 }),
        applyImpulseAtPoint: (push, point) => {
          v.x += push.x / 1200
          v.y += push.y / 1200
          v.z += push.z / 1200
          spin += ((point.z - car.z) * push.x - (point.x - car.x) * push.z) / 2600
        }
      }
      let near = Infinity
      let fast = 0
      for (let i = 0; i < 60 * 6; i++) {
        shins.step(DT, bones, [limbs[0]], car, { x: 1, y: 0, z: 0 }, body)
        spin *= 0.96
        car.x += v.x * PACE * DT
        car.z += v.z * PACE * DT
        near = Math.min(near, Math.hypot(car.x - hx, car.z - hz))
        fast = Math.max(fast, Math.hypot(v.x, v.z) * PACE)
        assert.ok(v.y < 3)
      }
      assert.ok(near > 0.7, `${speed} m/s: ${near.toFixed(2)} m from the bone`)
      assert.ok(fast < speed + 3)
      assert.ok(Math.hypot(car.x - hx, car.z - hz) > 3 && Math.hypot(v.x, v.z) > 0.12, `${speed} ${miss}: held at ${Math.hypot(car.x - hx, car.z - hz).toFixed(1)} m, ${Math.hypot(v.x, v.z).toFixed(2)}`)
    }
})

test('ether leap: he blesses who waits in front, bows to flashed lights and sings back', () => {
  const stag = born()
  const manners = new Manners(stag)
  const met = new Set()
  const tell = stag.cue
  stag.cue = (cue, ...rest) => {
    met.add(cue)
    tell(cue, ...rest)
  }
  const run = (seconds, visitor) => {
    for (let i = 0; i < seconds * 60; i++) {
      manners.step(DT, visitor)
      Object.assign(stag.sense, { x: visitor.x, y: visitor.y, z: visitor.z, near: true })
      stag.step(DT)
      if (['bless', 'bow', 'sing'].includes(stag.act)) met.add(stag.act)
    }
  }
  const front = (far) => ({ x: stag.here.x - Math.sin(stag.here.yaw) * far, y: LEVEL + 0.6, z: stag.here.z - Math.cos(stag.here.yaw) * far, speed: 0, lights: false })
  stag.path.eager = false
  run(8, { ...front(60) })
  const guest = front(24)
  run(16, guest)
  assert.ok(met.has('bless'), [...met].join(' '))
  stag.force('stand')
  run(1, guest)
  run(2, { ...guest, lights: true })
  assert.ok(met.has('bow'), [...met].join(' '))
  stag.force('stand')
  manners.honk(guest)
  run(3, guest)
  assert.ok(met.has('sing') && met.has('call'), [...met].join(' '))
})

test('ether leap: nobody lands on a car on the water', () => {
  assert.ok(!roomy('north', { ...free, x: STANDS.north.at[0] + STANDS.north.way[0] * 48, y: LEVEL + 0.5, z: STANDS.north.at[1] + STANDS.north.way[1] * 48 }))
  assert.ok(GATHER > 2)
})
