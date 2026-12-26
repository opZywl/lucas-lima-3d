import test from 'node:test'
import assert from 'node:assert/strict'
import { createRig, upright } from '../dev/fisica.rig.ts'
import { gentleWaves } from '../src/physics/water.ts'
import { arch, bouncer, hoop, HOLE, HOOP, kicker } from '../src/shores/rules/build.ts'
import { EDGE, withRing } from '../src/shores/rules/current.ts'
import { Moorings } from '../src/shores/rules/moorings.ts'
import { AFTER, ARCH, GUESTS, LEAPS, LOOP, PAIRS, track } from '../src/shores/rules/play.ts'
import { Raft } from '../src/shores/rules/raft.ts'
import { Springboard } from '../src/shores/rules/springboard.ts'
import { Slalom } from '../src/shores/rules/slalom.ts'
import { TOYS, toy } from '../src/shores/rules/toys.ts'

const within = (value, low, high, label) => assert.ok(value >= low && value <= high, `${label} ${value.toFixed(3)} fora de ${low}..${high}`)
const ocean = (options = {}) => createRig({ size: 1400, cell: 7, height: () => -12, surface: () => 'sand', water: () => 0, ...options })
const lean = (body) => {
  const q = body.rotation()
  return 1 - 2 * (q.x * q.x + q.z * q.z)
}

test('cada brinquedo boia em pe na altura certa', async () => {
  const { physics, run, vehicle } = await ocean()
  physics.setWaves((x, z, time) => gentleWaves(x, z, time) * 0.4)
  const moorings = new Moorings(physics)
  vehicle.respawn({ x: 0, y: 0.6, z: 0, afloat: true })
  const names = Object.keys(TOYS)
  const lines = names.map((name, i) => moorings.add(toy(name, `t ${name}`, -28 + i * 8, -20), TOYS[name].anchor, TOYS[name].crown))
  run(6)
  const mean = names.map(() => 0)
  const tilt = names.map(() => 1)
  let count = 0
  run(6, undefined, () => {
    count++
    lines.forEach(({ index }, i) => {
      const body = physics.dynamics.bodies[index]
      mean[i] += body.translation().y
      tilt[i] = Math.min(tilt[i], lean(body))
    })
  })
  names.forEach((name, i) => {
    console.log(name, 'altura', (mean[i] / count).toFixed(2), 'esperada', TOYS[name].sits, 'pior inclinacao', tilt[i].toFixed(3))
    within(mean[i] / count, TOYS[name].sits - 0.12, TOYS[name].sits + 0.12, name)
    if (TOYS[name].anchor.upright) within(tilt[i], 0.96, 1.01, `${name} em pe`)
  })
})

test('o barco atropela cada brinquedo: ele sai do caminho, balanca e volta para casa', async () => {
  for (const name of Object.keys(TOYS)) {
    const { physics, run, vehicle, state } = await ocean()
    const moorings = new Moorings(physics)
    const line = moorings.add(toy(name, name, 0.4, -50), TOYS[name].anchor, TOYS[name].crown)
    vehicle.respawn({ x: 0, y: 0.4, z: -12, yaw: 0, afloat: true })
    let before = 0
    let least = 99
    let far = 0
    let high = -9
    let worst = 1
    const body = physics.dynamics.bodies[line.index]
    run(5.2, () => ({ throttle: 1 }), () => {
      const { x, y, z } = body.translation()
      if (state.position.z > -46 && Math.hypot(x - 0.4, z + 50) < 0.6) before = state.speed
      else least = Math.min(least, state.speed)
      far = Math.max(far, Math.hypot(x - 0.4, z + 50))
      high = Math.max(high, y)
      worst = Math.min(worst, lean(body))
    })
    vehicle.respawn({ x: 30, y: 0.4, z: -50, yaw: 0, afloat: true })
    run(9)
    const { x, z } = body.translation()
    const rest = Math.hypot(x - 0.4, z + 50)
    console.log(name.padEnd(8), 'barco', before.toFixed(1), '->', least.toFixed(1), 'empurrado', far.toFixed(1), 'm, subiu', high.toFixed(1), 'inclinou', worst.toFixed(2), 'voltou a', rest.toFixed(1), 'm', 'em pe', lean(body).toFixed(2), 'vida', vehicle.health?.toFixed?.(2))
    assert.ok(far > 0.8, `${name} nem se mexeu`)
    within(rest, 0, (TOYS[name].anchor.slack ?? 0) + 1.4, `${name} longe de casa`)
    within(upright(state), 0.95, 1.01, 'barco em pe')
    if (TOYS[name].anchor.upright) within(lean(body), 0.93, 1.01, `${name} deitado`)
  }
})

