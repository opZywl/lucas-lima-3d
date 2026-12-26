import test from 'node:test'
import assert from 'node:assert/strict'
import { createRig } from '../dev/fisica.rig.ts'

const within = (value, low, high, label) => assert.ok(value >= low && value <= high, `${label} ${value.toFixed(4)} is outside ${low}..${high}`)
const DOWN = { x: 0, y: -1, z: 0 }
const at = (x, y, z) => ({ x, y, z })
const world = (options) => createRig({ size: 120, cell: 1, car: false, ...options })
const listen = (events, name) => {
  const heard = []
  events.on(name, (payload) => heard.push({ ...payload, position: payload.position.clone() }))
  return heard
}

test('terrain rows and columns match Ground.height everywhere', async () => {
  const height = (x, z) => 0.21 * x - 0.08 * z + 6 * Math.exp(-(((x - 30) / 12) ** 2 + ((z + 20) / 7) ** 2))
  const { physics, ground } = await world({ height })
  let worst = 0
  for (let x = -58; x <= 58; x += 3.7)
    for (let z = -58; z <= 58; z += 3.3) {
      const hit = physics.raycast(at(x, 60, z), DOWN, 120, 'terrain')
      assert.ok(hit, `no ground at ${x}, ${z}`)
      worst = Math.max(worst, Math.abs(hit.point.y - ground.height(x, z)))
    }
  within(worst, 0, 0.05, 'worst height error')
  const { normal } = physics.raycast(at(-40, 60, 40), DOWN, 120, 'terrain')
  within(normal.x / normal.y, -0.215, -0.205, 'slope along x')
  within(normal.z / normal.y, 0.075, 0.085, 'slope along z')
})

test('terrain may be a rectangle with its own sample counts', async () => {
  const { physics } = await world()
  const [columns, rows, sizeX, sizeZ] = [31, 11, 60, 200]
  const heights = new Float32Array(columns * rows)
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) heights[row * columns + column] = column * 0.1 + row * 0.5
  physics.setTerrain({ heights, columns, rows, sizeX, sizeZ })
  physics.update(1 / 60)
  const height = (x, z) => (x / sizeX + 0.5) * (columns - 1) * 0.1 + (z / sizeZ + 0.5) * (rows - 1) * 0.5
  for (const [x, z] of [[-29, -99], [29, -99], [-29, 99], [29, 99], [3.3, 41]]) within(physics.raycast(at(x, 30, z), DOWN, 60, 'terrain').point.y - height(x, z), -0.001, 0.001, `at ${x}, ${z}`)
  assert.equal(physics.raycast(at(31, 30, 0), DOWN, 60, 'terrain'), null)
  assert.throws(() => physics.setTerrain({ heights, columns: 30, rows, sizeX, sizeZ }))
})

test('rays never slip between two terrain cells', async () => {
  const { physics, ground } = await world({ height: (x, z) => Math.sin(x * 0.3) * 2 + Math.cos(z * 0.2) * 3 })
  let missed = 0
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 6000; i++) {
    const x = Math.round((random() - 0.5) * 110) + (random() - 0.5) * 1e-4
    const z = i % 2 ? Math.round((random() - 0.5) * 110) + (random() - 0.5) * 1e-4 : (random() - 0.5) * 110
    if (!physics.raycast(at(x, ground.height(x, z) + 1, z), DOWN, 3, 'wheel')) missed++
  }
  assert.equal(missed, 0)
})

