import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { lens, visible } from '../dev/gente.census.mjs'
import { createTown, flatland } from '../dev/gente.town.mjs'
import { anchorsOf, hubsOf } from '../src/people/places/around.ts'
import { barred, WOODS } from '../src/people/places/ban.ts'
import { Scout } from '../src/people/places/scout.ts'

const DT = 1 / 30
const PEOPLE = { medium: 68, high: 120 }
const SEATED = new Set(['sit', 'roast', 'guitar', 'nap'])
const WET = new Set(['swim', 'fish', 'skate'])
const spot = (x, z, pose = 'idle', yaw = 0, more = {}) => ({ at: [x, 0, z], yaw, pose, biome: 'lucas', ...more })

const towns = {}
for (const [tier, capacity] of Object.entries(PEOPLE)) towns[tier] = await createTown({ capacity })
const { packs } = towns.high
const REGIONS = packs.filter(({ points }) => points.some(({ name }) => name === 'spawn')).map(({ id }) => id)
const packOf = (id) => packs.find((pack) => pack.id === id)
const spawnOf = (id) => packOf(id).points.find(({ name }) => name === 'spawn')

const arrive = (town, x, z, yaw, seconds = 3) => {
  const eye = lens(x, z, yaw, town.ground, town.solids)
  town.put(x, z, yaw)
  town.step(DT, { ...eye, x: 5000, z: 5000 })
  for (let i = 0; i < seconds * 30; i++) town.step(DT, eye)
  return eye
}

test('da chegada de cada lugar se ve gente viva: pelo menos oito pessoas', (t) => {
  for (const [tier, town] of Object.entries(towns)) {
    for (const id of REGIONS) {
      const { at, yaw } = spawnOf(id)
      const seen = visible(town, arrive(town, at[0], at[2], yaw))
      t.diagnostic(`${tier} ${id}: ${seen.length} pessoas a menos de 45 m`)
      assert.ok(seen.length >= 8, `${tier} ${id} ${seen.length}`)
      assert.ok(seen.filter((far) => far < 32).length >= 4, `${tier} ${id} todos longe: ${seen.join(' ')}`)
    }
  }
})

test('dos pontos mais movimentados de cada lugar se ve gente para quase todo lado', (t) => {
  const town = towns.high
  const scout = new Scout(town.solids)
  for (const id of REGIONS) {
    const pack = packOf(id)
    const all = []
    for (const [x, z] of hubsOf({ scout, biome: id }, pack, anchorsOf(pack))) {
      const counts = []
      for (let k = 0; k < 8; k++) counts.push(visible(town, arrive(town, x, z, (k * Math.PI) / 4, 1.4)).length)
      t.diagnostic(`${id} ${x.toFixed(0)},${z.toFixed(0)}: ${counts.join(' ')}`)
      all.push(...counts)
    }
    const lively = all.filter((n) => n >= 8).length / all.length
    const empty = all.filter((n) => n < 2).length / all.length
    t.diagnostic(`${id}: ${(lively * 100).toFixed(0)}% das vistas com oito ou mais, ${(empty * 100).toFixed(0)}% quase vazias`)
    assert.ok(lively > 0.6, `${id} ${lively}`)
    assert.ok(empty < 0.12, `${id} ${empty}`)
  }
})

test('ninguem tem lugar dentro da parede, na agua, na pista ou no ar', () => {
  const { homes, solids, ground } = towns.high
  const wrong = { parede: 0, agua: 0, pista: 0, ar: 0 }
  let count = 0
  for (const { pose, route, x, y, z, seat, ride, stay } of homes.list) {
    if (route || ride || pose === 'swim') continue
    count++
    if (!SEATED.has(pose) && !stay && solids.hit(x, y, z, 0.05)) wrong.parede++
    if (!WET.has(pose) && ground.water(x, z) > ground.height(x, z) + 0.4 && y < ground.water(x, z)) wrong.agua++
    if (!SEATED.has(pose) && solids.paved(x, z)) wrong.pista++
    if (!WET.has(pose) && seat < 0 && Math.abs(solids.floor(x, z, y + 0.3) - y) > 0.12) wrong.ar++
  }
  assert.ok(count > 700, `${count}`)
  assert.equal(wrong.parede, 0, 'parede')
  assert.equal(wrong.agua, 0, 'agua')
  assert.ok(wrong.pista <= count * 0.004, `pista ${wrong.pista} de ${count}`)
  assert.ok(wrong.ar <= count * 0.004, `ar ${wrong.ar} de ${count}`)
})

