import assert from 'node:assert/strict'
import test from 'node:test'

const { FLOOR, field, hunt, inward, kit, meadow } = await import('../dev/life.snatch.mjs')
const { car } = kit
const when = ({ tales }, name) => tales.find(([told]) => told === name)?.[1]

for (const [fps, at, warm] of [[60, [150, -318], 41], [30, [205, -262], 41], [75, [171, -293], 48], [144, [115, -315], 55]]) {
  test(`he takes a goat from the meadow and carries it home, watched from ${at.join()} at ${fps} frames`, () => {
    const { scene, began, goat, miss, thrown, pace, low, still, dive, dig, end } = hunt({ at, fps, warm })
    assert.ok(began, 'he never came')
    assert.ok(goat?.gone, 'the goat got away')
    assert.ok(miss < 1.5, `the claw closes ${miss.toFixed(2)} m from its back`)
    assert.ok(low > 2.5, `he flies ${low.toFixed(1)} m over the ground`)
    assert.ok(dig < 0.5, `a wing goes ${dig.toFixed(1)} m under the snow`)
    assert.ok(goat.ruddy, 'the goat has the colour of the snow')
    assert.ok(dive > 26 && dive < 60 && still > 11 && pace < 50, `dive ${dive.toFixed(0)}, slowest ${still.toFixed(0)}, goat ${pace.toFixed(0)} m/s`)
    const [u, v] = thrown.at
    assert.ok(Math.abs(u) < 12 && v > 40 && v < 80 && thrown.high > 4 && thrown.high < 24, `it leaves the claw at ${u.toFixed(0)}, ${v.toFixed(0)}, ${thrown.high.toFixed(0)} m up`)
    const order = ['prey', 'roar', 'landing', 'gulp'].map((name) => when(scene, name))
    assert.deepEqual(order, [...order].sort((a, b) => a - b))
    assert.ok(order[0] < 9 && end < 40)
    assert.ok(scene.breu.home, 'he stays in his house')
    scene.close()
  })
}

test('with a car on the road he levels out in the valley, flies at it with the goat below him and passes over the roof', () => {
  const front = []
  for (const [at, speed] of [[[60, -326], 10], [[46, -326], 10], [[92, -321], 4], [[82, -322.5], 0]]) {
    let near = 99
    let roof = 0
    let faced = 0
    const { scene } = hunt({
      at,
      speed,
      warm: 41,
      seconds: 11,
      each: ({ breu, prey }) => {
        const goat = prey.goats.find(({ held }) => held)
        if (!goat) return
        const { x, y, z } = car.position
        const gap = Math.hypot(goat.x - x, goat.z - z)
        const [sx, sy, sz] = breu.flyer.spot
        const far = Math.hypot(sx - x, sz - z)
        if (far < 65 && far > 30 && (sy - y) / far < 0.45) faced += 1 / 60
        if (gap < near) [near, roof] = [gap, goat.y - y]
      }
    })
    assert.ok(when(scene, 'pass'), `no pass for the car at ${at.join()}`)
    assert.ok(near < 9 && roof > 4 && roof < 22, `the goat passes ${near.toFixed(0)} m aside, ${roof.toFixed(0)} m up`)
    front.push(faced)
    scene.close()
  }
  assert.ok(front.filter((time) => time > 0.8).length > 2 && Math.min(...front) > 0.3, `low in front of the driver for ${front.map((time) => time.toFixed(1)).join(', ')} s`)
})

test('however fast the car comes, neither he nor the goat below him ever goes through the snow', () => {
  for (const [at, speed, warm] of [[[46, -326], 13, 69], [[88, -321.2], 7, 111], [[52, -326], 16, 75], [[112, -317.2], 0, 135], [[40, -324.7], 13, 63]]) {
    const { scene, low, dig, brush } = hunt({ at, speed, warm })
    assert.ok(low > 3 && dig < 0.6 && brush > 0, `body ${low.toFixed(1)} m, wing ${(-dig).toFixed(1)} m, goat ${brush.toFixed(1)} m over the snow for ${at.join()} at ${speed} m/s`)
    scene.close()
  }
})

test('the herd freezes and runs while he dives, and closes its ring once he is gone', () => {
  const states = new Set()
  let caught = 0
  const { scene, goat } = hunt({
    each: ({ prey, time }, log) => {
      if (!log.goat) return
      caught ||= time
      if (time < caught + 6) for (const one of prey.goats) if (one !== log.goat && !one.cliff) states.add(one.state)
    }
  })
  assert.ok(states.has('hide') || states.has('bolt'), [...states].join())
  let ring = 0
  for (let t = 0; t < 90; t += 1 / 60) {
    scene.step()
    ring = Math.max(ring, scene.prey.goats.filter(({ state }) => state === 'ring').length)
  }
  assert.ok(ring >= 3, `${ring} in the ring`)
  assert.ok(goat.gone || goat.kid, 'the same goat is back')
  scene.close()
})

test('inside the cave the goat flies in, lands and is swallowed on the floor, never through it', () => {
  let low = 99
  let deep = 99
  const { scene } = hunt({
    each: (_, { goat, thrown }) => {
      if (!thrown || !goat.held || goat.shrink < 1) return
      const { tx, ty, tz } = goat.leap
      const [u, v] = inward(tx, tz)
      deep = Math.min(deep, v)
      low = Math.min(low, ty - FLOOR - 0.97 * goat.scale)
      assert.ok(Math.abs(u) < 12, `${u}`)
    }
  })
  assert.ok(low > -0.05, `${low}`)
  assert.ok(deep > 2 && deep < 30, `it stops ${deep.toFixed(0)} m deep`)
  scene.close()
})

test('a net in the air makes him let go, and the goat falls, shakes itself and runs home', () => {
  let let_go = 0
  const { scene, goat } = hunt({
    seconds: 14,
    each: ({ breu, time }, log) => {
      if (!let_go && log.goat && time > 9) {
        breu.netted(3)
        let_go = time
      }
    }
  })
  assert.ok(let_go && !goat.gone)
  for (let t = 0; t < 60; t += 1 / 60) scene.step()
  assert.ok(!goat.held && !goat.gone && goat.state !== 'fall', goat.state)
  assert.ok(Math.abs(goat.y - field.floor(goat.x, goat.z)) < 2.5)
  scene.close()
})

test('he does not come while the car stands among the goats', () => {
  const scene = meadow({ at: [186, -317], look: [200, -300] })
  const { prey, breu } = scene
  for (let i = 0; i < 60; i++) {
    scene.step()
    const near = prey.goats.filter((goat) => Math.hypot(goat.x - car.position.x, goat.z - car.position.z) < 9)
    if (breu.perform('snatch')) {
      assert.ok(near.length < prey.goats.length)
      break
    }
  }
  assert.ok(prey.goats.every(({ held }) => !held))
  scene.close()
})