test('statics of every shape stand where they were put and know their surface', async () => {
  const { physics } = await world({ surface: () => 'grass' })
  const roof = [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1, 0, 2, 0]
  const handles = physics.addStatics([
    { shape: 'box', at: [0, 1, 0], half: [2, 1, 0.5], yaw: Math.PI / 2, surface: 'stone' },
    { shape: 'cylinder', at: [10, 1.5, 0], radius: 0.5, height: 3, surface: 'metal' },
    { shape: 'ball', at: [20, 1, 0], radius: 1, surface: 'ice' },
    { shape: 'hull', at: [30, 0, 0], points: roof, surface: 'wood' },
    { shape: 'mesh', at: [40, 0, 0], points: roof, indices: [0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4], surface: 'snow' }
  ])
  physics.update(1 / 60)
  assert.equal(new Set(handles).size, 5)
  const tops = [[0, 1.8, 2, 'stone'], [10, 0, 3, 'metal'], [20, 0, 2, 'ice'], [30, 0, 2, 'wood'], [40, 0, 2, 'snow']]
  for (const [x, z, top, surface] of tops) {
    const hit = physics.raycast(at(x, 10, z), DOWN, 20)
    within(hit.point.y, top - 0.02, top + 0.02, surface)
    assert.equal(hit.surface, surface)
    assert.equal(hit.dynamic, -1)
  }
  assert.equal(physics.surfaceOf(handles[1]), 'metal')
  assert.equal(physics.raycast(at(5, 10, 5), DOWN, 20).surface, 'grass')
  physics.removeStatics([handles[0]])
  physics.update(1 / 60)
  within(physics.raycast(at(0, 10, 0), DOWN, 20).point.y, -0.01, 0.01, 'ground after removing the box')
})

test('exported biome colliders work as they are: no position, flat hulls, thin poles', async () => {
  const { physics } = await world()
  const wall = [5, 0, 5, 9, 0, 5, 9, 3, 5, 5, 3, 5]
  physics.addStatics([
    { shape: 'hull', points: [-9, 0, -9, -5, 0, -9, -9, 0, -5, -5, 0, -5, -7, 2, -7], surface: 'stone' },
    { shape: 'mesh', points: [20, 1, 20, 24, 1, 20, 24, 1, 24, 20, 1, 24, 24, 1, 24], indices: [0, 2, 1, 0, 3, 2, 0, 1, 1, 2, 4, 2], surface: 'wood' },
    { shape: 'hull', points: wall, surface: 'metal' },
    { shape: 'cylinder', at: [0, 2, 0], radius: 0.12, height: 4, surface: 'metal' },
    { shape: 'box', at: [0, 2, 20], half: [0.1, 2, 0.1], surface: 'wood' },
    { shape: 'box', at: [0, 2, 30], half: [2, 2, 0.1], surface: 'wood' }
  ])
  const top = (x, z) => physics.raycast(at(x, 20, z), DOWN, 30).point.y
  within(top(-7, -7), 1.98, 2.01, 'hull')
  within(top(22, 21), 0.99, 1.01, 'mesh')
  within(top(7, 5), 2.98, 3.02, 'flat hull')
  assert.equal(physics.clearance(at(0, 1, -3), at(0, 1, 3)), 1, 'a pole must not push the camera')
  assert.equal(physics.clearance(at(0, 1, 17), at(0, 1, 23)), 1, 'a post must not push the camera')
  assert.ok(physics.clearance(at(0, 1, 27), at(0, 1, 33)) < 0.51, 'a wall must push the camera')
  assert.ok(physics.raycast(at(0, 1, -3), at(0, 0, 1), 6), 'poles are still solid')
})

test('ray filters see only what they should', async () => {
  const { physics } = await world()
  physics.addStatics([{ shape: 'box', at: [0, 1, -10], half: [2, 1, 0.1], surface: 'stone' }, { shape: 'cylinder', at: [0, 2, -5], radius: 0.2, height: 4, surface: 'metal', slender: true }])
  physics.addDynamics([{ id: 'ball', shape: 'ball', radius: 0.5, at: [0, 0.5, -2], mass: 2, impact: 'ball' }])
  physics.update(1 / 60)
  const reach = (filter) => physics.raycast(at(0, 0.5, 5), at(0, 0, -1), 50, filter)?.distance
  within(reach('camera'), 14.85, 14.95, 'camera')
  within(reach('solid'), 9.75, 9.85, 'solid')
  within(reach('dynamic'), 6.45, 6.55, 'dynamic')
  within(reach('any'), 6.45, 6.55, 'any')
  assert.equal(reach('terrain'), undefined)
  within(physics.clearance(at(0, 0.5, 5), at(0, 0.5, -24.8)), 0.495, 0.505, 'share of the way that is clear')
  assert.equal(physics.clearance(at(0, 0.5, 5), at(0, 0.5, 0)), 1)
  assert.equal(physics.clearance(at(0, 5, 0), at(0, 5, 0)), 1)
})

