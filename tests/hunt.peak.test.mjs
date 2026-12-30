import assert from 'node:assert/strict'
import test from 'node:test'
import '../dev/cacadores.hook.mjs'

const { openHunt } = await import('../dev/cacadores.rig.ts')
const { GATE, HIDE, PEAK, RAILS, TRAIL, WALL, atGate, inHide } = await import('../src/hunt/peak/plan.ts')
const { REACH, TRACES } = await import('../src/hunt/peak/traces.ts')
const { SHAPES, STONES } = await import('../src/life/prey/stones.ts')
const { SEATS } = await import('../src/hunt/peak/patrol.ts')

const span = Math.hypot
const EYE = { x: 186, y: 47, z: -280 }
const beast = (more = {}) => ({ about: true, x: 270, y: 96, z: -330, name: 'home', ...more })

const open = async () => {
  const rig = await openHunt()
  rig.hunt.raids.wait = 1e9
  rig.put(186, 42, -277)
  rig.idle()
  const { patrol } = rig.hunt.peak
  const run = (seconds, each = null, rate = 20) => {
    for (let i = 0; i < seconds * rate; i++) {
      rig.step(1 / rate, EYE, false)
      if (each?.(i / rate) === true) return i / rate
    }
    return seconds
  }
  const to = (stage) => run(300, () => patrol.stage === stage)
  return { ...rig, patrol, run, to }
}

test('peak: for an hour the five walk their trail, rest at the hide and never touch rock, wall or mountain', async () => {
  const { patrol, run, ground, hunt } = await open()
  const seen = {}
  let deep = Infinity
  let east = -Infinity
  let near = Infinity
  let lost = 0
  let high = 0
  let lone = 0
  run(3600, (at) => {
    if (seen.last !== patrol.stage) seen[patrol.stage] = (seen[patrol.stage] ?? 0) + 1
    seen.last = patrol.stage
    for (const { hand, home } of patrol.men) {
      for (const post of WALL) deep = Math.min(deep, span(hand.x - post.x, hand.z - post.z) - post.r)
      for (const { shape, x, z, size } of STONES) deep = Math.min(deep, span(hand.x - x, hand.z - z) - SHAPES[shape].radius * size)
      east = Math.max(east, hand.x)
      near = Math.min(near, span(hand.x - PEAK.x, hand.z - PEAK.z))
      high = Math.max(high, Math.abs(hand.y - ground.height(hand.x, hand.z)))
      if (at > 10 && span(hand.x - home.x, hand.z - home.z) > 9) lost++
    }
    const lead = patrol.men[0].hand
    if (patrol.stage === 'march') lone = Math.max(lone, ...patrol.men.map(({ hand }) => span(hand.x - lead.x, hand.z - lead.z)))
  }, 12)
  assert.ok(deep > 0.2, `dentro de pedra ou neve ${deep.toFixed(2)}`)
  assert.ok(east < 209, `leste demais ${east.toFixed(1)}`)
  assert.ok(near > 55, `perto demais da montanha ${near.toFixed(1)}`)
  assert.ok(high < 0.7, `fora do chao ${high.toFixed(2)}`)
  assert.equal(lost, 0, 'alguem ficou preso longe do lugar')
  assert.ok(lone < 16, `fila comprida demais ${lone.toFixed(1)}`)
  assert.ok(seen.watch >= 24 && seen.turn >= 24, JSON.stringify(seen))
  assert.equal(seen.prone ?? 0, 0)
  assert.equal(hunt.peak.patrol, patrol)
})

test('peak: at the hide each one has his place behind the wall and his own thing to do', async () => {
  const { patrol, to, run } = await open()
  to('watch')
  run(9)
  const acts = patrol.men.map(({ hand }) => hand.act)
  patrol.men.forEach(({ hand }, i) => {
    const [x, z] = inHide(SEATS[i].side, SEATS[i].back)
    assert.ok(span(hand.x - x, hand.z - z) < 0.5, `${i} longe do lugar ${span(hand.x - x, hand.z - z).toFixed(2)}`)
    assert.ok(Math.abs(Math.atan2(Math.sin(hand.yaw - HIDE.yaw), Math.cos(hand.yaw - HIDE.yaw))) < 0.1)
  })
  assert.ok(new Set(acts).size >= 4, acts.join())
})

test('peak: he flies over, all five fall flat and stay there until he is gone', async () => {
  const { patrol, run, world, to } = await open()
  to('march')
  run(12)
  const { hand } = patrol.men[2]
  const breu = (world.wings.beasts.breu = beast({ name: 'pass', x: hand.x + 130, y: 85, z: hand.z }))
  const fell = run(6, () => {
    breu.x -= 26 / 20
    return patrol.men.every((one) => one.hand.act === 'prone')
  })
  assert.ok(fell < 4, `demorou ${fell}`)
  const spots = patrol.men.map((one) => [one.hand.x, one.hand.z])
  for (let i = 0; i < 12; i++) run(0.5, () => void (breu.x += Math.sin(i) * 1.2))
  assert.ok(patrol.men.every((one, i) => one.hand.act === 'prone' && span(one.hand.x - spots[i][0], one.hand.z - spots[i][1]) < 0.4), 'alguem se mexeu')
  breu.about = false
  const up = run(12, () => patrol.stage !== 'prone')
  assert.ok(up > 2 && up < 6, `levantou em ${up}`)
  run(5)
  assert.ok(patrol.men.every((one) => one.hand.act !== 'prone'))
})

