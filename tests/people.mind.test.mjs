import assert from 'node:assert/strict'
import test from 'node:test'
import { createTown, flatland } from '../dev/gente.town.mjs'
import { ACTS } from '../src/people/acting/index.ts'
import { HALF_LENGTH, HALF_WIDTH } from '../src/people/mind/threat.ts'

const DT = 1 / 60
const spot = (x, z, pose = 'idle', yaw = 0, more = {}) => ({ at: [x, 0, z], yaw, pose, biome: 'lucas', ...more })
const inside = ({ position: p, forward: f }, { x, z }) => {
  const dx = x - p.x
  const dz = z - p.z
  return Math.abs(dx * -f.z + dz * f.x) < HALF_WIDTH && Math.abs(dx * f.x + dz * f.z) < HALF_LENGTH
}

const ambush = async ({ speed, offset, yaw = 0, pose = 'idle', child = false, seed = 7, seconds = 4 }) => {
  const plan = child ? { walks: [], spots: [], games: [{ kind: 'catch', at: [0, 0], biome: 'lucas', players: [[0, 0], [30, 30]], young: true }] } : { walks: [], spots: [spot(0, 0, pose, yaw)] }
  const town = await createTown({ ground: flatland(), plan, x: 0, z: 0, seed })
  const [person] = town.people
  for (let i = 0; i < 30; i++) town.step(DT)
  town.put(offset, speed * 2 + 3)
  const seen = { leapt: false, flew: false, under: 0, turns: 0 }
  for (let i = 0; i < seconds * 60; i++) {
    town.drive(speed, DT)
    town.step(DT)
    if (person.mode === 'leap') seen.leapt = true
    if (person.mode === 'fly') seen.flew = true
    if (person.mode !== 'fly' && inside(town.car, person.actor)) seen.under++
  }
  return { ...seen, person, town }
}

test('quem esta na frente do carro salta a tempo ate 20 m/s', async () => {
  for (const speed of [4, 7, 11, 16, 20]) {
    for (const offset of [-1, -0.5, 0, 0.4, 0.9]) {
      const { leapt, flew, under } = await ambush({ speed, offset, seed: 3 + speed })
      assert.ok(leapt, `nao saltou a ${speed} m/s, ${offset} m do centro`)
      assert.ok(!flew, `foi atingido a ${speed} m/s, ${offset} m do centro`)
      assert.equal(under, 0, `ficou embaixo do carro a ${speed} m/s, ${offset} m`)
    }
  }
})

test('ate quem olha o telefone escapa na velocidade normal', async () => {
  for (const speed of [5, 7, 9]) {
    const { flew, under } = await ambush({ speed, offset: 0.2, pose: 'phone' })
    assert.ok(!flew && under === 0, `${speed}`)
  }
})

test('crianca nunca voa, nem com o carro a 30 m/s', async () => {
  for (const speed of [8, 18, 30]) {
    for (const offset of [-0.6, 0, 0.6]) {
      const { flew } = await ambush({ speed, offset, child: true })
      assert.ok(!flew, `${speed} ${offset}`)
    }
  }
})

test('carro devagar so faz a pessoa dar licenca', async () => {
  const { flew, under } = await ambush({ speed: 2, offset: 0, seconds: 8 })
  assert.ok(!flew)
  assert.equal(under, 0)
})

const surprise = async (seed = 7, height) => {
  const town = await createTown({ ground: flatland(height), plan: { walks: [], spots: [spot(0, 0, 'idle', 0.4)] }, x: 40, z: 0, seed })
  for (let i = 0; i < 30; i++) town.step(DT)
  town.mind.news.boom({ x: 1.4, z: 0.4 }, 4)
  return town
}

