import test from 'node:test'
import assert from 'node:assert/strict'
import { tempo } from '../src/core/tempo.ts'
import { createRig, upright } from '../dev/fisica.rig.ts'

const within = (value, low, high, label) => assert.ok(value >= low && value <= high, `${label} ${value.toFixed(3)} is outside ${low}..${high}`)
const degrees = (radians) => (radians * 180) / Math.PI
const listen = (events, names) => {
  const heard = []
  for (const name of names) events.on(name, (value) => heard.push([name, value && { ...value }]))
  return { heard, of: (name) => heard.filter(([kind]) => kind === name).map(([, value]) => value) }
}
const settle = (rig) => rig.run(0.6, () => ({}))

test('space makes it hop two and a half metres and come down on its wheels', async () => {
  const rig = await createRig({ size: 1600, cell: 40 })
  const { vehicle, state, events, run } = rig
  const { of } = listen(events, ['hop', 'jump'])
  for (const [held, low, high] of [[0.05, 1.8, 2.5], [0.12, 2.3, 2.9], [0.4, 2.3, 2.9]]) {
    vehicle.respawn({ x: 0, z: 0, speed: 0 })
    settle(rig)
    let top = 0
    let air = 0
    run(1.6, (_car, time) => ({ hop: time < held ? 1 : 0 }), () => {
      top = Math.max(top, state.position.y)
      if (state.airborne) air += 1 / 60
      assert.ok(upright(state) > 0.99)
    })
    within(top, low, high, `metres when held ${held} s`)
    within(air, 0.3, 0.62, `seconds of flight when held ${held} s`)
    within(Math.abs(state.position.y), 0, 0.05, 'height after landing')
  }
  assert.equal(of('hop').length, 3)
})

test('holding space keeps it high on its toes and it still drives', async () => {
  const rig = await createRig({ size: 1600, cell: 40 })
  const { state, run } = rig
  settle(rig)
  run(2, () => ({ hop: 1 }))
  within(state.position.y, 1, 1.4, 'metres above the road')
  assert.ok(state.wheels.every((wheel) => wheel.contact))
  run(1, () => ({ hop: 1, throttle: 1 }))
  assert.ok(state.speed > 15 && upright(state) > 0.98)
})

test('the corners rise one by one and say so', async () => {
  const rig = await createRig({ size: 400, cell: 20 })
  const { vehicle, state, events, run } = rig
  const { of } = listen(events, ['lowrider'])
  const raised = {}
  for (const [name, lift] of Object.entries({ front: [1, 1, 0, 0], rear: [0, 0, 1, 1], left: [1, 0, 1, 0], right: [0, 1, 0, 1] })) {
    vehicle.respawn({ x: 0, z: 0 })
    settle(rig)
    run(1, () => ({ lift }))
    raised[name] = [state.forward.y, 1 - 2 * (state.quaternion.x ** 2 + state.quaternion.z ** 2)]
    assert.ok(raised[name][1] > 0.85 && raised[name][1] < 0.98, `${name} tilts to ${raised[name][1]}`)
    run(0.5, () => ({}))
  }
  assert.ok(raised.front[0] > 0.15 && raised.rear[0] < -0.15)
  assert.ok(Math.abs(raised.left[0]) < 0.05 && Math.abs(raised.right[0]) < 0.05)
  assert.deepEqual(of('lowrider').map(({ up }) => up), [true, false, true, false, true, false, true, false])
})

test('the horn makes one wheel jump', async () => {
  const rig = await createRig({ size: 400, cell: 20 })
  const { state, events, run } = rig
  settle(rig)
  events.emit('horn')
  let least = 1
  run(0.5, () => ({}), () => void (least = Math.min(least, upright(state))))
  within(degrees(Math.acos(least)), 2, 25, 'degrees of wobble')
  run(0.6, () => ({}))
  assert.ok(upright(state) > 0.999)
})

test('flips in the air: back, front and sideways, always back on its wheels', async () => {
  const rig = await createRig({ size: 3000, cell: 60 })
  const { vehicle, state, events, run } = rig
  const { of, heard } = listen(events, ['flip', 'crash'])
  for (const [kind, input] of [['back', { brake: 1 }], ['front', { handbrake: 1 }], ['side', { hop: 1, steer: 1 }]]) {
    heard.length = 0
    vehicle.respawn({ x: 0, z: 0, speed: 26 })
    run(0.3, () => ({ throttle: 1 }))
    run(0.12, () => ({ throttle: 1, hop: 1 }))
    run(1.6, (car) => (car.airTime > 0.04 && car.airTime < 0.36 ? input : { throttle: 1 }))
    assert.deepEqual(of('flip').map((flip) => [flip.kind, flip.turns]), [[kind, 1]])
    assert.ok(upright(state) > 0.98 && state.wheels.every((wheel) => wheel.contact), `${kind}: ended at ${upright(state)}`)
    assert.ok(state.speed > 18, `${kind}: kept only ${state.speed} m/s`)
  }
})

