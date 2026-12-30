import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createIsland, layout } from '../dev/fisica.island.ts'
import { createRig } from '../dev/fisica.rig.ts'
import { ROLES } from '../src/blast/cast.ts'

const DT = 1 / 60
const HAIR = 0.001
const TIDY = 90
const BEACH = { x: 142, z: 318 }
const within = (value, low, high, label) => assert.ok(value >= low && value <= high, `${label} ${value.toFixed(3)} is outside ${low}..${high}`)
const crate = (id, x, y, z) => ({ id, shape: 'box', half: [0.5, 0.5, 0.5], at: [x, y, z], mass: 20, impact: 'wood', sleeping: true })

const steer = (physics) => {
  const at = { x: 0, y: 1, z: 0 }
  for (const axis of ['x', 'y', 'z']) Object.defineProperty(physics.focus, axis, { get: () => at[axis], set() {} })
  const { dynamics } = physics
  const home = dynamics.bodies.map((body) => ({ ...body.translation() }))
  const strays = () =>
    dynamics.bodies.flatMap((body, i) => {
      const { x, y, z } = body.translation()
      const far = Math.hypot(x - home[i].x, y - home[i].y, z - home[i].z)
      return far > HAIR ? [`${dynamics.ids[i]} ${(far * 1000).toFixed(0)} mm`] : []
    })
  let most = 0
  const stay = (seconds, each) => {
    for (let t = 0; t < seconds; t += DT) {
      physics.update(DT)
      most = Math.max(most, dynamics.awake)
      each?.()
    }
  }
  const go = (x, z, pace, each) => {
    const from = { ...at }
    const steps = Math.max(1, Math.round(Math.hypot(x - from.x, z - from.z) / (pace * DT)))
    for (let k = 1; k <= steps; k++) {
      at.x = from.x + ((x - from.x) * k) / steps
      at.z = from.z + ((z - from.z) * k) / steps
      stay(DT / 2, each)
    }
  }
  const jump = (x, z) => {
    at.x = x
    at.z = z
  }
  return { go, jump, stay, strays, awake: () => most }
}

const rack = async (wide = 9, tall = 3) => {
  const { physics } = await createRig({ size: 4000, cell: 40, car: false })
  const list = []
  for (let level = 0; level < tall; level++) for (let i = 0; i < wide; i++) list.push(crate(`${level}/${i}`, (i - (wide - 1) / 2) * 1.02, 0.5 + level * 1.001, 0))
  physics.addDynamics(list)
  return { physics, dynamics: physics.dynamics, ...steer(physics) }
}

test('a drive along every road wakes nothing the car does not touch, neither bomb nor pile', async () => {
  const { physics } = await createIsland({ loose: true })
  const { seats } = JSON.parse(readFileSync(new URL('../shared/blast.json', import.meta.url), 'utf8'))
  physics.addDynamics(seats.map(([kind, x, y, z, yaw], i) => ({ id: `${kind}/${i}`, ...ROLES[kind], restitution: 0.25, at: [x, y, z], yaw, sleeping: true })))
  const { go, jump, stay, strays, awake } = steer(physics)
  for (const { points } of Object.values(layout.roads)) {
    jump(points[0][0], points[0][2])
    stay(0.2)
    for (const [x, , z] of points) go(x, z, 40)
  }
  assert.deepEqual(strays(), [], 'things that moved by themselves')
  assert.equal(awake(), 0, 'things awake at once')
  jump(BEACH.x, BEACH.z)
  stay(3)
  assert.equal(awake(), 0, 'dry things on the beach that the sea keeps awake')
})

