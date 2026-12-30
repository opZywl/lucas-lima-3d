import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import '../dev/santuario.hook.mjs'

const { openRig, FLOOR, outward } = await import('../dev/lair.rig.ts')
const { openPath } = await import('../dev/lair.lift.mjs')
const { watchLens } = await import('../dev/balao.lens.mjs')
const { upright } = await import('../dev/fisica.rig.ts')
const { Feats } = await import('../src/lair/feats.ts')
const { inward } = await import('../src/lair/plan.ts')
const { DECK, padSolids } = await import('../src/shores/rules/build.ts')
const { EXITS, LIFT } = await import('../src/shores/rules/exits.ts')
const { Flight, HOOK } = await import('../src/shores/rules/flight.ts')

const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url)))
const lair = read('shared/lair.json')
const rig = await openRig()
assert.equal(await rig.ready(), true)
const { physics, vehicle, state, ground } = rig
physics.addStatics([LIFT, LIFT.base].flatMap(padSolids))
const path = await openPath(ground)
const { route, rock, trees } = path
const [footX, footY, footZ] = LIFT.base.pad
const [deckX, deckY, deckZ] = LIFT.pad

const go = (seconds, wish = {}, each) => {
  for (let i = 0; i < seconds * 60; i++) {
    rig.input(typeof wish === 'function' ? wish(i / 60) : wish)
    rig.step()
    if (each?.(i / 60)) return
  }
}
const heading = () => {
  const { x, y, z, w } = state.quaternion
  return Math.atan2(2 * (x * z + y * w), 1 - 2 * (x * x + y * y))
}
const toward = (x, z, throttle = 0.45) => () => {
  const off = heading() - Math.atan2(state.position.x - x, state.position.z - z)
  return { throttle, steer: Math.max(-1, Math.min(1, Math.atan2(Math.sin(off), Math.cos(off)) * 2)) }
}
const park = (stand, off = 0.7) => {
  vehicle.respawn({ x: stand.pad[0] - 0.8, y: stand.pad[1] + 0.05, z: stand.pad[2] + 0.6, yaw: stand.yaw + off })
  go(1.4)
}
const ride = (up) => {
  const flight = new Flight(route, up, state.position, vehicle.body.rotation())
  assert.equal(vehicle.carry(flight), true)
  return flight
}

test('the line is written once: map, glade, sign and winch agree', () => {
  assert.deepEqual(lair.lift.foot, LIFT.base.pad)
  assert.deepEqual(lair.lift.deck, LIFT.pad)
  assert.deepEqual([...LIFT.dock], [footX, footZ])
  assert.equal(LIFT.land, footY)
  const { points, width } = read('shared/layout.json').roads.ring_e
  const [x, , z] = lair.sign.at
  for (const [ax, , az] of points) assert.ok(Math.hypot(ax - x, az - z) > width / 2 + 1.2, 'the sign stands on the road')
  assert.ok(Math.hypot(x - footX, z - footZ) > DECK + 1.5, 'the sign stands on the platform')
  for (const { id, pad } of EXITS) assert.ok(Math.hypot(pad[0] - footX, pad[2] - footZ) > DECK * 2 + 4, `${id} touches the foot`)
})

test('up and down take twelve to eighteen seconds and clear the rock, the snow and the trees', () => {
  for (const up of [true, false]) {
    const { flight, least, fastest } = path.ride(up)
    const tag = up ? 'up' : 'down'
    console.log(tag, flight.total.toFixed(1), 's, fastest', fastest.toFixed(0), JSON.stringify(Object.fromEntries(Object.entries(least).map(([key, value]) => [key, +value.toFixed(1)]))))
    assert.equal(flight.state, 'landed')
    assert.ok(flight.total >= 12 && flight.total <= 18, `${tag} lasts ${flight.total.toFixed(1)}`)
    assert.ok(least.car > 1.5 && least.ball > 1.2, `${tag} rock ${least.car.toFixed(1)} ${least.ball.toFixed(1)}`)
    assert.ok(least.floor > 2.5 && least.wood > 2, `${tag} ground ${least.floor.toFixed(1)} trees ${least.wood.toFixed(1)}`)
  }
})

test('turning back lands where it started, as far from everything', () => {
  for (const up of [true, false])
    for (const turnAt of [0.6, 2, 4, 7]) {
      const { flight, least, last } = path.ride(up, { turnAt })
      const tag = `${up ? 'up' : 'down'} back at ${turnAt}`
      const home = up ? LIFT.base.pad : LIFT.pad
      assert.equal(flight.state, 'landed', tag)
      assert.ok(Math.hypot(last.x - home[0], last.y - home[1], last.z - home[2]) < 1.5, `${tag} ends away from home`)
      assert.ok(least.car > 1.5 && least.ball > 1.2, `${tag} rock ${least.car.toFixed(1)} ${least.ball.toFixed(1)}`)
    }
})