test('peak: he roars, they run to the far end, hide their heads and come again later', async () => {
  const { patrol, run, world, sounds } = await open()
  run(300, () => patrol.stage === 'march' && patrol.lead > 85)
  world.wings.beasts.breu = beast()
  run(6)
  world.engine.ctx.events.emit('dragon', { kin: 'breu', act: 'roar', position: { x: 250, y: 100, z: -318 } })
  const start = patrol.men.map((one) => one.hand.x)
  run(2)
  assert.equal(patrol.stage, 'bolt')
  assert.ok(patrol.men.filter((one, i) => one.hand.x < start[i] - 3).length >= 3, 'nao correram')
  const there = run(60, () => patrol.stage === 'cower')
  assert.ok(there < 32, `chegaram em ${there}`)
  assert.ok(patrol.men.every((one) => one.hand.x < 122), 'longe o bastante')
  run(3)
  assert.ok(patrol.men.every((one) => one.hand.act === 'cower'))
  const again = run(60, () => patrol.stage === 'march')
  assert.ok(again > 8 && again < 26, `voltaram em ${again}`)
  assert.ok(sounds.includes('gasp'))
  const back = run(200, () => patrol.stage === 'watch')
  assert.ok(back < 120, `chegaram de novo ao posto em ${back}`)
})

test('peak: a horn beside them earns a psst, eyes that glow earn pointing and whispers', async () => {
  const { patrol, run, world, sounds, to, state } = await open()
  to('watch')
  run(6)
  const near = patrol.men[0].hand
  state.position.set(near.x + 3, near.y - 12, near.z + 26)
  sounds.length = 0
  world.engine.ctx.events.emit('horn')
  run(1.2)
  assert.ok(patrol.men.some((one) => one.hand.act === 'psst'), patrol.men.map((one) => one.hand.act).join())
  assert.ok(sounds.includes('psst'))
  const { hand } = patrol.men[0]
  const turn = Math.atan2(-(state.position.x - hand.x), -(state.position.z - hand.z)) - hand.yaw
  assert.ok(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) < 0.35, 'nao olhou para o carro')
  run(4)
  assert.ok(patrol.men.every((one) => one.hand.act !== 'psst'))
  world.wings.beasts.breu = beast()
  const acts = new Set()
  run(9, () => void patrol.men.forEach((one) => acts.add(one.hand.act)))
  assert.ok(acts.has('spot') && acts.has('whisper'), [...acts].join())
  assert.equal(patrol.stage, 'watch')
})

test('peak: his traces lie clear of the trail and the rocks, and thicken towards the mountain', () => {
  const near = (x, z) => span(x - PEAK.x, z - PEAK.z)
  for (const { kind, at: [x, z], size } of TRACES) {
    const reach = REACH[kind].post * size
    assert.ok(x + reach < 209, `${kind} ${x} leste demais`)
    assert.ok(TRAIL.every(([a, b]) => span(a - x, b - z) > reach + 3), `${kind} ${x},${z} na trilha`)
    assert.ok(STONES.every((stone) => span(stone.x - x, stone.z - z) > reach * 0.72 + SHAPES[stone.shape].radius * stone.size), `${kind} ${x},${z} numa pedra`)
  }
  const kinds = new Set(TRACES.map(({ kind }) => kind))
  assert.equal(kinds.size, 6)
  const close = TRACES.filter(({ at }) => near(...at) < 105).length
  assert.ok(close > 1.5 * (TRACES.length - close), `${close} de ${TRACES.length}`)
})

test('peak: the gate swings and rings under a car, a fence that is hit falls and stands again when nobody looks', async () => {
  const { hunt, sounds, world, camera, run } = await open()
  const { gate, dread } = hunt.peak
  const eye = { x: 104, y: 40, z: -314 }
  const y = world.engine.ctx.ground.height(GATE.x, GATE.z)
  let time = 0
  const pass = (from, to, speed, watch = eye) => {
    const long = span(to[0] - from[0], to[1] - from[1])
    const vx = ((to[0] - from[0]) / long) * speed
    const vz = ((to[1] - from[1]) / long) * speed
    for (let t = 0; t < long / speed; t += 1 / 60) gate.step(1 / 60, (time += 1 / 60), { x: from[0] + vx * t, y, z: from[1] + vz * t, vx, vy: 0, vz, speed }, watch)
  }
  const idle = (seconds, watch = eye) => {
    for (let i = 0; i < seconds * 30; i++) gate.step(1 / 30, (time += 1 / 30), { x: 60, y, z: -330, vx: 0, vy: 0, vz: 0, speed: 0 }, watch)
  }
  const listen = () => {
    run(1)
    camera.position.set(eye.x, eye.y, eye.z)
    sounds.length = 0
  }
  listen()
  pass(atGate(0, -9), atGate(0, 9), 16)
  assert.ok(sounds.includes('chime'))
  assert.ok(gate.pieces.every(({ fall }) => fall.state === 'up'), 'caiu sem ninguem bater')
  let most = 0
  for (let i = 0; i < 90; i++) {
    idle(1 / 30)
    most = Math.max(most, Math.abs(gate.lean))
  }
  assert.ok(most > 0.06 && most < 0.6, `balancou ${most.toFixed(2)}`)
  const [fence] = gate.pieces
  const [x, z] = RAILS[0].at
  pass([x - 8, z + 6], [x + 5, z - 4], 14)
  idle(1.5)
  assert.notEqual(fence.fall.state, 'up')
  idle(30)
  assert.notEqual(fence.fall.state, 'up', 'levantou na vista')
  idle(24, { x: 500, y: 60, z: -320 })
  assert.equal(fence.fall.state, 'up')
  listen()
  dread.home = true
  idle(0.2)
  assert.ok(sounds.includes('chime'), 'ele voltou para casa e o sino nao tremeu')
  idle(4)
  listen()
  dread.home = false
  dread.calm = 0
  idle(0.5)
  assert.ok(sounds.includes('chime'))
})