test('jogo so onde da para jogar: no chao, e a rede com gente dos dois lados', () => {
  const { homes, ground } = towns.high
  const games = new Map()
  for (const home of homes.list) if (home.scene?.game) games.set(home.scene.game, [...(games.get(home.scene.game) ?? []), home])
  assert.ok(games.size > 12, `${games.size} jogos`)
  for (const [{ kind, at, across }, players] of games) {
    for (const { x, y, z } of players) assert.ok(y - ground.height(x, z) < 0.5, `${kind} em ${at}: alguem joga em cima de algo`)
    if (kind !== 'volley') continue
    const side = players.filter(({ x, z }) => (x - at[0]) * across[0] + (z - at[1]) * across[1] > 0).length
    assert.ok(side >= 2 && players.length - side >= 2, `rede em ${at}: ${side} contra ${players.length - side}`)
  }
})

test('ninguem para dentro de um arbusto', () => {
  const { species } = JSON.parse(readFileSync(new URL('../shared/vegetation.json', import.meta.url), 'utf8'))
  const { homes } = towns.high
  const bushes = packs.flatMap(({ plants }) => Object.entries(plants).flatMap(([name, rows]) => (species[name]?.kind === 'bush' ? rows.map(([x, y, z, , size]) => ({ name, x, y, z, room: species[name].crownRadius * size * 0.6 })) : [])))
  assert.ok(bushes.length > 90, `${bushes.length} arbustos`)
  for (const { pose, route, ride, x, y, z } of homes.list) {
    if (route || ride || pose === 'swim') continue
    const bush = bushes.find((one) => Math.abs(one.y - y) < 1 && Math.hypot(one.x - x, one.z - z) < one.room)
    assert.ok(!bush, `${pose} em ${x.toFixed(1)},${z.toFixed(1)} dentro de ${bush?.name}`)
  }
})

test('quem se ve da chegada nao fica na frente do carro', () => {
  const town = towns.high
  for (const id of REGIONS) {
    const { at, yaw } = spawnOf(id)
    arrive(town, at[0], at[2], yaw)
    const [fx, fz] = [-Math.sin(yaw), -Math.cos(yaw)]
    for (const { actor, mode } of town.people) {
      if (mode !== 'spot' && mode !== 'play') continue
      const [dx, dz] = [actor.x - at[0], actor.z - at[2]]
      const along = dx * fx + dz * fz
      const side = Math.abs(dx * fz - dz * fx)
      assert.ok(along < -4 || along > 24 || side > 1.6, `${id}: alguem parado a ${along.toFixed(1)} m na frente do carro`)
    }
  }
})

test('cada lugar tem as suas coisas para fazer', () => {
  const { homes } = towns.high
  const doing = (id) => new Set(homes.list.filter(({ biome }) => biome === id).map(({ pose, ride, scene, route }) => ride?.kind ?? scene?.game?.kind ?? (route ? 'walk' : pose)))
  const wants = {
    lucas: ['hop', 'spin', 'bounce', 'queue', 'sit', 'dance', 'talk', 'photo', 'walk', 'kick'],
    natal: ['skate', 'snow', 'sit', 'talk', 'dance', 'walk'],
    praia: ['swim', 'volley', 'lie', 'sitGround', 'talk', 'walk'],
    serra: ['talk', 'sit', 'watch', 'walk']
  }
  for (const [id, list] of Object.entries(wants)) {
    const has = doing(id)
    for (const one of list) assert.ok(has.has(one), `${id} sem ${one}: ${[...has].join(' ')}`)
  }
})