test('a plain hop or a ramp is not a flip', async () => {
  const rig = await createRig({ size: 1600, cell: 40 })
  const { physics, vehicle, state, events, run } = rig
  const { of } = listen(events, ['flip'])
  physics.addStatics([{ shape: 'hull', at: [0, 0, 0], points: [-4, 0, 0, 4, 0, 0, -4, 0, -7, 4, 0, -7, -4, 1.7, -7, 4, 1.7, -7], surface: 'wood' }])
  for (const speed of [17, 29, 50]) {
    vehicle.respawn({ x: 0, z: 14, speed })
    let air = 0
    let least = 1
    run(3, () => ({ throttle: 1, boost: speed > 40 }), () => {
      if (state.airborne) air += 1 / 60
      least = Math.min(least, upright(state))
    })
    within(air, 0.12, 1, `seconds of flight at ${speed} m/s`)
    assert.ok(least > 0.7 && upright(state) > 0.99, `${speed} m/s: tilted to ${least}`)
  }
  assert.equal(of('flip').length, 0)
})

test('a full brake at boost speed throws it over its nose', async () => {
  const rig = await createRig({ size: 3000, cell: 60 })
  const { vehicle, state, events, run } = rig
  const { of } = listen(events, ['flip'])
  vehicle.respawn({ x: 0, z: 0, speed: 54 })
  run(0.2, () => ({ throttle: 1, boost: true }))
  run(2.2, () => ({ handbrake: 1 }))
  assert.deepEqual(of('flip').map(({ kind }) => kind), ['front'])
  assert.ok(upright(state) > 0.98 && state.speed < 1)
})

test('on its roof it waits a moment, says so and jumps back up', async () => {
  const rig = await createRig({ size: 200, cell: 4, surface: () => 'dirt', height: (x) => x * 0.15 })
  const { vehicle, state, events, run } = rig
  const { of, heard } = listen(events, ['turtle'])
  const h = Math.SQRT1_2
  const poses = { roof: [0, 0, 1, 0], left: [0, 0, h, h], right: [0, 0, -h, h], nose: [-h, 0, 0, h], tail: [h, 0, 0, h] }
  for (const [name, [x, y, z, w]] of Object.entries(poses)) {
    heard.length = 0
    vehicle.respawn({ x: 0, z: 0, y: 2.4 })
    vehicle.body.setTranslation({ x: 0, y: 2.6, z: 0 }, true)
    vehicle.body.setRotation({ x, y, z, w }, true)
    run(4.5, () => ({}))
    assert.ok(upright(state) > 0.95, `${name}: ended at ${upright(state)}`)
    assert.ok(state.wheels.every((wheel) => wheel.contact), `${name}: wheels off the ground`)
    if (name === 'roof') within(of('turtle')[0].seconds, 1.4, 1.7, 'seconds on the roof')
  }
  vehicle.respawn({ x: 0, z: 0, y: 2.4 })
  vehicle.body.setTranslation({ x: 0, y: 2.6, z: 0 }, true)
  vehicle.body.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true)
  run(0.9, () => ({}))
  assert.ok(upright(state) < -0.8)
  const time = run(2, (_car, now) => ({ hop: now < 0.1 ? 1 : 0 }), () => upright(state) > 0.95)
  assert.ok(time < 0.9, `space gets it up at once, not after ${time} s`)
})

test('a bomb throws it up, spins it and hurts, far away it does nothing', async () => {
  const rig = await createRig({ size: 800, cell: 40 })
  const { physics, vehicle, state, events, run } = rig
  const { of } = listen(events, ['flip', 'wreck'])
  vehicle.calm = true
  for (const [x, z] of [[1.2, 0.6], [-1, 1.4], [0.2, -2.2]]) {
    vehicle.respawn({ x: 0, z: 0 })
    settle(rig)
    physics.blast({ x, y: 0.3, z }, 7, 9)
    let top = 0
    run(2.4, () => ({}), () => void (top = Math.max(top, state.position.y)))
    within(top, 2.6, 5.4, 'metres high')
    within(vehicle.damage, 0.2, 0.55, 'damage')
    assert.ok(upright(state) > 0.98, 'lands on its wheels')
    assert.ok(state.position.x * x + state.position.z * z < 0, 'is pushed away from the bomb')
  }
  assert.ok(of('flip').length >= 2, 'a close bomb turns it over')
  vehicle.respawn({ x: 0, z: 0 })
  settle(rig)
  physics.blast({ x: 7.2, y: 0, z: 0 }, 7, 9)
  run(0.5, () => ({}))
  within(state.position.y, -0.02, 0.02, 'height, bomb out of reach')
  assert.equal(vehicle.damage, 0)
  assert.equal(of('wreck').length, 0)
})

test('a strong bomb slows time down, not with reduced motion', async () => {
  const rig = await createRig({ size: 400, cell: 40 })
  const { physics, vehicle } = rig
  settle(rig)
  tempo.clear()
  vehicle.calm = true
  physics.blast({ x: 1, y: 0, z: 0 }, 7, 9)
  assert.equal(tempo.step(0.1), 0.1)
  vehicle.calm = false
  vehicle.respawn({ x: 0, z: 0 })
  physics.blast({ x: 1, y: 0, z: 0 }, 7, 9)
  tempo.step(0.2)
  assert.ok(tempo.step(0.1) < 0.04, 'slow motion')
  tempo.clear()
})