test('objects sync into instance matrices, only when they moved', async () => {
  const { physics, run } = await world()
  const specs = [0, 1, 2].map((i) => ({ id: `box-${i}`, shape: 'box', half: [0.5, 0.5, 0.5], at: [i * 4, 0.5, 0], yaw: i * 0.5, mass: 10, impact: 'wood' }))
  const handles = physics.addDynamics(specs)
  const target = { handles, matrices: new Float32Array(48), positions: new Float32Array(9), quaternions: new Float32Array(12), scales: [1, 2, 3] }
  run(0.1)
  assert.equal(physics.sync(target), 3)
  within(Math.hypot(...target.matrices.slice(16, 19)), 1.999, 2.001, 'scale of the second')
  within(target.matrices[16] / 2, Math.cos(0.5) - 1e-4, Math.cos(0.5) + 1e-4, 'turn of the second')
  assert.deepEqual([...target.positions.slice(6)].map((v) => Math.round(v * 100) / 100), [8, 0.5, 0])
  run(0.5)
  assert.equal(physics.sync(target), 0)
  physics.kick('box-1', 0, 0, -40)
  run(0.2)
  assert.equal(physics.sync(target), 1)
  assert.ok(target.matrices[30] < -0.1 && target.positions[5] === target.matrices[30])
  assert.equal(target.matrices[14], 0)
})

test('sync never misses anything that moved, whatever the order of events', async () => {
  const { physics, run } = await world()
  let seed = 5
  const dice = (sides) => Math.floor(((seed = (seed * 16807) % 2147483647) / 2147483647) * sides)
  const box = (i) => ({ id: `box-${i}`, shape: 'box', half: [0.4, 0.4, 0.4], at: [(i % 10) * 3, 0.4, Math.floor(i / 10) * 3], mass: 10, impact: 'wood', sleeping: true })
  const targets = []
  const add = (count) => {
    const handles = physics.addDynamics(Array.from({ length: count }, (_, i) => box(physics.dynamics.count + i)))
    targets.push({ handles, positions: new Float32Array(count * 3) })
  }
  add(40)
  add(7)
  targets.push({ handles: [3, 44, 12, 9], positions: new Float32Array(12) })
  for (let round = 0; round < 160; round++) {
    const at = dice(physics.dynamics.count)
    const what = dice(5)
    if (what === 0) physics.kick(`box-${at}`, dice(60) - 30, 40, dice(60) - 30)
    if (what === 1) physics.reset(at)
    if (what === 2 && physics.dynamics.count < 90) add(1 + dice(5))
    if (what === 3) physics.reset(dice(physics.dynamics.count))
    if (what !== 4) run(1 / 60)
    for (const target of targets) {
      if (dice(3) === 0) continue
      physics.sync(target)
      const fresh = { handles: target.handles, positions: new Float32Array(target.positions.length) }
      physics.sync(fresh)
      assert.deepEqual([...target.positions], [...fresh.positions], `round ${round}`)
    }
  }
})

test('objects can be found, kicked, put back one by one, all together or when far', async () => {
  const { physics, run } = await world()
  const specs = [0, 1, 2, 3].map((i) => ({ id: `can-${i}`, shape: 'cylinder', radius: 0.3, height: 0.9, at: [i * 5 - 40, 0.45, 40], mass: 5, impact: 'metal' }))
  physics.addDynamics(specs)
  const spot = at(0, 0, 0)
  const drift = (i) => {
    physics.positionOf(`can-${i}`, spot)
    return Math.hypot(spot.x - specs[i].at[0], spot.y - 0.45, spot.z - 40)
  }
  const scatter = () => {
    for (let i = 0; i < 4; i++) physics.kick(`can-${i}`, 0, 14, -50 - i * 30)
    run(3)
  }
  scatter()
  for (let i = 0; i < 4; i++) assert.ok(drift(i) > 0.5, `can ${i} stayed`)
  physics.reset('can-0')
  run(0.1)
  within(drift(0), 0, 2e-3, 'can 0 after reset')
  const strayed = [1, 2, 3].map(drift)
  const limit = (strayed[0] + strayed[2]) / 2
  physics.focus.x = -30
  physics.focus.z = 40
  assert.equal(physics.resetFar(limit, 30), 0, 'nothing may vanish in front of the car')
  physics.focus.x = 400
  assert.equal(physics.resetFar(limit, 30), strayed.filter((distance) => distance > limit).length)
  physics.resetAll()
  run(0.1)
  for (let i = 0; i < 4; i++) within(drift(i), 0, 2e-3, `can ${i} after resetAll`)
  assert.equal(physics.positionOf('nobody', spot), null)
  physics.kick('nobody', 1, 1, 1)
  physics.reset('nobody')
})

