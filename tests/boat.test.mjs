import test from 'node:test'
import assert from 'node:assert/strict'
import { createRig, upright } from '../dev/fisica.rig.ts'
import { unpackSolid } from '../src/physics/solids.ts'

const within = (value, low, high, label) => assert.ok(value >= low && value <= high, `${label} ${value.toFixed(3)} fora de ${low}..${high}`)
const sea = (z) => (z < 30 ? -6 : Math.min(3, -6 + (z - 30) * 0.21))
const shore = (options = {}) => createRig({ size: 400, cell: 1, height: (_x, z) => sea(z), surface: () => 'sand', water: () => 0, ...options })
const launch = async (options) => {
  const rig = await shore(options)
  rig.vehicle.respawn({ x: 0, y: 0.6, z: -60, yaw: 0 })
  rig.run(3)
  return rig
}

test('cai na agua, vira barco e boia parado na linha da boia', async () => {
  const world = await launch()
  assert.equal(world.state.afloat, true)
  let low = 9
  let high = -9
  world.run(4, undefined, () => {
    low = Math.min(low, world.state.position.y)
    high = Math.max(high, world.state.position.y)
  })
  within(low, -0.75, -0.3, 'altura mais baixa')
  within(high, -0.75, -0.3, 'altura mais alta')
  within(upright(world.state), 0.985, 1, 'de pe')
  within(world.state.speed, 0, 0.4, 'parado')
})

test('acelera, corre com o turbo e para sozinho', async () => {
  const { state, run } = await launch()
  const speeds = {}
  run(4, () => ({ throttle: 1 }))
  speeds.cruise = state.speed
  run(3, () => ({ throttle: 1, boost: true }))
  speeds.boost = state.speed
  run(4, () => ({}))
  speeds.idle = state.speed
  run(4, () => ({ brake: 1 }))
  speeds.back = state.speed
  console.log(speeds)
  within(speeds.cruise, 13, 19, 'cruzeiro')
  within(speeds.boost, 23, 32, 'turbo')
  within(speeds.idle, 0, 2.5, 'solto')
  within(speeds.back, 3.5, 8, 're')
})

test('faz a curva para o lado certo e o freio de mao solta a popa', async () => {
  const { state, run, vehicle } = await launch()
  run(3, () => ({ throttle: 1 }))
  let turned = 0
  let before = Math.atan2(-state.forward.x, -state.forward.z)
  run(3, () => ({ throttle: 1, steer: 1 }), () => {
    const now = Math.atan2(-state.forward.x, -state.forward.z)
    turned += Math.atan2(Math.sin(now - before), Math.cos(now - before))
    before = now
  })
  console.log('virou', ((turned * 180) / Math.PI).toFixed(0), 'graus em 3 s; de lado', vehicle.drift.toFixed(2))
  within(turned, -7, -2.6, 'giro para a direita')
  const calm = Math.abs(vehicle.drift)
  run(1.2, () => ({ throttle: 1, steer: 1, handbrake: 1 }))
  assert.ok(Math.abs(vehicle.drift) > calm, 'o freio de mao tinha de soltar a popa')
  within(upright(state), 0.8, 1, 'de pe')
})

test('chega na praia, baixa as rodas uma vez so e sai andando', async () => {
  const { state, run, vehicle } = await shore()
  vehicle.respawn({ x: 0, y: 0.6, z: -30, yaw: Math.PI })
  run(2)
  assert.equal(state.afloat, true)
  let changes = 0
  let was = state.afloat
  const seconds = run(16, () => ({ throttle: 1 }), () => {
    if (state.afloat !== was) changes++
    was = state.afloat
    return state.position.y > 1.5
  })
  console.log('saiu em', seconds.toFixed(1), 's, trocas', changes, 'z', state.position.z.toFixed(1))
  assert.ok(state.position.y > 1.5, `ficou em y ${state.position.y.toFixed(2)}, z ${state.position.z.toFixed(1)}`)
  assert.equal(changes, 1)
  assert.equal(state.afloat, false)
})

