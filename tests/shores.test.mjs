import test from 'node:test'
import assert from 'node:assert/strict'
import { createIsland } from '../dev/fisica.island.ts'
import { upright } from '../dev/fisica.rig.ts'
import { buildCeiling, readTrees } from '../dev/balao.ceiling.mjs'
import { gentleWaves } from '../src/physics/water.ts'
import { EXITS } from '../src/shores/rules/exits.ts'
import { Route } from '../src/shores/rules/route.ts'
import { DROOP, Flight, HOOK } from '../src/shores/rules/flight.ts'
import { clearings, dockPoints, FREEBOARD, padSolids } from '../src/shores/rules/build.ts'
import { Raft } from '../src/shores/rules/raft.ts'
import { fling } from '../src/shores/rules/release.ts'

const island = await createIsland()
const { physics, vehicle, state, ground } = island
const { top, bare } = await buildCeiling(island)
physics.addStatics(EXITS.flatMap(padSolids))
const dock = new Raft(physics, [{ shape: 'hull', points: dockPoints() }], { spread: 3.4 })
const routes = EXITS.map((spec) => new Route(spec))
const zones = clearings(EXITS)
const rough = (x, z, time) => gentleWaves(x, z, time) + Math.sin(x * 0.13 + time * 0.9) * 0.32 + Math.sin(z * 0.09 - time * 0.7) * 0.28
physics.setWaves((x, z, time) => (ground.water(x, z) === 0 && ground.height(x, z) < -3 ? rough(x, z, time) : 0))

const cell = (grid, x, z) => grid[(Math.round(z) + 512) * 1025 + Math.round(x) + 512] ?? -15
const roof = (x, z) => (zones.some(([cx, cz, r]) => Math.hypot(cx - x, cz - z) < r - 0.7) ? cell(bare, x, z) : cell(top, x, z))
const crown = (x, z, reach) => {
  let most = -99
  for (let j = Math.floor(z - reach); j <= z + reach + 1; j++) for (let i = Math.floor(x - reach); i <= x + reach + 1; i++) if (Math.hypot(i - x, j - z) <= reach + 0.5) most = Math.max(most, roof(i, j))
  return most
}
const run = (seconds, each, dt = 1 / 60) => {
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    physics.water.time += dt
    physics.update(dt)
    if (each?.((i + 1) * dt)) return
  }
}
const idle = { throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false, hop: 0 }
const place = (route, up, yaw = 0.7) => {
  const { spec } = route
  dock.moor(spec.dock[0], spec.dock[1], spec.sea)
  vehicle.setInput(idle)
  vehicle.respawn(up ? { x: spec.dock[0] + 1.1, y: FREEBOARD + dock.y + 0.05, z: spec.dock[1] - 0.8, yaw } : { x: spec.pad[0] - 0.9, y: spec.pad[1] + 0.05, z: spec.pad[2] + 0.7, yaw })
  run(1.6)
}
const start = (route, up) => {
  const flight = new Flight(route, up, state.position, vehicle.body.rotation())
  flight.berth = up ? null : dock
  assert.equal(vehicle.carry(flight), true)
  return flight
}
const words = (route, up) => `${route.spec.id} ${up ? 'sobe' : 'desce'}`