test('as rampas jogam o barco por dentro do aro, de qualquer jeito que ele chegue, e ele cai em pe', async () => {
  const tries = []
  for (const jump of LEAPS)
    for (const boost of [false, true])
      for (const [lean, aside, back, hold] of [[0, -1.6, 62, 1], [0, 0, 56, 1], [0, 0.8, 68, 1], [0, 1.6, 68, 1], [-35, 0, 40, 1], [-20, 1.5, 40, 1], [20, -1.5, 40, 1], [35, 0, 40, 1], [8, 0, 44, 0.3]])
        tries.push({ jump, boost, lean, aside, back, hold })
  const seen = { hole: 0, air: 9, high: 0, rolls: 0 }
  for (const { jump, boost, lean, aside, back, hold } of tries) {
    const { physics, run, vehicle, state } = await ocean()
    physics.setWaves((x, z, time) => gentleWaves(x, z, time) * 0.4)
    const { x, z, yaw, hoop: ring } = jump
    const fx = -Math.sin(yaw)
    const fz = -Math.cos(yaw)
    const ramp = new Raft(physics, kicker().parts, kicker().feel)
    ramp.moor(x, z, yaw)
    const board = new Springboard(physics, vehicle.body, ramp, AFTER)
    const gate = new Raft(physics, hoop().parts, hoop().feel)
    gate.moor(ring[0], ring[1], yaw)
    const turn = yaw + (lean * Math.PI) / 180
    vehicle.respawn({ x: x - fx * 5 + Math.sin(turn) * back, y: 0.4, z: z - fz * 5 + Math.cos(turn) * back + aside, yaw: turn, afloat: true })
    const far = ({ x: a, z: b }) => (a - x) * fx + (b - z) * fz
    let hole = null
    let air = 0
    let high = -9
    run(hold < 1 ? 9 : 7, () => ({ throttle: far(state.position) < 40 ? hold : 0, boost: boost && far(state.position) < 0 }), () => {
      const { position: p } = state
      high = Math.max(high, p.y)
      if (board.flying) air += 1 / 60
      if (hole === null && far(p) >= AFTER) hole = Math.hypot((p.x - ring[0]) * fz + (p.z - ring[1]) * fx, p.y + 0.8 - HOOP)
    })
    const label = `${boost ? 'turbo' : 'cruzeiro'} inclinado ${lean} de lado ${aside} de ${back} m`
    assert.equal(board.kicks, 1, `${label}: chutes`)
    assert.ok(hole !== null && hole < HOLE - 1.6, `${label}: passou a ${hole} m do centro do aro`)
    within(air, 0.8, 1.2, `${label}: tempo no ar`)
    within(upright(state), 0.93, 1.01, `${label}: em pe`)
    assert.equal(state.afloat, true, `${label}: boia`)
    assert.equal(board.rolls, Number(boost && hold === 1), `${label}: giro`)
    seen.hole = Math.max(seen.hole, hole)
    seen.air = Math.min(seen.air, air)
    seen.high = Math.max(seen.high, high)
    seen.rolls += board.rolls
  }
  console.log('saltos', tries.length, 'pior erro no aro', seen.hole.toFixed(2), 'm, menos ar', seen.air.toFixed(2), 's, mais alto', seen.high.toFixed(1), 'm, giros', seen.rolls)
})