test('banco: sentado na altura certa, levanta quando o banco vai embora e volta quando ele volta', async () => {
  const seats = towns.high.homes.list.filter(({ chair }) => chair)
  assert.ok(seats.length > 40, `${seats.length}`)
  for (const { seat, biome } of seats) assert.ok(seat > 0.2 && seat < 1, `${biome} ${seat}`)
  const chair = { body: 'lucas/bench/', at: [0, 0, 0], front: 0.6 }
  const town = await createTown({ ground: flatland(), plan: { walks: [], spots: [spot(0, 0, 'sit', 0, { seat: 0.5, chair })] }, x: 0, z: 40 })
  const pose = new Float32Array([0, 0, 0, 0, 0, 0, 1])
  town.mind.seat(town.homes.list, { count: 1, ids: ['lucas/bench/0'], pose })
  const [person] = town.people
  for (let i = 0; i < 60; i++) town.step(DT)
  assert.ok(person.seated)
  assert.ok(Math.abs(person.actor.seat - 0.5) < 1e-6)
  pose[0] = 4
  for (let i = 0; i < 150; i++) town.step(DT)
  assert.ok(!person.seated && person.mode !== 'off', `${person.mode}`)
  pose[0] = 0
  for (let i = 0; i < 300; i++) town.step(DT)
  assert.ok(person.seated, `${person.mode}`)
})

test('brinquedos: ninguem escapa do prato, do tambor nem das teclas', async () => {
  const path = Array.from({ length: 8 }, (_, i) => [i * 1.1, 20])
  const spots = [
    spot(1.6, 0, 'ride', 0, { ride: { kind: 'spin', at: [0, 0], radius: 2.4, speed: 0.7 } }),
    spot(30, 0, 'ride', 0, { ride: { kind: 'bounce', at: [30, 0], radius: 2 } }),
    spot(0, 20, 'ride', 0, { ride: { kind: 'hop', at: [4, 20], radius: 4, path } })
  ]
  const town = await createTown({ ground: flatland(), plan: { walks: [], spots }, x: 0, z: 60 })
  town.step(DT)
  const [spinner, bouncer, hopper] = ['spin', 'bounce', 'hop'].map((kind) => town.people.find(({ home }) => home.ride.kind === kind))
  let [high, keys] = [0, new Set()]
  for (let i = 0; i < 30 * 40; i++) {
    town.step(DT)
    for (const { actor } of town.people) assert.ok(Number.isFinite(actor.x + actor.y + actor.z + actor.yaw + actor.flip))
    assert.ok(Math.abs(Math.hypot(spinner.actor.x, spinner.actor.z) - 1.6) < 0.05)
    assert.ok(Math.hypot(bouncer.actor.x - 30, bouncer.actor.z) < 1)
    high = Math.max(high, bouncer.actor.y)
    assert.ok(hopper.actor.y >= -0.01 && Math.abs(hopper.actor.z - 20) < 0.05 && hopper.actor.x > -0.05 && hopper.actor.x < 7.75)
    if (hopper.lift < 0.01) keys.add(hopper.step)
  }
  assert.ok(high > 1.2 && high < 2.4, `${high}`)
  assert.ok(keys.size >= 6, `${keys.size} teclas`)
})

test('festa junta gente em volta do carro, bomba espalha, vitoria faz todos comemorarem', async () => {
  const spots = Array.from({ length: 16 }, (_, i) => spot(Math.sin(i * 0.39) * (10 + (i % 3) * 4), Math.cos(i * 0.39) * (10 + (i % 3) * 4), 'idle', i))
  const fresh = () => createTown({ ground: flatland(), plan: { walks: [], spots }, x: 0, z: 0 })
  const gap = ({ actor }, x = 0, z = 0) => Math.hypot(actor.x - x, actor.z - z)
  const party = await fresh()
  for (let i = 0; i < 30; i++) party.step(DT)
  party.mind.shows.hear('fireworks', 'start', { x: 20, y: 0, z: 0 })
  for (let i = 0; i < 30 * 7; i++) party.step(DT)
  const near = party.people.filter((p) => gap(p, 20, 0) < 8).length
  assert.ok(near >= 5, `${near} foram ver`)
  party.mind.shows.hear('fireworks', 'end', null)
  party.put(400, 0)
  for (let i = 0; i < 30 * 75; i++) party.step(DT)
  assert.ok(party.people.every((p) => gap(p, p.home.x, p.home.z) < 1), 'todos voltam')
  const panic = await fresh()
  for (let i = 0; i < 30; i++) panic.step(DT)
  const before = panic.people.reduce((sum, p) => sum + gap(p), 0)
  panic.mind.shows.hear('bombs', 'start', null)
  for (let i = 0; i < 30 * 2; i++) panic.step(DT)
  assert.ok(panic.people.reduce((sum, p) => sum + gap(p), 0) > before + 20, 'correm para longe')
  const win = await fresh()
  for (let i = 0; i < 30; i++) win.step(DT)
  win.mind.shows.hear('balloons', 'won', null)
  const glad = new Set()
  for (let i = 0; i < 30 * 2; i++) {
    win.step(DT)
    for (const p of win.people) if (p.mode === 'react') glad.add(p.id)
  }
  assert.ok(glad.size >= 12, `${glad.size} de 16`)
})