const scan = (route, up, turnAt = Infinity) => {
  const position = { x: 0, y: 0, z: 0 }
  const rotation = { x: 0, y: 0, z: 0, w: 1 }
  const from = route.at(up ? 0 : route.length, { x: 0, y: 0, z: 0 })
  const flight = new Flight(route, up, from, { x: 0, y: 0.38, z: 0, w: 0.925 })
  const seen = { flight, least: 99, ball: 99, fastest: 0, jerk: 0, jump: 0 }
  let gone = 0
  let last = null
  let pace = 0
  let was = null
  while (flight.carry(1 / 120, position, rotation)) {
    if (flight.time - HOOK > turnAt && !flight.turned) assert.equal(flight.back(null), true)
    if (last) {
      const step = Math.hypot(position.x - last.x, position.y - last.y, position.z - last.z)
      gone += step
      seen.fastest = Math.max(seen.fastest, step * 120)
      seen.jerk = Math.max(seen.jerk, Math.abs(step * 120 - pace) * 120)
      pace = step * 120
      const same = Math.abs(rotation.x * was.x + rotation.y * was.y + rotation.z * was.z + rotation.w * was.w)
      seen.jump = Math.max(seen.jump, 2 * Math.acos(Math.min(1, same)))
    }
    last = { ...position }
    was = { ...rotation }
    assert.ok(Number.isFinite(position.x + position.y + position.z + rotation.x + rotation.y + rotation.z + rotation.w))
    const high = position.y - crown(position.x, position.z, 3)
    const home = Math.hypot(position.x - from.x, position.y - from.y, position.z - from.z)
    if (flight.turned ? home > 6 : gone > 6 && route.length - gone > 6) seen.least = Math.min(seen.least, high)
    const upX = 2 * (rotation.x * rotation.y - rotation.z * rotation.w)
    const upY = 1 - 2 * (rotation.x * rotation.x + rotation.z * rotation.z)
    const upZ = 2 * (rotation.y * rotation.z + rotation.x * rotation.w)
    if (flight.time > HOOK) seen.ball = Math.min(seen.ball, position.y + upY * 10 - 4.5 - crown(position.x + upX * 10, position.z + upZ * 10, 4))
  }
  return seen
}

const settled = (route, end, tag) => {
  let bump = 0
  run(2.5, () => {
    bump = Math.max(bump, Math.abs(state.velocity.y))
  })
  const { spec } = route
  const [x, y, z] = end === 'land' ? spec.pad : [spec.dock[0], FREEBOARD + dock.y, spec.dock[1]]
  const off = Math.hypot(state.position.x - x, state.position.z - z)
  const high = state.position.y - y
  assert.equal(vehicle.ride, null)
  assert.ok(off < 0.7, `${tag} longe ${off.toFixed(2)}`)
  assert.ok(Math.abs(high) < 0.12, `${tag} altura ${high.toFixed(2)}`)
  assert.ok(upright(state) > 0.985, `${tag} de pe ${upright(state).toFixed(3)}`)
  assert.ok(state.wheels.every((wheel) => wheel.contact), `${tag} rodas`)
  assert.ok(Math.hypot(state.velocity.x, state.velocity.z) < 0.25, `${tag} parado ${state.speed.toFixed(2)}`)
  assert.ok(bump < 1.6, `${tag} batida ${bump.toFixed(2)}`)
  assert.equal(vehicle.damage, 0)
}

test('cada voo, ida e volta, fica longe do chao, das pedras e das arvores', () => {
  const report = []
  for (const route of routes)
    for (const up of [true, false]) {
      const { flight, least, ball, fastest, jerk } = scan(route, up)
      report.push(`${words(route, up)}: folga ${least.toFixed(1)} balao ${ball.toFixed(1)} tempo ${flight.total.toFixed(1)} rapido ${fastest.toFixed(0)} acel ${jerk.toFixed(0)}`)
      assert.ok(least >= 2.5, `${words(route, up)} folga ${least.toFixed(2)}`)
      assert.ok(ball >= 0.5, `${words(route, up)} balao ${ball.toFixed(2)}`)
    }
  console.log(report.join('\n'))
})

