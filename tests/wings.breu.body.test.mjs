import assert from 'node:assert/strict'
import test from 'node:test'

const { modelled } = await import('../dev/corpo.medida.mjs')
const { RIM } = await import('../src/wings/draw/signs.ts')
const place = await modelled()
const ASLEEP = { lie: 1, curl: 0.9, lids: 1, perk: -0.3, slant: 1, squint: 0.5 }
const ROAR = (t) => (t < 0.85
  ? { slant: 1, hunt: 1, spread: 0.18 * t, lie: Math.max(0, 1 - t / 0.6), crouch: 0.9 - 0.9 * t }
  : { slant: 1, hunt: 1, spread: 0.52, cloak: 0.45, rear: 0.7, jaw: 1 })
const CAR = [-6, 1.5, -24]
const PROUD = { cloak: 1, crouch: 0, rear: 0.3 }
const between = (value, low, high, what) => assert.ok(value >= low && value <= high, `${what}: ${value.toFixed(2)}`)

test('asleep he is dead weight: belly, chin and tail lie on the ground', () => {
  const one = place()
  one.run(8, ASLEEP)
  const { trunk, snout, neck, tail, blade, wing } = one.extent()
  between(trunk.low, -0.3, 0.3, 'belly')
  between(snout.low, -0.25, 0.35, 'chin')
  between(neck.low, -0.4, 0.3, 'neck')
  between(tail.low, -0.2, 0.3, 'tail')
  between(blade.low, -0.2, 0.6, 'tail blade')
  assert.ok(wing.high < 5.2, `wings stand ${wing.high.toFixed(1)} m high`)
})

test('he breathes slowly in his sleep, and says when the air goes out', () => {
  const one = place()
  one.run(8, ASLEEP)
  let sighs = 0
  let low = Infinity
  let high = -Infinity
  one.run(28, ASLEEP, { each: () => {
    if (one.body.sigh) sighs++
    low = Math.min(low, one.body.breath)
    high = Math.max(high, one.body.breath)
  } })
  assert.ok(sighs === 5 || sighs === 4 || sighs === 6, `${sighs} breaths in 28 s`)
  assert.ok(low < -0.95 && high > 0.95)
  const back = []
  for (let k = 0; k < 24; k++) {
    one.run(0.25, ASLEEP)
    const { trunk, snout } = one.extent()
    back.push(trunk.high)
    between(trunk.low, -0.3, 0.3, 'belly while he breathes')
    between(snout.low, -0.5, 0.35, 'chin while he breathes')
  }
  between(Math.max(...back) - Math.min(...back), 0.4, 0.8, 'the back heaves')
})

test('he wakes in order: the eye, the head, the shoulders, the wings', () => {
  const one = place()
  one.run(8, ASLEEP)
  const names = ['head', 'fore1R', 'hips', 'wing3R']
  const from = {}
  const when = {}
  const mark = (what, t) => { when[what] ??= t }
  one.run(0.02, ASLEEP, { each: () => names.forEach((name, i) => { from[name] = one.spots(...names)[i] }) })
  one.run(3, ROAR, { look: CAR, each: (t) => {
    const [head, shoulder, , wrist] = one.spots(...names)
    if (one.body.face.shut < 0.5) mark('eye', t)
    if (Math.hypot(...head.map((v, k) => v - from.head[k])) > 0.6) mark('head', t)
    if (shoulder[1] - from.fore1R[1] > 0.5) mark('shoulders', t)
    if (Math.hypot(wrist[0] - from.wing3R[0], wrist[2] - from.wing3R[2]) > 1.5) mark('wings', t)
  } })
  const { eye, head, shoulders, wings } = when
  assert.ok(eye < head && head < shoulders && shoulders < wings, JSON.stringify(when))
  assert.ok(wings - eye > 0.7, `all of it in ${(wings - eye).toFixed(2)} s`)
  assert.ok(wings < 2.2, `the wings only open after ${wings.toFixed(2)} s`)
})

test('the tail never sinks into the ground, on the flat or on a slope', () => {
  const tail = ['tail3', 'tail4', 'tail5', 'blade', 'end']
  for (const [name, floor] of Object.entries({ flat: () => 0, uphill: (x, z) => z * 0.22, downhill: (x, z) => z * -0.22, step: (x, z) => (z > 6 ? 1.2 : 0) })) {
    const one = place(floor)
    let worst = Infinity
    const check = () => { for (const [x, y, z] of one.spots(...tail)) worst = Math.min(worst, y - floor(x, z)) }
    one.run(3, {})
    one.run(1, {}, { look: CAR, each: check })
    one.run(7, ASLEEP)
    one.run(3, ROAR, { look: CAR, each: check })
    assert.ok(worst > (name === 'step' ? -0.6 : 0), `${name}: ${worst.toFixed(2)} m`)
  }
})