test('entra no mar andando e volta a boiar sem parar', async () => {
  const { state, run, vehicle } = await shore()
  vehicle.respawn({ x: 0, z: 70, yaw: 0 })
  run(1)
  assert.equal(state.afloat, false)
  let slowest = 99
  let opened = 0
  run(9, () => ({ throttle: 1 }), (time) => {
    if (state.afloat && !opened) opened = time
    if (time > 3) slowest = Math.min(slowest, state.speed)
  })
  console.log('virou barco em', opened.toFixed(1), 's, mais lento', slowest.toFixed(1))
  assert.equal(state.afloat, true)
  assert.ok(state.position.z < 0, `parou em z ${state.position.z.toFixed(1)}`)
  within(slowest, 5, 40, 'nao empaca na agua')
})

test('sobe uma rampa de madeira que comeca dentro da agua', async () => {
  const { state, run, vehicle, physics } = await shore()
  const angle = (16 * Math.PI) / 180
  const half = 9
  physics.addStatics([{ shape: 'box', at: [0, -0.8 + Math.sin(angle) * half - 0.15, -60 - Math.cos(angle) * half], half: [2.6, 0.15, half], quat: [Math.sin(angle / 2), 0, 0, Math.cos(angle / 2)], surface: 'wood' }])
  vehicle.respawn({ x: 0, y: 0.6, z: -40, yaw: 0 })
  run(2)
  assert.equal(state.afloat, true)
  let top = -9
  run(8, () => ({ throttle: 1 }), () => {
    top = Math.max(top, state.position.y)
    return state.position.y > 3.6
  })
  console.log('topo da rampa', top.toFixed(2))
  assert.ok(top > 3.2, `so subiu ate ${top.toFixed(2)}`)
})

test('cai da cachoeira, volta a boiar e nao vira nem quebra', async () => {
  const { state, run, vehicle, events } = await shore({ height: () => -1.3 })
  let wrecks = 0
  events.on('wreck', () => wrecks++)
  vehicle.respawn({ x: 0, y: 13, z: 0, yaw: 0, speed: 12 })
  let deepest = 9
  run(8, () => ({}), () => void (deepest = Math.min(deepest, state.position.y)))
  console.log('mais fundo', deepest.toFixed(2), 'altura', state.position.y.toFixed(2))
  assert.equal(wrecks, 0)
  assert.equal(state.afloat, true)
  within(state.position.y, -0.8, -0.2, 'altura')
  within(upright(state), 0.95, 1, 'de pe')
})

test('tomba e a boia endireita', async () => {
  const { state, run, vehicle } = await launch()
  const body = vehicle.body
  body.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true)
  run(6)
  within(upright(state), 0.95, 1, 'de pe de novo')
})

const wall = (x, z, wide, long) => ({ shape: 'box', at: [x, 1, z], half: [wide, 5, long], surface: 'stone' })

test('bate de turbo numa pedra do mar e nao entra nela', async () => {
  const { state, run, vehicle, physics, events } = await launch()
  let wrecks = 0
  events.on('wreck', () => wrecks++)
  const rock = [3, -16, 60, -80, -1280, 160, 0, 160, 160, 80, 180, 0, 160]
  assert.equal(unpackSolid(rock).points.length, 30, 'cinco cantos embaixo e cinco em cima')
  physics.addStatics([unpackSolid(rock)])
  vehicle.respawn({ x: 0, y: 0.4, z: -60, yaw: 0 })
  let nearest = 999
  let fastest = 0
  run(6, () => ({ throttle: 1, boost: true }), () => {
    if (Math.abs(state.position.x) < 3) nearest = Math.min(nearest, state.position.z + 110)
    fastest = Math.max(fastest, state.speed)
  })
  console.log('chegou a', fastest.toFixed(0), 'm/s, mais perto do centro da face', nearest.toFixed(2))
  assert.ok(fastest > 20, 'nem pegou velocidade')
  within(nearest, 0.8, 4, 'distancia ate a pedra')
  assert.equal(wrecks, 0)
  within(upright(state), 0.8, 1, 'de pe')
})

test('de frente num paredao no mar, com o acelerador preso, o barco escorre pelo lado e segue viagem', async () => {
  for (const [wide, x] of [[14, 0], [14, 5], [14, -5]]) {
    const { state, run, vehicle, physics } = await launch()
    physics.addStatics([wall(x, -92, wide, 3)])
    vehicle.respawn({ x: 0, y: 0.4, z: -60, yaw: 0 })
    let still = 0
    let worst = 0
    run(9, () => ({ throttle: 1 }), () => {
      still = state.position.z < -80 && state.speed < 1.5 ? still + 1 / 60 : 0
      worst = Math.max(worst, still)
    })
    console.log('parado no paredao', worst.toFixed(2), 's, passou para', state.position.x.toFixed(0), state.position.z.toFixed(0))
    assert.ok(worst < 1, `ficou ${worst.toFixed(1)} s parado contra o paredao`)
    assert.ok(Math.hypot(state.position.x, state.position.z + 88) > 12, 'nao saiu do paredao')
  }
})