test('tombo inteiro: voa, cai sentado, ve estrelas, levanta e volta para o lugar', async () => {
  for (let seed = 1; seed < 9; seed++) {
    const town = await surprise(seed)
    const [person] = town.people
    const order = []
    let top = 0
    let far = 0
    let last = null
    for (let i = 0; i < 60 * 22; i++) {
      town.step(DT)
      const { act } = person.actor
      if (act !== last) order.push(act)
      last = act
      top = Math.max(top, person.actor.y)
      far = Math.max(far, Math.hypot(person.actor.x, person.actor.z))
      assert.ok(person.actor.y > -0.02, `afundou ${person.actor.y}`)
    }
    const at = [ACTS.flail, ACTS.plop, ACTS.daze, ACTS.shake, ACTS.rise].map((act) => order.indexOf(act))
    assert.ok(at.every((v, i) => v >= 0 && (!i || v > at[i - 1])), `${at}`)
    assert.ok(top > 0.9 && top < 5, `altura ${top}`)
    assert.ok(far > 1.5 && far < 14, `distancia ${far}`)
    assert.equal(person.mode, 'spot')
    assert.ok(Math.hypot(person.actor.x, person.actor.z) < 0.3)
    assert.equal(person.actor.flip, 0)
    assert.equal(person.actor.roll, 0)
  }
})

test('o tombo termina sempre de pe para cima', async () => {
  for (let seed = 20; seed < 40; seed++) {
    const town = await surprise(seed)
    const [person] = town.people
    let flew = false
    for (let i = 0; i < 240; i++) {
      const before = person.mode
      const { flip, roll } = person.actor
      town.step(DT)
      flew ||= person.mode === 'fly'
      if (before !== 'fly' || person.mode === 'fly') continue
      const rest = (a) => Math.abs(a - Math.PI * 2 * Math.round(a / (Math.PI * 2)))
      assert.ok(rest(flip) < 0.45 && rest(roll) < 0.45, `pousou torto ${flip} ${roll}`)
    }
    assert.ok(flew)
  }
})

test('a buzina faz quase todos em volta reagirem em um segundo', async () => {
  const spots = Array.from({ length: 14 }, (_, i) => spot(Math.sin(i) * (5 + (i % 5) * 2), Math.cos(i) * (5 + (i % 5) * 2), ['idle', 'phone', 'talk'][i % 3], i))
  const town = await createTown({ ground: flatland(), plan: { walks: [], spots }, x: 0, z: 0 })
  for (let i = 0; i < 60; i++) town.step(DT)
  town.mind.news.horn()
  const reacted = new Set()
  for (let i = 0; i < 60; i++) {
    town.step(DT)
    for (const p of town.people) if (p.mode === 'react' || p.actor.over) reacted.add(p.id)
  }
  assert.ok(reacted.size >= 10, `${reacted.size} de 14`)
})

test('carro destruido junta gente em volta, sem encostar no fogo', async () => {
  const spots = Array.from({ length: 12 }, (_, i) => spot(Math.sin(i * 0.52) * 15, Math.cos(i * 0.52) * 15, 'idle', i))
  const town = await createTown({ ground: flatland(), plan: { walks: [], spots }, x: 0, z: 0 })
  for (let i = 0; i < 30; i++) town.step(DT)
  town.mind.news.wreck({ x: 0, z: 0 })
  for (let i = 0; i < 60 * 6; i++) town.step(DT)
  const gaps = town.people.map((p) => Math.hypot(p.actor.x, p.actor.z)).sort((a, b) => a - b)
  assert.ok(gaps[4] < 8, `so ${gaps.filter((g) => g < 8).length} vieram ver`)
  assert.ok(gaps[0] > 3, `chegou perto demais: ${gaps[0]}`)
  for (let i = 0; i < 60 * 30; i++) town.step(DT)
  assert.ok(town.people.every((p) => p.mode === 'spot'), 'todos voltam para o que faziam')
})

test('jogo de bola e guerra de neve seguem sozinhos', async () => {
  const games = [
    { kind: 'kick', at: [0, 0], biome: 'lucas', players: [[-3, 0], [3, 0]], young: true },
    { kind: 'catch', at: [20, 0], biome: 'serra', players: [[0, -3], [2.6, 1.6], [-2.6, 1.6]] },
    { kind: 'snow', at: [-20, 0], biome: 'natal', players: [[-3, -2], [-3, 2], [3, 2], [3, -2]], young: true }
  ]
  const town = await createTown({ ground: flatland(), plan: { walks: [], spots: [], games }, x: 0, z: 30 })
  for (let i = 0; i < 60 * 60; i++) {
    town.step(DT)
    for (const game of town.mind.games) if (game.ball) assert.ok(Number.isFinite(game.ball.x + game.ball.y + game.ball.z) && game.ball.y < 8)
    for (const p of town.people) assert.ok(Math.hypot(p.actor.x - p.home.x, p.actor.z - p.home.z) < 22)
  }
  for (const game of town.mind.games) assert.ok((game.throws ?? game.hits) > 12, `${game.scene.game.kind} ${game.throws ?? game.hits}`)
})