test('o pula pula devolve o barco sem prender', async () => {
  const { physics, run, vehicle, state } = await ocean()
  const raft = new Raft(physics, bouncer().parts, bouncer().feel)
  raft.moor(0, -50)
  vehicle.respawn({ x: 0.5, y: 0.4, z: 0, yaw: 0, afloat: true })
  let hit = 0
  let back = 0
  run(5, () => ({ throttle: hit ? 0 : 1 }), () => {
    if (state.position.z < -42.5) hit ||= state.speed
    if (hit) back = Math.max(back, state.position.z)
  })
  console.log('bateu a', hit.toFixed(1), 'voltou ate', back.toFixed(1), 'em pe', upright(state).toFixed(2))
  within(upright(state), 0.93, 1.01, 'em pe')
  assert.ok(back > -40, 'tinha de ser jogado para tras')
})

test('slalom: volta certa, portao perdido e desistencia', () => {
  const game = new Slalom(ARCH, PAIRS)
  const ride = (aside = () => 0, end = LOOP + 6) => {
    const seen = []
    for (let s = -8; s < end; s += 0.25) {
      const at = track(s, { x: 0, z: 0, dx: 0, dz: 0 })
      const off = aside(s)
      const news = game.step(at.x - at.dz * off, at.z + at.dx * off, 0.25 / 15, true)
      if (news) seen.push(news)
    }
    return seen
  }
  const swerve = (s) => {
    let best = 0
    let least = 1e9
    PAIRS.forEach((pair, k) => {
      const at = track((LOOP * (k + 1)) / (PAIRS.length + 1), { x: 0, z: 0, dx: 0, dz: 0 })
      const gap = Math.abs(((s + LOOP) % LOOP) - (LOOP * (k + 1)) / (PAIRS.length + 1))
      const offset = (pair.x - at.x) * -at.dz + (pair.z - at.z) * at.dx
      if (gap < least) {
        least = gap
        best = offset * Math.max(0, 1 - gap / 14)
      }
    })
    return best
  }
  const seen = ride(swerve)
  console.log(seen.join(' '), game.seconds.toFixed(1))
  assert.deepEqual(seen, ['start', ...PAIRS.map(() => 'gate'), 'finish'])
  within(game.seconds, 14, 20, 'tempo')
  const clean = game.seconds
  game.stop()
  const lazy = ride()
  assert.equal(lazy.filter((news) => news === 'missed').length, 4)
  assert.equal(lazy.at(-1), 'finish')
  within(game.seconds - clean, 7.5, 8.5, 'castigo')
  ride(swerve, 60)
  assert.equal(game.running, true)
  const away = []
  for (let i = 0; i < 400; i++) away.push(game.step(-100 + i * 0.5, 460 + i * 0.4, 1 / 60, true))
  assert.ok(away.includes('lost'))
  assert.equal(game.running, false)
})

test('a corrente segura o barco perto do anel e traz de volta', async () => {
  const { physics, run, vehicle, state } = await ocean({ size: 1600, cell: 8 })
  physics.setWaves(() => 0, withRing(null))
  const far = () => Math.hypot(state.position.x, state.position.z)
  vehicle.respawn({ x: 330, y: 0.4, z: 330, yaw: -Math.PI * 0.75, afloat: true })
  let most = 0
  run(26, () => ({ throttle: 1, boost: true }), () => {
    most = Math.max(most, far())
  })
  console.log('com turbo chega a', most.toFixed(0), 'm')
  within(most, 600, 690, 'mais longe')
  let time = 0
  run(40, () => ({}), (at) => {
    time = at
    return far() < EDGE + 14
  })
  console.log('solto volta em', time.toFixed(0), 's')
  within(time, 1, 32, 'volta')
  const { x, z } = state.position
  const out = { x: 0, z: 0 }
  withRing(null)(x * 0.5, z * 0.5, out)
  assert.deepEqual(out, { x: 0, z: 0 })
})

test('o parque cabe no mar: nada encosta em nada', () => {
  const all = [...GUESTS.map(({ toy: name, x, z }) => ({ name, x, z, r: name === 'roller' ? 2.6 : 2.2 }))]
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) assert.ok(Math.hypot(all[i].x - all[j].x, all[i].z - all[j].z) > all[i].r + all[j].r + 0.5, `${all[i].name} encosta em ${all[j].name}`)
  assert.ok(arch().parts.length > 0)
})