test('the car lands on the ledge and drives into the mouth, lands on the road side and drives off', () => {
  park(LIFT.base)
  const up = ride(true)
  go(up.total + 2, {}, () => up.state === 'landed' && state.speed < 0.2 && vehicle.ride === null)
  assert.equal(up.state, 'landed')
  go(1.5)
  assert.ok(Math.hypot(state.position.x - deckX, state.position.z - deckZ) < 0.8, 'misses the deck')
  assert.ok(upright(state) > 0.98 && state.wheels.every(({ contact }) => contact), 'does not stand on the deck')
  const [mouthX, mouthZ] = outward(4, 40)
  let least = 99
  go(9, toward(mouthX, mouthZ), () => (least = Math.min(least, Math.hypot(state.position.x - mouthX, state.position.z - mouthZ))) < 3)
  assert.ok(least < 3, `stops ${least.toFixed(1)} m before the mouth`)
  assert.ok(Math.abs(state.position.y - FLOOR) < 0.8, `leaves the ledge at ${state.position.y.toFixed(1)}`)
  least = 99
  rig.put(4, FLOOR + 0.6, 38, Math.PI * 1.25)
  go(0.5)
  go(9, toward(deckX, deckZ, 0.35), () => (least = Math.min(least, Math.hypot(state.position.x - deckX, state.position.z - deckZ))) < 1.6)
  assert.ok(least < 1.8, `does not climb the deck again, ${least.toFixed(1)} m`)
  assert.ok(Math.abs(state.position.y - deckY) < 0.3, `reaches the deck at ${state.position.y.toFixed(1)}`)
  park(LIFT)
  const down = ride(false)
  go(down.total + 2, {}, () => down.state === 'landed' && vehicle.ride === null)
  go(1.5)
  assert.equal(down.state, 'landed')
  assert.ok(Math.hypot(state.position.x - footX, state.position.z - footZ) < 0.8, 'misses the foot')
  const [roadX, roadZ] = [84.4, -322]
  least = 99
  go(9, toward(roadX, roadZ), () => (least = Math.min(least, Math.hypot(state.position.x - roadX, state.position.z - roadZ))) < 2.5)
  assert.ok(least < 2.5, `stops ${least.toFixed(1)} m before the road`)
  assert.equal(vehicle.damage, 0)
})

test('asking for the way back on the ledge never throws the car down the rock', () => {
  const [mouthX, mouthZ] = outward(4, 40)
  for (const seconds of [0, 1, 2]) {
    park(LIFT)
    go(seconds, toward(mouthX, mouthZ))
    go(1, { handbrake: 1 })
    vehicle.respawn(vehicle.safe)
    go(2)
    const { x, y, z } = state.position
    assert.ok(Math.abs(y - FLOOR) < 1, `after ${seconds} s of driving the way back leads to ${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`)
  }
})

test('whoever falls from the station lands alive in the snow and drives on', () => {
  for (const turn of [0, 0.9, -0.9, Math.PI]) {
    vehicle.respawn({ x: deckX, y: deckY + 0.05, z: deckZ, yaw: LIFT.yaw + Math.PI + turn })
    go(0.6)
    const { position } = state
    let worst = 0
    let down = null
    go(26, (t) => (t % 11 < 8 ? { throttle: 0.8 } : { brake: 1 }), (t) => {
      worst = Math.max(worst, vehicle.damage)
      return (down = position.y - ground.height(position.x, position.z) < 1.2 && state.wheels.filter(({ contact }) => contact).length > 2 ? t : null) !== null
    })
    assert.ok(down !== null, `hangs at ${position.y.toFixed(1)} with ${turn.toFixed(1)}`)
    assert.ok(worst < 1, `is wrecked by the fall with ${turn.toFixed(1)}`)
    const from = { x: position.x, z: position.z }
    let far = 0
    go(6, { throttle: 0.8 }, () => void (far = Math.max(far, Math.hypot(position.x - from.x, position.z - from.z))))
    assert.ok(far > 12, `does not drive on after the fall with ${turn.toFixed(1)}`)
    console.log(`fall ${turn.toFixed(1)}: on the snow after ${down.toFixed(1)} s, damage ${worst.toFixed(2)}`)
  }
})

