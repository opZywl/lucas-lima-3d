import test from 'node:test'
import assert from 'node:assert/strict'
import { createRig, upright } from '../dev/fisica.rig.ts'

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