test('impacts carry a kind and a force and never turn into a machine gun', async () => {
  const { physics, events, run } = await world()
  const heard = listen(events, 'impact')
  physics.addDynamics([
    { id: 'ball', shape: 'ball', radius: 0.4, at: [0, 5, 0], mass: 4, impact: 'ball', restitution: 0.7, sleeping: false },
    { id: 'crate', shape: 'box', half: [0.4, 0.4, 0.4], at: [6, 0.4, 0], mass: 20, impact: 'wood' }
  ])
  const times = []
  let most = 0
  run(6, undefined, (time) => {
    most = Math.max(most, heard.length - times.length)
    while (times.length < heard.length) times.push(time)
  })
  assert.ok(heard.length >= 3 && heard.length < 14, `${heard.length} impacts`)
  assert.ok(heard.every(({ kind, force }) => kind === 'ball' && force > 0 && force <= 1))
  assert.equal(most, 1)
  for (let i = 1; i < times.length; i++) assert.ok(times[i] - times[i - 1] > 0.12)
  assert.ok(heard[0].force > heard[2].force, 'each bounce is quieter')
  within(Math.abs(heard[0].position.y), 0, 0.1, 'contact height')
  heard.length = 0
  run(3)
  assert.equal(heard.length, 0, 'things at rest are silent')
})

test('things float or sink as their material says and splash when they fall in', async () => {
  const { physics, events, run } = await world({ height: () => -5, water: () => 0 })
  physics.setWaves(() => 0)
  const heard = listen(events, 'splash')
  const box = (id, x, impact, extra) => ({ id, shape: 'box', half: [0.5, 0.5, 0.5], at: [x, 2, 0], mass: 200, impact, sleeping: false, ...extra })
  physics.addDynamics([box('wood', 0, 'wood'), box('light', 5, 'plastic'), box('half', 10, 'wood', { sinkRatio: 0.5 }), box('steel', 15, 'metal')])
  const spot = at(0, 0, 0)
  const height = (id) => physics.positionOf(id, spot).y
  run(12)
  within(height('half'), -0.1, 0.1, 'half sunk')
  within(height('wood'), -0.4, 0.05, 'wood')
  assert.ok(height('light') > height('wood'), 'plastic rides higher than wood')
  within(height('steel'), -4.55, -4.45, 'steel lies on the bottom')
  assert.equal(heard.length, 4)
  assert.ok(heard.every(({ force, position }) => force > 0.05 && force <= 0.3 && Math.abs(position.y) < 0.01))
})

test('waves rock what floats and a current carries it away', async () => {
  const { physics, run } = await world({ height: () => -5, water: () => 0 })
  physics.addDynamics([{ id: 'raft', shape: 'box', half: [0.8, 0.15, 0.8], at: [0, 0.2, 0], mass: 60, impact: 'wood', sleeping: false }])
  physics.setWaves((x, _z, time) => Math.sin(time * 1.5 + x) * 0.25, (_x, _z, out) => void (out.x = 0.8))
  const spot = at(0, 0, 0)
  run(3)
  let low = 9
  let high = -9
  run(6, undefined, () => {
    const { y } = physics.positionOf('raft', spot)
    low = Math.min(low, y)
    high = Math.max(high, y)
  })
  within(high - low, 0.25, 0.8, 'rise and fall')
  within(physics.positionOf('raft', spot).x, 3, 8, 'metres downstream')
})