const ROADS = {
  lucas: [[0, 62], [0, 44], [20, 28], [31, 8], [44, 0], [70, 0], [96, 0], [70, 0], [44, 0], [31, -8], [16, -30], [4, -48], [-28, -52], [-48, -20], [-46, 18], [-24, 42]],
  natal: [[0, -282], [0, -302], [13, -316], [18, -330], [13, -343], [0, -350], [-13, -343], [-18, -330], [-13, -317], [0, -304]],
  praia: [[20, 276], [17, 290], [12, 312], [30, 338], [30, 354], [0, 355], [-40, 356], [-60, 338], [-28, 338], [-20, 314], [0, 296]],
  serra: [[-282, 8], [-296, 4], [-300, 14], [-318, 21], [-336, 12], [-338, -4], [-330, -18], [-314, -20], [-300, -10], [-290, 4]]
}

const travel = (town, road, speed, each) => {
  let [x, z] = road[0]
  let yaw = Math.atan2(x - road[1][0], z - road[1][1])
  arrive(town, x, z, yaw, 2)
  for (let leg = 1, i = 0; leg < road.length; i++) {
    const [gx, gz] = road[leg]
    if (Math.hypot(gx - x, gz - z) < 4) {
      leg++
      continue
    }
    const off = Math.atan2(x - gx, z - gz) - yaw
    yaw += Math.max(-2.2 * DT, Math.min(2.2 * DT, Math.atan2(Math.sin(off), Math.cos(off))))
    x -= Math.sin(yaw) * speed * DT
    z -= Math.cos(yaw) * speed * DT
    town.put(x, z, yaw)
    town.car.velocity.set(-Math.sin(yaw) * speed, 0, -Math.cos(yaw) * speed)
    const eye = lens(x, z, yaw, town.ground, town.solids)
    town.step(DT, eye)
    if (i % 10 === 0) each(visible(town, eye).length)
  }
  return { x, z, yaw }
}

test('andando a 9 e a 18 m/s sempre tem gente na vista, ate no nivel mais simples', async (t) => {
  towns.low = await createTown({ capacity: 28 })
  for (const [tier, least] of [['low', 6], ['medium', 8], ['high', 9]]) {
    for (const speed of [9, 18]) {
      const said = []
      for (const [id, road] of Object.entries(ROADS)) {
        const seen = []
        travel(towns[tier], road, speed, (n) => seen.push(n))
        seen.sort((a, b) => a - b)
        const median = seen[seen.length >> 1]
        said.push(`${id} ${median}`)
        assert.ok(median >= least, `${tier} ${id} a ${speed} m/s: metade do tempo com ${median} ou menos`)
      }
      t.diagnostic(`${tier} a ${speed} m/s, pessoas na vista: ${said.join(', ')}`)
    }
  }
})

test('quem para na frente de um lugar vazio ve gente chegar pelos lados', (t) => {
  const town = towns.medium
  const eye = arrive(town, 34, 0, Math.PI / 2, 0.4)
  const before = visible(town, eye).length
  const homes = town.people.map(({ home }) => home)
  let late = 0
  for (let i = 0; i < 30 * 14; i++) {
    town.step(DT, eye)
    for (const { id, home, actor, mode } of town.people) {
      if (home === homes[id]) continue
      homes[id] = home
      if (mode !== 'run' && mode !== 'back') continue
      late++
      const far = Math.hypot(actor.x - eye.x, actor.z - eye.z)
      const [dx, dy, dz] = [actor.x - eye.x, actor.y + 1.2 - eye.y, actor.z - eye.z]
      let open = eye.sees(actor.x, actor.y, actor.z) && far < town.stream.horizon
      for (let k = 6; k < 100 && open; k++) open = !town.solids.inside(eye.x + (dx * k) / 100, eye.y + (dy * k) / 100, eye.z + (dz * k) / 100)
      assert.ok(!open, `pessoa ${id} surgiu a ${far.toFixed(1)} m, a vista de todos`)
    }
  }
  const after = visible(town, eye).length
  t.diagnostic(`${before} pessoas ao chegar, ${after} depois de 14 s, ${late} vieram andando`)
  assert.ok(late >= 4, `so ${late} vieram`)
  assert.ok(after >= before + 3, `${before} e depois ${after}`)
})