test('the edge of the simulation never cuts a pile in two', async () => {
  for (const pace of [4, 15, 45]) {
    const { dynamics, go, jump, stay, strays, awake } = await rack()
    jump(-140, 18)
    stay(0.2)
    let cut = 0
    let on = 0
    go(140, 18, pace, () => {
      const count = dynamics.bodies.filter((body) => body.isEnabled()).length
      on = Math.max(on, count)
      if (count && count < dynamics.count) cut++
    })
    assert.equal(on, dynamics.count, `crates in the simulation when the car is beside them at ${pace} m/s`)
    assert.equal(cut, 0, `pictures with half a pile at ${pace} m/s`)
    assert.deepEqual(strays(), [], `crates that moved at ${pace} m/s`)
    assert.equal(awake(), 0, `crates awake at ${pace} m/s`)
  }
})

test('things in a long row are not all one pile', async () => {
  const { dynamics, jump, stay } = await rack(40, 1)
  jump(-90, 0)
  stay(0.2)
  const on = dynamics.bodies.filter((body) => body.isEnabled()).length
  within(on, 1, 30, 'crates of a row of forty that wake up with its first')
})

test('a blast on the very step a pile comes back throws it as high as any other', async () => {
  const fly = async (late) => {
    const { physics, dynamics, jump, stay } = await rack(3, 2)
    jump(300, 0)
    stay(0.5)
    jump(0, 8)
    if (late) stay(late)
    else physics.attend(1)
    physics.blast({ x: 0.3, y: 0, z: 1 }, 8, 8)
    const high = dynamics.bodies.map(() => 0)
    stay(3, () => dynamics.bodies.forEach((body, i) => (high[i] = Math.max(high[i], body.translation().y))))
    return Math.max(...high)
  }
  const usual = await fly(1)
  within(usual, 2, 8, 'metres a crate rises')
  within((await fly(0)) / usual, 0.8, 1.25, 'share of that on the step of the return')
})

test('a pile knocked over and left in mid-air is whole when the car comes back', async () => {
  const { physics, jump, stay, strays } = await rack()
  jump(0, 8)
  stay(0.3)
  physics.blast({ x: 0.4, y: 0, z: 0.8 }, 8, 8)
  stay(0.3)
  assert.ok(strays().length > 9, 'the blast broke the pile')
  jump(1500, 0)
  stay(0.5)
  physics.tidy(TIDY)
  jump(40, 0)
  stay(2)
  assert.deepEqual(strays(), [], 'crates out of place after the return')
})

test('half a pile is never put back', async () => {
  const { physics, dynamics, go, jump, stay, strays } = await rack()
  jump(0, 8)
  stay(0.3)
  physics.blast({ x: 0.4, y: 0, z: 0.8 }, 8, 8)
  stay(6)
  const broken = strays().length
  assert.ok(broken > 9, 'the blast broke the pile')
  for (let x = 80; x < 110; x += 1) {
    go(x, 0, 30)
    physics.tidy(TIDY)
    const left = strays().length
    assert.ok(left === broken || left === 0, `${dynamics.count - left} of ${dynamics.count} crates are back with the car ${x} m away`)
  }
  assert.deepEqual(strays(), [], 'crates out of place once the car is far')
})

test('what lies beside something awake never sinks through its floor', async () => {
  const { physics } = await createRig({ size: 400, cell: 10, car: false })
  const { dynamics } = physics
  physics.addStatics([{ shape: 'box', half: [6, 0.5, 6], at: [0, 1.5, 0], surface: 'stone' }])
  physics.addDynamics([0, 1, 2].map((i) => crate(`${i}`, i * 1.001, 2.501, 0)))
  const { stay } = steer(physics)
  let lowest = Infinity
  let beat = 0
  const stir = () => {
    dynamics.bodies[1].setAngvel({ x: 0, y: beat++ % 20 < 10 ? 0.5 : -0.5, z: 0 }, true)
    lowest = Math.min(lowest, ...dynamics.bodies.map((body) => body.translation().y))
  }
  stay(1, stir)
  dynamics.restore(0)
  dynamics.restore(2)
  stay(3, stir)
  within(lowest, 2.49, 2.51, 'height of the lowest crate on a deck of two metres')
})
