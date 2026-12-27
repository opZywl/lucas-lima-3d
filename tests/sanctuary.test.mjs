import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import test from 'node:test'
import '../dev/santuario.hook.mjs'

const { DT, Robot, journey, local, openRig, toHead } = await import('../dev/santuario.rig.ts')
const { Spine } = await import('../src/sanctuary/spine.ts')

const nap = () => new Promise((done) => setTimeout(done, 0))
const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const level = ({ x, z }) => 1 - 2 * (x * x + z * z)
let opened = null
const room = async () => {
  opened ??= openRig().then(async (rig) => {
    assert.equal(await rig.ready(), true, 'as paredes nao carregaram')
    return rig
  })
  const rig = await opened
  rig.put(20, 0.4, 2, 1.5)
  for (let i = 0; i < 3600 && rig.sanctuary.giant.act !== 'sleep'; i++) rig.step()
  rig.sanctuary.giant.wait = 280
  return rig
}

test('os dois pacotes cabem no orcamento', () => {
  const sizes = ['giant', 'hall'].map((name) => statSync(new URL(`../public/assets/sanctuary/${name}.bin`, import.meta.url)).size)
  assert.ok(sizes[0] + sizes[1] < 1.3 * 1024 * 1024, `${sizes}`)
})

test('dormindo, nenhum osso sai do lugar', async () => {
  const { sanctuary } = await room()
  const spine = new Spine(sanctuary.plan)
  spine.solve()
  spine.jaw(0)
  const [x, y, z] = [sanctuary.plan.eye[0], sanctuary.plan.eye[1], sanctuary.plan.eye[2]]
  const out = new Float64Array(3)
  spine.point(x, y, z, out)
  assert.ok(Math.hypot(out[0] - x, out[1] - y, out[2] - z) < 1e-3, `${out}`)
  for (let bone = 0; bone < 10; bone++) {
    const row = [0, 1, 2].map((r) => [...spine.rows.slice((bone * 3 + r) * 4, (bone * 3 + r) * 4 + 4)])
    row.forEach((line, r) => line.forEach((v, c) => assert.ok(Math.abs(v - (r === c ? 1 : 0)) < 2e-2, `osso ${bone} linha ${r} ${line}`)))
  }
})

for (const [name, options] of [
  ['devagar', { top: 10 }],
  ['no passo normal', { top: 14 }],
  ['com turbo', { top: 24, boost: true }]
])
  test(`entra de barco, sobe ate o mirante e salta no mar ${name}`, async () => {
    const rig = await room()
    const robot = new Robot(rig, { route: journey(rig.sanctuary.plan.way), ...options })
    rig.put(118, 0.6, 5, Math.PI / 2, 6)
    let [dry, high, flew, sailed] = [false, 0, 0, false]
    let i = 0
    for (; i < 90 / DT && robot.at < robot.length - 4; i++) {
      robot.drive()
      rig.step()
      const [x, y] = local(rig.state.position)
      if (!rig.state.afloat && y > 3) dry = true
      high = Math.max(high, y)
      if (rig.state.airborne && x < -58) flew += DT
      if (flew && rig.state.afloat && x < -62) sailed = true
      if (i % 200 === 0) await nap()
    }
    assert.ok(robot.at >= robot.length - 4, `parou em ${local(rig.state.position)}`)
    assert.ok(robot.worst < 1.5, `parado ${robot.worst.toFixed(1)} s em ${robot.where}`)
    assert.ok(dry, 'nao virou carro')
    assert.ok(high > 39, `nao chegou na rampa ${high}`)
    assert.ok(flew > 0.5, `voou ${flew}`)
    assert.ok(sailed, 'nao voltou a ser barco no mar')
  })