test('de turbo contra a costa ingreme o barco quica, assenta logo e sai de lado', async () => {
  for (const [steep, aim] of [[1.1, 0], [1.6, 0], [1.6, 0.6], [2.6, 0], [2.6, -0.5]]) {
    const { state, run, vehicle } = await shore({ height: (_x, z) => Math.max(-6, Math.min(16, (z - 20) * steep)) })
    vehicle.respawn({ x: 0, y: 0.4, z: -26, yaw: Math.PI + aim, afloat: true })
    let hit = 0
    let tilted = 0
    let top = -9
    let speed = 0
    run(7, () => ({ throttle: 1, boost: true }), (time) => {
      if (!hit && speed - state.speed > 2.5) hit = time
      speed = state.speed
      if (!hit) return
      tilted += upright(state) < 0.75 ? 1 / 60 : 0
      top = Math.max(top, state.position.y)
      return time - hit > 2.6
    })
    console.log('ladeira', steep, 'mira', aim, 'inclinado', tilted.toFixed(2), 's, subiu', top.toFixed(1), 'm, de pe', upright(state).toFixed(2), 'foi para', state.position.x.toFixed(0), state.position.z.toFixed(0))
    assert.ok(hit, 'nem bateu')
    assert.ok(tilted < 0.45, `ficou ${tilted.toFixed(2)} s de bico para cima`)
    assert.ok(top < 1.5, `subiu ${top.toFixed(1)} m pela costa`)
    assert.ok(Math.abs(state.position.x) > 12, 'nao saiu de lado')
  }
})

test('encalhado entre pedras, o socorro tira o barco sem mandar para a terra', async () => {
  const { state, run, vehicle, physics } = await launch()
  physics.addStatics([wall(-3.4, -84, 2.2, 4), wall(3.4, -84, 2.2, 4), wall(0, -89, 6, 1)])
  vehicle.respawn({ x: 0, y: 0.4, z: -60, yaw: 0 })
  run(3, () => ({ throttle: 1, boost: true }))
  const { x, z } = state.position
  assert.ok(z < -70, `nem chegou nas pedras, z ${z.toFixed(1)}`)
  let far = 0
  run(6, () => ({ throttle: 1 }), () => void (far = Math.max(far, Math.hypot(state.position.x - x, state.position.z - z))))
  console.log('afastou', far.toFixed(1), 'm')
  assert.ok(far > 4, `ficou preso em ${x.toFixed(1)}, ${z.toFixed(1)}`)
  assert.equal(state.afloat, true)
  assert.ok(state.position.z < 0, 'foi parar na terra')
})

test('cercado por todos os lados, volta para o ultimo ponto livre no mar e guarda o da terra', async () => {
  const { state, run, vehicle, physics } = await shore()
  vehicle.respawn({ x: 0, z: 70, yaw: 0 })
  run(1.5)
  run(9, () => ({ throttle: 1 }))
  assert.equal(state.afloat, true)
  const { x, z } = state.position
  physics.addStatics([wall(x - 4.6, z, 1, 6), wall(x + 4.6, z, 1, 6), wall(x, z - 5.6, 6, 1), wall(x, z + 5.6, 6, 1)])
  let back = 0
  run(16, () => ({ throttle: 1 }), (time) => {
    if (Math.hypot(state.position.x - x, state.position.z - z) < 8) return false
    back = time
    return true
  })
  console.log('voltou em', back.toFixed(1), 's para z', state.position.z.toFixed(1), 'estava em', z.toFixed(1))
  assert.ok(back > 0, 'ficou preso no cercado')
  within(state.position.z, z, 25, 'z no mar')
  assert.ok(vehicle.safe.z > 40, `perdeu o ponto seguro da terra, z ${vehicle.safe.z.toFixed(1)}`)
  run(1)
  assert.equal(state.afloat, true)
})