const island = await createTown()
const PLACES = { lucas: [0, 62], natal: [0, -330], praia: [20, 310], serra: [-310, 14] }

test('cada lugar fica vivo em volta do carro, em um minuto de vida ninguem atravessa parede, entra na agua ou para na pista', (t) => {
  for (const [name, [x, z]] of Object.entries(PLACES)) {
    island.put(x, z)
    const road = new Map()
    let [blocked, wet, frames, longest] = [0, 0, 0, 0]
    for (let i = 0; i < 60 * 45; i++) {
      island.step(DT)
      for (const p of island.people) {
        if (p.mode === 'off') continue
        frames++
        const { actor } = p
        assert.ok(Number.isFinite(actor.x + actor.y + actor.z + actor.yaw), `${name} ${p.id}`)
        const free = p.mode !== 'spot' && p.mode !== 'perch' && p.mode !== 'swim'
        if (free && island.solids.hit(actor.x, p.base, actor.z, 0.05)) blocked++
        if (p.mode !== 'swim' && p.mode !== 'fly' && island.solids.wet(actor.x, actor.z) > 0.4 && island.solids.floor(actor.x, actor.z, p.base) < 0) wet++
        const still = Math.hypot(actor.vx, actor.vz) < 0.2
        const time = island.solids.paved(actor.x, actor.z) && still && free ? (road.get(p.id) ?? 0) + DT : 0
        road.set(p.id, time)
        longest = Math.max(longest, time)
      }
    }
    const gaps = island.people.filter((p) => p.mode !== 'off').map((p) => Math.hypot(p.actor.x - x, p.actor.z - z))
    const close = gaps.filter((gap) => gap < 90).length
    t.diagnostic(`${name}: ${close} pessoas a menos de 90 m, na parede ${((blocked / frames) * 100).toFixed(2)}% do tempo, mais tempo parado na pista ${longest.toFixed(1)} s`)
    assert.ok(close >= { lucas: 24, natal: 40, praia: 40, serra: 24 }[name], `${name} ${close}`)
    assert.ok(blocked / frames < 0.004, `${name} parede ${blocked / frames}`)
    assert.equal(wet, 0, name)
    assert.ok(longest < 5, `${name} parado na pista ${longest}`)
  }
})

test('ninguem some nem aparece dentro da vista', () => {
  island.put(0, -330)
  const near = (x, z) => Math.hypot(x - island.car.position.x, z - island.car.position.z) < 100
  const view = { sees: (x, _y, z) => near(x, z) }
  for (let i = 0; i < 200; i++) island.step(DT, view)
  const homes = () => new Map(island.people.map((p) => [p.id, p.home]))
  let old = homes()
  for (let i = 0; i < 60 * 60; i++) {
    island.car.position.x += 7 * DT
    const before = island.people.map((p) => (p.home ? near(p.actor.x, p.actor.z) : false))
    island.step(DT, view)
    const now = homes()
    for (const p of island.people) if (now.get(p.id) !== old.get(p.id)) assert.ok(!before[p.id] && Math.hypot(p.actor.x - island.car.position.x, p.actor.z - island.car.position.z) > 93, `pessoa ${p.id} trocou a vista de todos`)
    old = now
  }
})

test('sessenta pessoas quase nao pedem memoria por quadro', { skip: !globalThis.gc }, (t) => {
  island.put(0, -330)
  for (let i = 0; i < 900; i++) island.step(DT)
  globalThis.gc()
  const before = process.memoryUsage().heapUsed
  for (let i = 0; i < 1500; i++) island.step(DT)
  const each = (process.memoryUsage().heapUsed - before) / 1500
  t.diagnostic(`${each | 0} bytes por quadro`)
  assert.ok(each < 9000, `${each}`)
})