test('dez pessoas dirigindo sem rumo la dentro, ninguem fica preso', async () => {
  const rig = await room()
  const { way } = rig.sanctuary.plan
  const starts = [[20, 0.4, 2], [way[12][0], way[12][1] + 1, way[12][2]], [way[50][0], way[50][1] + 1, way[50][2]], [way[75][0], way[75][1] + 1, way[75][2]], [way[100][0], way[100][1] + 1, way[100][2]], [-6, 0.4, -14], [-34, 38, 6], [0, 26, 0], [14, 0.4, 14], [34, 0.4, 13]]
  for (const [who, [x, y, z]] of starts.entries()) {
    const random = dice((who + 11) * 7919)
    rig.put(x, y, z, random() * 6.28, 3)
    let [wish, left, still, held, worst, where, low] = [{}, 0, 0, 0, 0, null, 99]
    let anchor = [x, y, z]
    for (let i = 0; i < 120 / DT; i++) {
      const at = local(rig.state.position)
      left -= DT
      still = Math.abs(rig.state.speed) < 0.8 ? still + DT : 0
      if (left < 0 || still > 1.1) {
        const k = random()
        const steer = random() < 0.3 ? 0 : random() * 2 - 1
        left = 0.6 + random() * 1.9
        wish = still > 1.1 ? (random() < 0.7 ? { brake: 1, steer: Math.sign(steer) } : { throttle: 1, steer: Math.sign(steer) }) : k < 0.68 ? { throttle: 1, steer } : k < 0.85 ? { throttle: 1, boost: true, steer: steer * 0.4 } : k < 0.95 ? { brake: 1, steer } : { throttle: 1, hop: 1, steer }
        still = 0
      }
      rig.input(wish)
      rig.step()
      low = Math.min(low, at[1])
      if (Math.hypot(at[0] - anchor[0], at[1] - anchor[1], at[2] - anchor[2]) > 3) {
        anchor = at
        held = 0
      } else if ((held += DT) > worst) [worst, where] = [held, at]
      if (Math.hypot(at[0], at[2]) > 120) {
        rig.put(66, 0.5, 6, Math.PI / 2, 8)
        anchor = [66, 0, 6]
        held = 0
      }
      if (i % 600 === 0) await nap()
    }
    assert.ok(worst < 12, `motorista ${who} ficou ${worst.toFixed(1)} s em ${where}`)
    assert.ok(low > -5, `motorista ${who} afundou ate ${low}`)
  }
})

test('dez voltas na testa do gigante e o carro nunca cai', async () => {
  const rig = await room()
  const { giant, plan } = rig.sanctuary
  const robot = new Robot(rig, { route: toHead(plan.way), top: 13 })
  rig.put(118, 0.6, 5, Math.PI / 2, 6)
  for (let i = 0; i < 60 / DT; i++) {
    if (robot.at > robot.length - 3) {
      rig.input({ brake: Math.abs(rig.state.speed) > 0.5 ? 1 : 0, handbrake: 1 })
      if (Math.abs(rig.state.speed) < 0.3) break
    } else robot.drive()
    rig.step()
  }
  assert.equal(giant.aboard, true, `o caminho nao chega na testa ${local(rig.state.position)}`)
  const random = dice(4242)
  for (let run = 0; run < 10; run++) {
    if (run) {
      rig.put(52.5 + (random() - 0.5) * 8, 19, -7 + (random() - 0.5) * 8, random() * 6.28)
      for (let i = 0; i < 90; i++) {
        rig.input({ handbrake: run % 2 })
        rig.step()
      }
    }
    const first = [...giant.spine.back(...local(rig.state.position), [0, 0, 0])]
    rig.events.emit('horn')
    assert.equal(giant.act, 'lift')
    let [slip, high, jolt] = [0, 0, 0]
    const before = rig.state.velocity.clone()
    for (let i = 0; i < 60 / DT && giant.act !== 'sleep'; i++) {
      rig.input({ handbrake: run % 2, steer: run % 3 === 2 ? Math.sin(i * 0.05) : 0 })
      rig.step()
      const now = giant.spine.back(...local(rig.state.position), [0, 0, 0])
      slip = Math.max(slip, Math.hypot(now[0] - first[0], now[1] - first[1], now[2] - first[2]))
      high = Math.max(high, rig.state.position.y)
      jolt = Math.max(jolt, rig.state.velocity.distanceTo(before))
      before.copy(rig.state.velocity)
      assert.equal(giant.aboard, true, `volta ${run}: caiu em ${giant.act} ${giant.clock.toFixed(1)}`)
      if (i % 400 === 0) await nap()
    }
    assert.ok(high > 38, `subiu so ${high}`)
    assert.ok(slip < 1, `escorregou ${slip}`)
    assert.ok(jolt < 1.6, `solavanco ${jolt}`)
    assert.ok(level(rig.state.quaternion) > 0.95, 'tombou')
  }
})

test('quem salta la do alto cai no mar e continua navegando', async () => {
  const rig = await room()
  const { giant } = rig.sanctuary
  rig.put(52.5, 19, -7, -Math.PI / 2)
  for (let i = 0; i < 60; i++) rig.step()
  rig.events.emit('horn')
  for (let i = 0; i < 12 / DT && giant.act !== 'hold'; i++) {
    rig.input({ handbrake: 1 })
    rig.step()
  }
  assert.equal(giant.act, 'hold')
  let wet = false
  for (let i = 0; i < 14 / DT && !wet; i++) {
    rig.input({ throttle: 1 })
    rig.step()
    wet = !!rig.state.afloat && rig.state.position.y < 2
  }
  assert.ok(wet, `nao chegou na agua ${local(rig.state.position)}`)
  for (let i = 0; i < 4 / DT; i++) {
    rig.input({ throttle: 1 })
    rig.step()
  }
  assert.ok(Math.abs(rig.state.speed) > 5, `parou ${rig.state.speed}`)
  for (let i = 0; i < 40 / DT && giant.act !== 'sleep'; i++) rig.step()
  assert.equal(giant.act, 'sleep')
})