test('parado no meio da rua, os curiosos chegam ate a calcada e nao pisam na pista', async (t) => {
  const surface = (x) => (Math.abs(x) < 6 ? 'asphalt' : 'stone')
  const spots = Array.from({ length: 16 }, (_, i) => spot((i % 2 ? 1 : -1) * (15 + (i % 3) * 3), -14 + i * 1.8, 'idle', i))
  const town = await createTown({ ground: flatland(() => 0, { surface }), plan: { walks: [], spots }, x: 2, z: 0 })
  let [stood, came] = [0, 0]
  for (let i = 0; i < 30 * 16; i++) {
    town.step(DT)
    const kerb = town.people.filter(({ actor, mode }) => mode === 'react' && Math.abs(actor.x) < 9 && Math.hypot(actor.x - 2, actor.z) < 14)
    came = Math.max(came, kerb.length)
    stood = Math.max(stood, town.people.filter(({ actor, mode, speed }) => mode !== 'off' && mode !== 'run' && mode !== 'back' && speed < 0.2 && Math.abs(actor.x) < 5.8).length)
  }
  t.diagnostic(`${came} pessoas na calcada`)
  assert.ok(came >= 2 && came <= 6, `${came} na calcada`)
  assert.equal(stood, 0, 'alguem parou na pista')
})

test('carro parado junta curiosos em volta, sem fechar o caminho da frente', async (t) => {
  const spots = Array.from({ length: 18 }, (_, i) => spot(Math.sin(i * 0.349) * (13 + (i % 3) * 3), Math.cos(i * 0.349) * (13 + (i % 3) * 3), 'idle', i))
  const town = await createTown({ ground: flatland(), plan: { walks: [], spots }, x: 0, z: 0 })
  const close = () => town.people.filter(({ actor }) => Math.hypot(actor.x, actor.z) < 7)
  for (let i = 0; i < 30 * 12; i++) town.step(DT)
  const fans = close()
  t.diagnostic(`${fans.length} pessoas em volta depois de 12 s`)
  assert.ok(fans.length >= 2 && fans.length <= 6, `${fans.length} em volta`)
  for (const { actor } of fans) assert.ok(!(actor.z < 0 && Math.abs(actor.x) < 1.6), `alguem na frente do carro, em ${actor.x.toFixed(1)},${actor.z.toFixed(1)}`)
  let hurt = 0
  for (let i = 0; i < 30 * 3; i++) {
    town.drive(Math.min(14, i * 0.4), DT)
    town.step(DT)
    hurt = Math.max(hurt, town.people.filter(({ mode }) => mode === 'fly').length)
  }
  assert.equal(hurt, 0, 'ninguem se machuca quando o carro sai')
  town.put(400, 0)
  for (let i = 0; i < 30 * 50; i++) town.step(DT)
  assert.ok(town.people.every(({ actor, home }) => Math.hypot(actor.x - home.x, actor.z - home.z) < 1), 'todos voltam para casa')
})

test('a floresta escura fica vazia: ninguem mora nem passa por la', () => {
  const { woods } = JSON.parse(readFileSync(new URL('../shared/layout.json', import.meta.url), 'utf8'))
  const [xs, zs] = [woods.map(([x]) => x), woods.map(([, z]) => z)]
  const [west, east, north, south] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
  assert.ok(WOODS.west < west && WOODS.east > east && WOODS.north < north && WOODS.south > south, 'a area proibida cobre a floresta inteira')
  for (const { homes } of Object.values(towns)) for (const { x, z } of homes.list) assert.ok(!barred(x, z), `${x} ${z}`)
})