test('people nudge light things and leave heavy ones', async () => {
  const { physics, run } = await world()
  physics.addDynamics([
    { id: 'ball', shape: 'ball', radius: 0.25, at: [0, 0.25, -2], mass: 1, impact: 'ball' },
    { id: 'safe', shape: 'box', half: [0.5, 0.5, 0.5], at: [3, 0.5, -2], mass: 400, impact: 'metal' }
  ])
  assert.equal(physics.addWalkers(2), 0)
  run(3, () => {}, (time) => {
    for (const i of [0, 1]) physics.setWalker(i, i * 3, 0, -time * 1.2)
  })
  const spot = at(0, 0, 0)
  assert.ok(physics.positionOf('ball', spot).z < -3)
  assert.equal(physics.positionOf('safe', spot).z, -2)
})

test('people only have a body while something loose is near, and it stops a fast ball', async () => {
  for (const fps of [30, 75, 144]) {
    const { physics } = await world()
    physics.addDynamics([{ id: 'ball', shape: 'ball', radius: 0.3, at: [0, 0.3, 12], mass: 4, impact: 'ball' }])
    physics.addWalkers(3)
    const run = (seconds, each = () => {}) => {
      for (let i = 0; i < seconds * fps; i++) {
        for (const k of [0, 1, 2]) physics.setWalker(k, k * 9 - 9, 0, -10)
        physics.update(1 / fps)
        each()
      }
    }
    run(1)
    assert.equal(physics.walkers.solid, 0, `${fps} fps: nobody has a body while the ball sleeps`)
    const spot = at(0, 0, 0)
    let least = 9
    let most = 0
    physics.kick('ball', 0, 0, -4 * 24)
    run(4, () => {
      least = Math.min(least, physics.positionOf('ball', spot).z)
      most = Math.max(most, physics.walkers.solid)
    })
    within(least, -9.9, -9, `${fps} fps: the ball turns back at the person`)
    assert.equal(most, 1, `${fps} fps: only the person near the ball`)
    run(4)
    let stirred = 0
    run(6, () => (stirred = Math.max(stirred, physics.dynamics.awake)))
    assert.equal(stirred, 0, `${fps} fps: the ball sleeps at the feet of the person`)
    physics.kick('ball', 0, 0, 4 * 24)
    run(8)
    assert.equal(physics.walkers.solid, 0, `${fps} fps: and nobody has a body once the ball is gone`)
  }
})

test('the car stops softly for somebody at low speed, forwards and backwards', async () => {
  const { physics, vehicle, state, run } = await createRig({ size: 400, cell: 8 })
  physics.addWalkers(1)
  for (const way of [1, -1])
    for (const kmh of [6, 14, 20]) {
      const person = -way * 14
      vehicle.respawn({ x: 0, z: 0, speed: (way * kmh) / 3.6 })
      let gap = 99
      let harsh = 0
      let last = state.speed
      run(12, (car) => {
        physics.setWalker(0, 0.2, 0, person)
        const push = Math.min(0.6, Math.max(0, (kmh - Math.abs(car.speed) * 3.6) * 0.2))
        return way > 0 ? { throttle: push } : { brake: push }
      }, () => {
        gap = Math.min(gap, Math.abs(state.position.z - person) - 2.08)
        harsh = Math.max(harsh, (last - state.speed) * 60)
        last = state.speed
      })
      const label = `${way > 0 ? 'forward' : 'reverse'} ${kmh} km/h`
      within(gap, 0.2, 1.2, `${label}: distance kept`)
      within(harsh, 0, 80, `${label}: braking`)
      within(state.speed, 0, 0.1, `${label}: speed left`)
    }
})

test('parts hook into every step and every frame until detached', async () => {
  const { physics } = await world()
  const calls = { before: 0, after: 0, frame: 0 }
  let alpha = -1
  const detach = physics.attach({ before: () => calls.before++, after: () => calls.after++, frame: (share) => void (calls.frame++, (alpha = share)) })
  physics.update(1 / 60)
  assert.deepEqual(calls, { before: 2, after: 2, frame: 1 })
  physics.update(1 / 200)
  assert.deepEqual(calls, { before: 2, after: 2, frame: 2 })
  within(alpha, 0.59, 0.61, 'share of the next step')
  physics.update(5)
  assert.ok(calls.before <= 10, 'a long pause must not be simulated in one go')
  detach()
  physics.update(1 / 60)
  assert.equal(calls.frame, 3)
})