test('the balloon that waits is seen from inside the mouth and never covers the skull on the way in', () => {
  const [u, v] = inward(deckX, deckZ)
  const ball = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((k) => [8.8, 12.3, 15].map((high) => [u + Math.cos((k / 4) * Math.PI) * 2.8, deckY + high, v + Math.sin((k / 4) * Math.PI) * 2.8]))
  for (const eye of [[0, FLOOR + 3.4, 24], [0, FLOOR + 3.4, 34], [-6, FLOOR + 3.4, 40], [6, FLOOR + 3.4, 44]]) {
    const seen = ball.filter((spot) => rock.sees(eye, spot)).length / ball.length
    assert.ok(seen > 0.6, `only ${(seen * 100).toFixed(0)}% of it from ${eye}`)
  }
  const skull = [[-23, 100, 28], [23, 100, 28], [-14.7, 116, 19], [14.7, 116, 19], [-18, 85, 46], [18, 85, 46], [-9, 80, 58], [9, 80, 58], [0, 106, 30], [0, 140, 10]].map(([a, y, b]) => [outward(a, b)[0], y, outward(a, b)[1]])
  const middle = [footX, footY + 12.3, footZ]
  const road = read('shared/layout.json').roads.ring_e.points.filter(([x]) => x < 79)
  for (const [x, y, z] of [[0, 36, -327], [20, 36, -327], [40, 36, -327], ...road]) for (const spot of skull) {
    const eye = [x, y + 3.6, z]
    const way = spot.map((value, k) => value - eye[k])
    const long = Math.hypot(...way)
    const along = Math.max(0, way.reduce((sum, value, k) => sum + (value * (middle[k] - eye[k])) / long, 0))
    const off = Math.hypot(...way.map((value, k) => eye[k] + (value / long) * along - middle[k]))
    assert.ok(off > 4.6, `the balloon covers ${spot.map((value) => value.toFixed(0))} from ${x.toFixed(0)},${z.toFixed(0)}`)
  }
})

test('the camera of the ride stays out of the rock and keeps the car in sight', async () => {
  const watch = await watchLens(undefined, { physics, vehicle, ground, trees })
  const report = []
  for (const up of [true, false])
    for (const options of [{}, { side: Math.PI }, { side: 1.6 }, { side: -1.6 }, { turnAt: 3 }, { turnAt: 7 }, { still: true }]) {
      const seen = watch(route, up, options)
      const tag = `${up ? 'up' : 'down'} ${JSON.stringify(options)}`
      report.push(`${tag} inside ${seen.inside} blocked ${seen.blocked} crown ${seen.crown} hidden ${seen.hidden} swing ${seen.swing.toFixed(1)}`)
      assert.equal(seen.inside, 0, `${tag}: camera in the rock at ${seen.where.join(' ')}`)
      assert.ok(seen.blocked <= 6, `${tag}: car hidden for ${seen.blocked} frames at ${seen.bad.join(' ')}`)
      assert.ok(seen.crown <= 8 && seen.hidden <= 24, `${tag}: trees in the way, ${seen.crown} and ${seen.hidden} frames`)
      assert.ok(seen.swing < 7.5, `${tag}: swings ${seen.swing.toFixed(1)} degrees in a frame at ${seen.turn.toFixed(1)}`)
    }
  console.log(report.join('\n'))
  vehicle.body.setEnabled(true)
})

test('nobody is left hanging when the ride is cut short', () => {
  for (const [up, at] of [[true, 5], [false, 6]]) {
    park(up ? LIFT.base : LIFT)
    const flight = ride(up)
    go(HOOK + at)
    vehicle.respawn(vehicle.safe)
    go(1.5)
    assert.equal(vehicle.ride, null)
    assert.notEqual(flight.state, 'landed')
    assert.ok(state.wheels.some(({ contact }) => contact), 'hangs in the air')
  }
})

test('standing in the mouth counts once, the ledge, the snow below and a quick pass do not', () => {
  const won = []
  const feats = new Feats({ ui: { achievements: { ledger: { reach: (...what) => won.push(what) } } } })
  const stay = (seconds, u, y, v) => {
    const [x, z] = outward(u, v)
    for (let i = 0; i < seconds * 60; i++) feats.step(1 / 60, { x, y, z })
  }
  stay(4, 0, FLOOR, 46)
  stay(4, 0, FLOOR - 28, 20)
  stay(0.7, 0, FLOOR, 20)
  stay(0.1, 0, FLOOR, 46)
  stay(0.7, 0, FLOOR, 20)
  assert.deepEqual(won, [])
  stay(3, 6, FLOOR, 22)
  stay(3, 6, FLOOR, 46)
  stay(3, 6, FLOOR, 22)
  assert.deepEqual(won, [['lair', 1]])
})