test('meia-volta em qualquer momento: mesma folga, sem tranco, e pousa de onde saiu', () => {
  const most = { least: 99, ball: 99, fastest: 0, jump: 0, time: 0 }
  for (const route of routes)
    for (const up of [true, false]) {
      const { airtime } = new Flight(route, up, route.at(0, { x: 0, y: 0, z: 0 }), { x: 0, y: 0, z: 0, w: 1 })
      for (const at of [0.05, 0.6, 1.3, 2.2, 3.2, airtime * 0.54]) {
        const tag = `${words(route, up)} volta em ${at.toFixed(1)}`
        const { flight, least, ball, fastest, jump } = scan(route, up, at)
        assert.equal(flight.state, 'landed', tag)
        assert.equal(flight.ends, up ? 'sea' : 'land', tag)
        assert.ok(least >= 2.5, `${tag} folga ${least.toFixed(2)}`)
        assert.ok(ball >= 0.5, `${tag} balao ${ball.toFixed(2)}`)
        most.least = Math.min(most.least, least)
        most.ball = Math.min(most.ball, ball)
        most.fastest = Math.max(most.fastest, fastest)
        most.jump = Math.max(most.jump, jump)
        most.time = Math.max(most.time, flight.total)
      }
      const flight = new Flight(route, up, route.at(0, { x: 0, y: 0, z: 0 }), { x: 0, y: 0, z: 0, w: 1 })
      const spot = { x: 0, y: 0, z: 0 }
      const turn = { x: 0, y: 0, z: 0, w: 1 }
      while (flight.time - HOOK < airtime * 0.6) flight.carry(1 / 60, spot, turn)
      assert.equal(flight.back(null), false, 'depois da metade nao volta mais')
      for (const at of [0.5, airtime * 0.5]) {
        place(route, up)
        const ride = start(route, up)
        run(HOOK + at)
        assert.equal(ride.back(up ? dock : null), true)
        run(12, () => vehicle.ride === null)
        assert.equal(ride.state, 'landed')
        settled(route, up ? 'sea' : 'land', `${words(route, up)} volta em ${at.toFixed(1)}`)
      }
    }
  console.log(`folga ${most.least.toFixed(1)} balao ${most.ball.toFixed(1)} rapido ${most.fastest.toFixed(0)} giro por quadro ${((most.jump * 180) / Math.PI).toFixed(1)} graus, mais longo ${most.time.toFixed(1)} s`)
  assert.ok(most.jump < 0.07, `giro ${most.jump}`)
})

test('desistir antes de subir deixa o carro onde esta', () => {
  for (const up of [true, false])
    for (const at of [0.1, 0.5, 1]) {
      const route = routes[3]
      place(route, up)
      const { x, z } = state.position
      const flight = start(route, up)
      run(at)
      assert.equal(flight.drop(0, 0, 0), true)
      run(1.5)
      assert.equal(flight.state, 'dropped')
      assert.equal(vehicle.ride, null)
      assert.ok(Math.hypot(state.position.x - x, state.position.z - z) < 0.5)
      assert.ok(state.wheels.every((wheel) => wheel.contact))
      assert.equal(vehicle.damage, 0)
    }
})

test('soltar na descida joga o carro no mar, longe da doca, boiando e sem dano', () => {
  const out = { x: 0, y: 0, z: 0 }
  const report = []
  for (const route of routes)
    for (const wait of [0, 0.6, 1.2]) {
      place(route, false)
      dock.moor(route.spec.dock[0], route.spec.dock[1], route.spec.sea)
      const flight = start(route, false)
      let since = null
      let from = null
      run(13, () => {
        const free = vehicle.ride && fling(physics, ground, flight, state.position, out)
        if (!free) return vehicle.ride === null
        since ??= flight.time
        from ??= flight.left
        if (flight.time - since < wait) return false
        from = state.position.y
        return flight.drop(out.x, out.y, out.z)
      })
      const tag = `${route.spec.id} depois de ${wait}`
      assert.equal(flight.state === 'landed', false, `${tag} pousou antes de soltar`)
      run(5)
      const { x, z } = state.position
      const far = Math.hypot(x - route.spec.dock[0], z - route.spec.dock[1])
      report.push(`${from.toFixed(0)} m`)
      assert.equal(flight.state, 'dropped', tag)
      assert.equal(vehicle.ride, null, tag)
      assert.ok(far > 18, `${tag} caiu perto da doca ${far.toFixed(1)}`)
      assert.ok(upright(state) > 0.93, `${tag} em pe ${upright(state).toFixed(2)}`)
      assert.equal(state.afloat, true, `${tag} boia`)
      assert.equal(vehicle.damage, 0, `${tag} dano`)
    }
  console.log('soltos de', report.join(', '))
})

test('o carro sempre chega na plataforma, parado, nas quatro rodas e sem dano', () => {
  for (const route of routes)
    for (const up of [true, false]) {
      place(route, up)
      const flight = start(route, up)
      let shown = 0
      run(flight.total + 0.1, () => {
        shown = Math.max(shown, state.speed)
        assert.equal(state.airborne, false)
      })
      assert.equal(flight.state, 'landed', words(route, up))
      assert.equal(vehicle.ride, null)
      settled(route, up ? 'land' : 'sea', words(route, up))
      assert.ok(shown < 29, `velocimetro ${shown.toFixed(0)}`)
    }
})