test('with the wings as front legs his fists are on the ground and the head stays high', () => {
  const read = (wish) => {
    const one = place()
    let out
    one.run(4, wish, { look: [0, 2, -26] })
    one.run(0.02, wish, { look: [0, 2, -26], each: () => { out = one.spots('head', 'wing3R', 'wing3L').map((at) => at[1]) } })
    return out
  }
  const [proud, right, left] = read(PROUD)
  const [bent] = read({ cloak: 1, crouch: 0.85 })
  assert.ok(proud > 6, `head at ${proud.toFixed(1)} m`)
  assert.ok(bent < proud - 2.5, `hunched head at ${bent.toFixed(1)} m`)
  between(right, 0.3, 1.8, 'right fist')
  between(left, 0.3, 1.8, 'left fist')
})

test('from afar his eye keeps its size on the screen, and it goes out with the lid', () => {
  const one = place()
  let open = 0
  one.run(2, { lids: 0 }, { each: () => { open = Math.max(open, one.body.extra.signs[RIM + 2]) } })
  assert.ok(open > 0.95, `lid ${open.toFixed(2)} open`)
  const size = (away) => 1 + one.signs(away)[RIM + 1]
  assert.equal(size(12), 1)
  assert.equal(size(24), 1)
  between(size(60) / size(40), 1.45, 1.55, 'growth from 40 to 60 m')
  between(size(400), 3, 3.6, 'the largest eye')
  one.run(8, ASLEEP)
  assert.ok(one.signs(60)[RIM + 2] < 0.25, 'asleep the light on the lid is out')
})

test('he lands with all his weight: chest, fists and tail strike in turn and he rises slowly', () => {
  const one = place()
  const { body } = one
  const high = { head: [], trunk: [], tail: [] }
  const struck = []
  one.run(0.3, { stand: 0, flare: 1.1, power: 0.5 })
  one.land()
  let clock = 0
  one.run(3, PROUD, { look: CAR, each: () => {
    clock += 1 / 60
    if (body.blow.force) struck.push({ ...body.blow, clock })
    high.trunk.push(body.flyer.spot[1])
    const [head, tail] = one.spots('head', 'blade')
    high.head.push(head[1])
    high.tail.push(tail[1])
  } })
  assert.equal(struck.length, 4, 'chest, two fists, tail')
  const [chest, right, left, tail] = struck
  between(chest.z, -4, -1, 'chest strikes ahead of the middle')
  assert.ok(right.x > 3 && left.x < -3, 'one fist on each side')
  assert.ok(tail.z > 8, `tail strikes ${tail.z.toFixed(1)} m behind`)
  between(tail.clock, 0.45, 0.6, 'tail strikes last')
  const risen = (row) => {
    const low = Math.min(...row)
    const from = row.indexOf(low)
    return (from + row.slice(from).findIndex((v) => v > (low + row.at(-1)) / 2)) / 60
  }
  const at = (row, time) => row[Math.round(time * 60)]
  assert.ok(Math.min(...high.trunk) < 3, `belly gives way to ${Math.min(...high.trunk).toFixed(1)} m`)
  assert.ok(at(high.tail, 0.2) > at(high.tail, 0.55) + 0.8, 'the tail comes down like a whip')
  assert.ok(at(high.tail, 0.55) < 0.9, `tail at ${at(high.tail, 0.55).toFixed(1)} m`)
  assert.ok(risen(high.trunk) > 1 && risen(high.head) > 1, `shoulders up at ${risen(high.trunk).toFixed(2)} s, head at ${risen(high.head).toFixed(2)} s`)
  between(Math.min(...high.head), 2.8, 4, 'the head dips without touching the ground, metres')
  assert.ok(high.head.at(-1) > 6, `head back at ${high.head.at(-1).toFixed(1)} m`)
  one.run(3, PROUD, { look: CAR, each: () => assert.equal(body.blow.force, 0) })
})

test('the recoil of his bolt and a sudden start are not a landing', () => {
  const one = place()
  one.run(2, PROUD)
  const { spot } = one.body.flyer
  const calm = spot[1]
  for (const by of [7, 8, 9]) {
    one.body.spring(by)
    let low = Infinity
    one.run(2, PROUD, { each: () => {
      assert.equal(one.body.blow.force, 0)
      low = Math.min(low, spot[1])
    } })
    assert.ok(calm - low < 0.9, `spring ${by} drops him ${(calm - low).toFixed(2)} m`)
  }
})

test('the snow of a whole landing fits the puffs that every quality tier has', async () => {
  const { wreath } = await import('../src/wings/beasts/breu/heft.ts')
  const one = place()
  const falls = [1]
  one.run(0.3, { stand: 0, flare: 1.1, power: 0.5 })
  one.land()
  one.run(1, PROUD, { each: () => { if (one.body.blow.force) falls.push(0.6 * one.body.blow.force) } })
  assert.equal(falls.length, 5)
  const count = (share, calm) => {
    let puffs = 0
    const mist = { share, puff: () => { puffs++ }, dust: () => {} }
    for (const power of falls) wreath({ mist, calm }, 0, 0, 0, power)
    return puffs
  }
  assert.ok(count(0.4, false) < 38, `low: ${count(0.4, false)}`)
  assert.ok(count(0.7, false) < 64, `medium: ${count(0.7, false)}`)
  assert.ok(count(1, false) < 90, `high: ${count(1, false)}`)
  assert.ok(count(1.2, true) < 38, `calm: ${count(1.2, true)}`)
})