test('three bombs or one crash at full boost blow it up, two seconds later it is new again', async () => {
  const rig = await createRig({ size: 3000, cell: 60 })
  const { physics, vehicle, state, events, run } = rig
  vehicle.calm = true
  const { of, heard } = listen(events, ['wreck', 'repaired', 'respawn', 'crash'])
  settle(rig)
  for (let i = 0; i < 3; i++) {
    assert.equal(of('wreck').length, 0)
    const { x, y, z } = state.position
    physics.blast({ x: x + 0.8, y, z: z + 0.8 }, 7, 9)
    if (i < 2) run(1.4, () => ({}))
  }
  let top = 0
  let driven = 0
  const fixed = run(4, () => ({ throttle: 1, boost: true, hop: 1 }), () => {
    top = Math.max(top, state.position.y)
    if (vehicle.wrecked) driven = Math.max(driven, state.throttle)
    return of('repaired').length > 0
  })
  assert.equal(of('wreck').length, 1)
  assert.ok(Number.isFinite(of('wreck')[0].position.x))
  within(fixed, 1.8, 2.5, 'seconds until it is back')
  within(top, 3.5, 12, 'metres the wreck flies')
  assert.equal(driven, 0, 'the pedals are dead meanwhile')
  assert.equal(vehicle.damage, 0)
  assert.ok(!state.wrecked && upright(state) > 0.99)
  assert.deepEqual(heard.filter(([name]) => name !== 'crash').map(([name]) => name), ['wreck', 'respawn', 'repaired'])

  heard.length = 0
  physics.addStatics([{ shape: 'box', at: [0, 3, -60], half: [40, 3, 0.5], surface: 'stone' }])
  vehicle.respawn({ x: 0, z: -20, speed: 55 })
  run(1, () => ({ throttle: 1, boost: true }), () => of('wreck').length > 0)
  assert.equal(of('wreck').length, 1)
  vehicle.respawn({ x: 0, z: 100 })
  run(0.1, () => ({}))
  assert.equal(of('repaired').length, 1, 'coming back by hand repairs it too')
})

test('a wall throws it back, squashes it and tells how hard it was', async () => {
  const { physics, vehicle, state, events, run } = await createRig({ size: 1200, cell: 40 })
  physics.addStatics([{ shape: 'box', at: [0, 3, -40], half: [40, 3, 0.5], surface: 'stone' }])
  const { of, heard } = listen(events, ['crash', 'impact', 'wreck'])
  let last = 0
  for (const speed of [14, 24, 34]) {
    heard.length = 0
    vehicle.respawn({ x: 0, z: -40 + 0.5 + 2.1 + 0.9, speed })
    let back = 0
    let squeezed = 1
    let least = 1
    run(1, () => ({}), () => {
      back = Math.max(back, state.velocity.z)
      squeezed = Math.min(squeezed, vehicle.shape.z)
      least = Math.min(least, upright(state))
    })
    const [hit] = of('crash')
    assert.ok(hit, `${speed} m/s: no crash`)
    within(back, speed * 0.2, speed * 0.75, `${speed} m/s: thrown back at`)
    within(hit.speed, speed * 0.7, speed * 1.15, `${speed} m/s: told`)
    assert.ok(hit.force > last, 'harder means more force')
    assert.ok(Math.abs(hit.position.z + 39.5) < 0.8, `${speed} m/s: crash at z ${hit.position.z}`)
    assert.ok(squeezed < 0.97, `${speed} m/s: squashed to ${squeezed}`)
    assert.ok(least > 0.75 && upright(state) > 0.98)
    assert.equal(of('wreck').length, 0)
    assert.ok(of('impact').length > 0)
    last = hit.force
  }
  const hurt = vehicle.damage
  assert.ok(hurt > 0.1)
  run(12, () => ({}))
  assert.ok(vehicle.damage < hurt, 'heals slowly')
})

test('crashes at town speed only bruise it and are forgotten within seconds', async () => {
  const { physics, vehicle, state, events, run } = await createRig({ size: 800, cell: 40 })
  const { of } = listen(events, ['wreck'])
  physics.addStatics([{ shape: 'box', half: [40, 5, 1], at: [0, 5, -61], surface: 'stone' }])
  vehicle.respawn({ x: 0, z: 0 })
  let hits = 0
  let worst = 0
  for (let i = 0; i < 3; i++) {
    const before = vehicle.damage
    run(5, () => ({ throttle: 1 }), () => vehicle.damage > before)
    hits++
    worst = Math.max(worst, vehicle.damage - before)
    run(1.6, () => ({ brake: 1 }))
  }
  assert.equal(hits, 3)
  within(worst, 0.08, 0.36, 'damage of one crash')
  assert.equal(of('wreck').length, 0, 'three in a row are survived')
  run(11, () => ({}))
  assert.equal(vehicle.damage, 0)
  assert.ok(upright(state) > 0.99)
})