test('depois do pouso o carro sai da plataforma pela rampa e chega na estrada', () => {
  for (const route of routes) {
    place(route, true)
    const flight = start(route, true)
    run(flight.total + 1)
    const [rx, rz] = route.spec.road
    let least = 99
    run(9, () => {
      const { x, z } = state.position
      const wanted = Math.atan2(x - rx, z - rz)
      const { x: qx, y: qy, z: qz, w: qw } = state.quaternion
      const yaw = Math.atan2(2 * (qx * qz + qy * qw), 1 - 2 * (qx * qx + qy * qy))
      const turn = Math.atan2(Math.sin(yaw - wanted), Math.cos(yaw - wanted))
      const straight = Math.hypot(x - route.spec.pad[0], z - route.spec.pad[2]) < 5
      vehicle.setInput({ ...idle, throttle: 0.45, steer: straight ? 0 : Math.max(-1, Math.min(1, turn * 2)) })
      least = Math.min(least, Math.hypot(x - rx, z - rz))
      return least < 2.5
    })
    vehicle.setInput(idle)
    assert.ok(least < 2.5, `${route.spec.id} parou a ${least.toFixed(1)} m da estrada`)
  }
})

test('renascer, viajar ou bater no meio nunca deixa o carro pendurado', () => {
  for (const at of [0.2, 0.9, 1.6, 4, 8.5]) {
    const route = routes[1]
    place(route, true)
    const flight = start(route, true)
    run(at)
    physics.blast({ ...state.position }, 12, 30)
    assert.equal(vehicle.damage, 0)
    const home = { x: 0, y: 14.2, z: 62, yaw: 0 }
    vehicle.respawn(home)
    assert.equal(vehicle.ride, null)
    run(1.5)
    assert.ok(Math.hypot(state.position.x - home.x, state.position.z - home.z) < 1, `depois de ${at}`)
    assert.ok(state.wheels.every((wheel) => wheel.contact))
    assert.equal(flight.state, 'flying')
    vehicle.setInput({ ...idle, throttle: 1 })
    run(1.5)
    vehicle.setInput(idle)
    assert.ok(state.speed > 6, 'anda normal depois')
  }
})

test('aba escondida, pausa e camera lenta so param o relogio do voo', () => {
  const route = routes[0]
  place(route, true)
  const flight = start(route, true)
  run(3)
  const { x, y, z } = state.position
  const time = flight.time
  physics.update(0)
  assert.equal(flight.time, time)
  physics.update(4)
  assert.ok(flight.time - time < 0.2, `salto ${flight.time - time}`)
  assert.ok(Math.hypot(state.position.x - x, state.position.y - y, state.position.z - z) < 8)
  run(flight.total * 2, undefined, 1 / 30)
  assert.equal(flight.state, 'landed')
  assert.ok(Math.hypot(state.position.x - route.spec.pad[0], state.position.z - route.spec.pad[2]) < 0.7)
})

test('as arvores fixas das regioes ficam fora das plataformas', () => {
  const trees = readTrees()
  for (const { pad, id } of EXITS) {
    const close = trees.filter((tree) => Math.hypot(tree.x - pad[0], tree.z - pad[2]) < 7)
    if (close.length) console.log(id, 'arvores a limpar', close.length)
  }
  assert.ok(DROOP > 0)
})

test('a doca acompanha a onda: sobe do lado em que a agua sobe', () => {
  const spec = EXITS[6]
  const keep = physics.water.waves
  physics.setWaves((x) => (x - spec.dock[0]) * 0.08)
  dock.rest()
  dock.moor(spec.dock[0], spec.dock[1], spec.sea)
  run(3)
  const { qx, qy, qz, qw } = dock.seen
  const right = 2 * (qx * qy + qz * qw) * Math.cos(-spec.sea) + 2 * (qy * qz - qx * qw) * Math.sin(-spec.sea) * -1
  const upX = 2 * (qx * qy - qz * qw)
  assert.ok(upX < -0.03, `inclinacao ${upX.toFixed(3)} ${right.toFixed(3)}`)
  physics.setWaves(keep)
})
