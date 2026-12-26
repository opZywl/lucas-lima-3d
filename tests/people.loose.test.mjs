import assert from 'node:assert/strict'
import test from 'node:test'
import { createLive } from '../dev/gente.live.mjs'
import { measure, POSE } from '../src/people/mind/things.ts'

const DT = 1 / 60
const spot = (x, z, pose = 'talk', yaw = 0, more = {}) => ({ at: [x, 0, z], yaw, pose, biome: 'lucas', ...more })
const circle = (x, z, far = 0.8) => [0, 1, 2, 3].map((i) => spot(x + Math.sin(i * 1.57) * far, z + Math.cos(i * 1.57) * far, 'talk', i * 1.57))
const forms = (town) => town.handles.map((handle) => measure(town.physics.dynamics.bodies[handle]))
const buried = (town, form, handle, { actor }, high) => {
  const { pose } = town.physics.dynamics
  const s = handle * POSE
  const [x, y, z, w] = pose.subarray(s + 3, s + 7)
  const [rx, ry, rz] = [actor.x - pose[s], actor.y + high - pose[s + 1], actor.z - pose[s + 2]]
  const axes = [
    [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
    [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
    [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]
  ]
  return Math.min(...axes.map(([a, b, c], k) => form[3 + k] - Math.abs(rx * a + ry * b + rz * c - form[k])))
}
const inCar = ({ car: { position, forward } }, { actor }) => {
  const rx = actor.x - position.x
  const rz = actor.z - position.z
  const ahead = rx * forward.x + rz * forward.z
  const side = rx * -forward.z + rz * forward.x
  return Math.abs(side) < 0.85 && Math.abs(ahead) < 2 && actor.y - position.y < (ahead > 0.85 ? 1 : 1.6)
}

test('letra que voa na direcao da turma: quase todos saltam ou tombam, e ninguem fica dentro dela', async (t) => {
  let reacted = 0
  let people = 0
  let inside = 0
  let frames = 0
  for (const [seed, speed] of [[1, 9], [2, 14], [3, 20], [4, 26]]) {
    const town = await createLive({ plan: { spots: circle(0, 0) }, loose: [['letter', 0, -9]], seed })
    for (let i = 0; i < 20; i++) town.live(DT)
    const [form] = forms(town)
    town.throwAt(0, 0.2, 1.4, -7, 0, 4, speed, 1)
    const moved = new Set()
    for (let i = 0; i < 240; i++) {
      town.live(DT)
      for (const p of town.people) {
        if (p.mode === 'leap' || p.mode === 'fly' || p.mode === 'react') moved.add(p.id)
        frames++
        if ([0.4, 1].some((high) => buried(town, form, town.handles[0], p, high) > 0.05)) inside++
      }
    }
    reacted += moved.size
    people += town.people.length
  }
  t.diagnostic(`${reacted} de ${people} reagiram, ${inside} quadros dentro da letra em ${frames}`)
  assert.ok(reacted >= people * 0.7, `so ${reacted} de ${people} reagiram`)
  assert.ok(inside <= 3, `${inside} quadros com alguem dentro da letra`)
})

test('caixa que sai do lugar libera o chao antigo e vira parede no novo', async () => {
  const town = await createLive({ plan: { spots: [spot(9, 9)] }, loose: [['crate', 0, -6]] })
  for (let i = 0; i < 20; i++) town.live(DT)
  const { solids, physics, handles, mind } = town
  assert.equal(mind.clutter.matched, 1)
  assert.ok(solids.hit(0, 0, -6), 'a caixa parada devia ocupar o lugar')
  town.throwAt(0, 5, 0.1, -3, 0, 0, 0)
  for (let i = 0; i < 90; i++) town.live(DT)
  const [x, , z] = physics.dynamics.pose.subarray(handles[0] * POSE, handles[0] * POSE + 3)
  assert.ok(!solids.hit(0, 0, -6), 'o lugar antigo continua fechado')
  assert.ok(solids.hit(x, 0, z), 'a caixa nova nao fecha o lugar novo')
  physics.reset(handles[0])
  for (let i = 0; i < 90; i++) town.live(DT)
  assert.ok(solids.hit(0, 0, -6) && !solids.hit(x, 0, z), 'a caixa que voltou devia fechar so o lugar de sempre')
  assert.equal(mind.clutter.strays, 0)
})

test('quem perde o lugar para uma caixa espera do lado e volta quando ela sai', async () => {
  const town = await createLive({ plan: { spots: [spot(0, 0, 'idle')] }, loose: [['crate', 0, -9]], seed: 5 })
  for (let i = 0; i < 20; i++) town.live(DT)
  const [p] = town.people
  const [form] = forms(town)
  town.throwAt(0, 0, 0.02, 0.1, 0, 0, 0)
  let inside = 0
  for (let i = 0; i < 900; i++) {
    town.live(DT)
    if (i > 60 && buried(town, form, town.handles[0], p, 0.4) > 0.02) inside++
  }
  assert.equal(inside, 0, `${inside} quadros dentro da caixa`)
  const away = Math.hypot(p.actor.x, p.actor.z)
  assert.ok(away > 0.7 && away < 4, `esperou a ${away.toFixed(1)} m`)
  town.physics.reset(town.handles[0])
  for (let i = 0; i < 1500 && p.mode !== 'spot'; i++) town.live(DT)
  assert.ok(Math.hypot(p.actor.x, p.actor.z) < 0.5, 'nao voltou para o lugar')
})

test('quem o carro joga longe voa na vista do jogador e nunca atravessa o carro', async (t) => {
  let thrown = 0
  let inside = 0
  let flight = 0
  let seen = 0
  for (const speed of [7, 10, 14, 18]) {
    const spots = Array.from({ length: 9 }, (_, i) => spot((i % 3) * 0.9 - 0.9, Math.floor(i / 3) * 1.6 - 2, 'idle', i))
    const town = await createLive({ plan: { spots }, car: [0, 24, 0], seed: speed, size: 240 })
    town.vehicle.respawn({ x: 0, z: 10 + speed * 0.8, yaw: 0, speed, y: 0.4 })
    const was = town.people.map(() => 'spot')
    for (let i = 0; i < 200; i++) {
      for (const p of town.people) if (p.id % 2 === 0) p.stiff = 1
      const now = Math.hypot(town.car.velocity.x, town.car.velocity.z)
      town.live(DT, { throttle: now < speed ? 0.6 : 0 })
      const { position, forward } = town.car
      town.people.forEach((p, k) => {
        if (inCar(town, p)) inside++
        const ahead = (p.actor.x - position.x) * forward.x + (p.actor.z - position.z) * forward.z
        const side = Math.abs((p.actor.x - position.x) * -forward.z + (p.actor.z - position.z) * forward.x)
        if (p.mode === 'fly' && was[k] !== 'fly') thrown++
        if (p.mode === 'fly') flight++
        if (p.mode === 'fly' && ahead > -5 && side < (ahead + 8) * 0.8) seen++
        was[k] = p.mode
      })
    }
  }
  t.diagnostic(`${thrown} tombos de ${(flight / thrown / 60).toFixed(2)} s, ${Math.round((seen / flight) * 100)}% do voo na vista, ${inside} quadros dentro do carro`)
  assert.ok(thrown >= 8, `so ${thrown} tombos`)
  assert.ok(seen >= flight * 0.85, `so ${Math.round((seen / flight) * 100)}% do voo na vista`)
  assert.ok(inside <= 4, `${inside} quadros dentro do carro`)
})

test('gente que voa derruba gente e caixas, como pinos', async (t) => {
  let fallen = 0
  let knocked = 0
  for (const seed of [1, 2, 3, 4]) {
    const town = await createLive({ plan: { spots: [spot(0, 0, 'idle'), spot(0.1, -2.2, 'idle', 1), spot(-0.2, -4.2, 'idle', 2)] }, loose: [['crate', 6, 0]], solids: [], seed })
    for (let i = 0; i < 20; i++) town.live(DT)
    const { pose } = town.physics.dynamics
    const s = town.handles[0] * POSE
    const { launch } = await import('../src/people/mind/stunts.ts')
    const q = town.people.find((p) => Math.hypot(p.actor.x, p.actor.z) < 0.5)
    launch(town.mind, q, 0, 4, -9, 0)
    for (let i = 0; i < 90; i++) town.live(DT)
    fallen += town.people.filter((p) => p !== q && p.hits > 0).length
    q.actor.x = 3.6
    q.actor.z = 0
    q.base = q.actor.y = 0
    launch(town.mind, q, 9, 2.4, 0, 0)
    for (let i = 0; i < 90; i++) town.live(DT)
    if (Math.abs(pose[s] - 6) > 0.1) knocked++
  }
  t.diagnostic(`${fallen} de 8 cairam em cadeia, ${knocked} de 4 caixas mexeram`)
  assert.ok(fallen >= 4, `so ${fallen} cairam em cadeia`)
  assert.ok(knocked >= 3, `so ${knocked} caixas mexeram`)
})
